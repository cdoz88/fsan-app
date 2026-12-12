import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getServerSession } from "next-auth/next";
import { authOptions } from "../../auth/[...nextauth]/route";

// Initialize Stripe securely using our environment variable
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Security allowlist of trusted origins to prevent Open Redirect vulnerabilities
// and prevent live users from being sent to *.vercel.app preview URLs
const ALLOWED_ORIGINS = [
  'https://fsan.com',
  'https://www.fsan.com',
  'https://draftnightout.com',
  'https://www.draftnightout.com',
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000'] : []),
];

/**
 * Sanitizes plain text strings (donor display names, dynamic charity names)
 * before storing in Stripe metadata or line-item descriptions.
 */
function sanitizePlainText(raw, maxLen = 60) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Resolves the correct base domain (FSAN vs. DNO) from the incoming request
 * while blocking accidental redirects to *.vercel.app preview domains.
 */
function resolveBaseUrl(req, isDno) {
  const defaultDomain = isDno ? 'https://draftnightout.com' : 'https://fsan.com';

  // 1. Prefer the incoming request's Origin header if it matches our allowlist
  const requestOrigin = req.headers.get('origin');
  if (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin)) {
    return requestOrigin;
  }

  // 2. Fallback to NEXT_PUBLIC_BASE_URL only if it is one of our live trusted domains
  const envBaseUrl = process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/$/, '');
  if (envBaseUrl && ALLOWED_ORIGINS.includes(envBaseUrl)) {
    return envBaseUrl;
  }

  // 3. Safe production fallback
  return defaultDomain;
}

/**
 * Safely builds a Stripe success/cancel redirect URL.
 * Validates the domain against ALLOWED_ORIGINS and uses URLSearchParams
 * so existing query strings (like ?tab=charity) use '&' instead of a second '?'.
 */
function buildCheckoutRedirectUrl(returnUrl, fallbackUrl, checkoutStatus) {
  let targetUrl = null;

  if (returnUrl && typeof returnUrl === 'string') {
    try {
      const parsed = new URL(returnUrl);
      if (ALLOWED_ORIGINS.includes(parsed.origin)) {
        targetUrl = parsed;
      }
    } catch {
      // Malformed returnUrl; safely fall back below
    }
  }

  if (!targetUrl) {
    targetUrl = new URL(fallbackUrl);
  }

  targetUrl.searchParams.set('checkout', checkoutStatus);
  return targetUrl.toString();
}

export async function POST(req) {
  try {
    // Securely get the user session on the server (never trust client-sent userId)
    const session = await getServerSession(authOptions);
    const isAuthenticated = Boolean(session?.user?.email && session?.user?.id);

    const body = await req.json();

    // Extract parameters
    let {
      priceId,
      type,
      returnUrl,
      quantity = 1,
      donationAmount = 0,
      donorName = '',
      charityName = '',
      isAnonymous = false,
    } = body;

    // Require login for everything EXCEPT standalone charity donations (DonationModal allows guest donations)
    if (type !== 'dno_donation_only' && !isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    // Enforce a valid integer quantity for tickets (at least 1)
    const ticketQty = Math.max(1, parseInt(quantity, 10) || 1);

    // Parse and bounds-check the donation amount safely
    const rawDonation = Number(donationAmount);
    const parsedDonation = Number.isFinite(rawDonation) && rawDonation > 0 ? rawDonation : 0;

    if (parsedDonation > 50000) {
      return NextResponse.json(
        { error: 'Donation amount exceeds maximum single-transaction limit.' },
        { status: 400 }
      );
    }

    // Sanitize optional custom / business display name and dynamic charity organization name
    const cleanDonorName = sanitizePlainText(donorName, 60);
    const safeCharityName = sanitizePlainText(charityName, 80) || 'our featured charity';

    // --- 🚀 BULLETPROOF STRIPE SUBSCRIPTION CHECK ---
    // If the frontend asks for a bundle, verify they don't already have an active subscription.
    // If they do, Stripe Checkout will block them (due to 1-subscription limits).
    if (type === 'dno_bundle' && isAuthenticated) {
      try {
        const existingCustomers = await stripe.customers.list({ email: session.user.email, limit: 1 });
        if (existingCustomers.data.length > 0) {
          const customerId = existingCustomers.data[0].id;
          const subscriptions = await stripe.subscriptions.list({
            customer: customerId,
            status: 'active',
            limit: 1,
          });

          if (subscriptions.data.length > 0) {
            // User already has an active subscription in Stripe!
            // Downgrade to standard one-time ticket so Stripe doesn't block them.
            type = 'dno_extra_ticket';
          }
        }
      } catch (stripeErr) {
        console.warn('Failed to check existing Stripe subscriptions:', stripeErr);
      }
    }

    let line_items = [];
    let mode = 'payment';
    let subscription_data = undefined;
    let purchaseType = 'subscription';
    let metadataTicketQty = ticketQty;

    if (type === 'dno_bundle') {
      // 🛒 FIRST TICKET MIXED CART: N x $22 Tickets + 1 x Recurring $7.99 Subscription with Free Trial
      mode = 'subscription';
      purchaseType = 'dno_ticket_bundle';

      const dnoBundlePriceId = 'price_1Tze2DBaSOn1la2fjK7ediju';
      const proPlusMonthlyPriceId =
        process.env.STRIPE_PRO_PLUS_MONTHLY_PRICE_ID || 'price_1RsVe1BaSOn1la2fTvpGPNIr';

      line_items = [
        {
          price: dnoBundlePriceId,
          quantity: ticketQty, // Billed N times immediately
        },
        {
          price: proPlusMonthlyPriceId,
          quantity: 1, // Billed once after the 30-day trial
        },
      ];

      // Stripe automatically applies this trial to the recurring item(s) only
      subscription_data = {
        trial_period_days: 30,
      };
    } else if (type === 'dno_extra_ticket') {
      // 🎟 EXTRA TICKET CART: Just N x $22 Tickets, NO Subscription
      mode = 'payment';
      purchaseType = 'dno_extra_ticket';

      const dnoExtraTicketPriceId = 'price_1TzeUyBaSOn1la2fhgegZYeC';

      line_items = [
        {
          price: dnoExtraTicketPriceId,
          quantity: ticketQty,
        },
      ];
    } else if (type === 'dno_donation_only') {
      // 💚 STANDALONE CHARITY DONATION
      if (parsedDonation < 1) {
        return NextResponse.json(
          { error: 'Please enter a valid donation amount of at least $1.00.' },
          { status: 400 }
        );
      }

      mode = 'payment';
      purchaseType = 'dno_donation_only';
      metadataTicketQty = 0; // No draft tickets included in a standalone donation
      // Note: The shared parsedDonation block right below adds the donation line item
    } else if (priceId && typeof priceId === 'string' && priceId.startsWith('price_')) {
      // Standard FSAN Single-Item Checkout (e.g., standard Pro / Pro+ signup)
      mode = 'subscription';
      purchaseType = 'subscription';
      metadataTicketQty = 0;

      line_items = [
        {
          price: priceId,
          quantity: 1,
        },
      ];
    } else {
      return NextResponse.json({ error: 'Valid priceId or type is required' }, { status: 400 });
    }

    // Inject custom inline Charity item if applicable (handles both add-on & standalone donations)
    if (parsedDonation > 0) {
      line_items.push({
        price_data: {
          currency: 'usd',
          product_data: {
            name: 'DNO Charity Donation',
            description: `100% of this donation goes directly to supporting ${safeCharityName}!`,
          },
          unit_amount: Math.round(parsedDonation * 100), // Stripe requires cents
        },
        quantity: 1,
      });
    }

    // Dynamic & Validated URL Routing
    const isDno =
      type === 'dno_bundle' || type === 'dno_extra_ticket' || type === 'dno_donation_only';
    const baseUrl = resolveBaseUrl(req, isDno);

    const defaultDnoFallback =
      type === 'dno_donation_only'
        ? 'https://draftnightout.com/?tab=charity'
        : 'https://draftnightout.com/dashboard';

    const defaultSuccessFallback = isDno ? defaultDnoFallback : `${baseUrl}/account`;
    const defaultCancelFallback = isDno ? defaultDnoFallback : `${baseUrl}/subscribe`;

    const successUrl = buildCheckoutRedirectUrl(returnUrl, defaultSuccessFallback, 'success');
    const cancelUrl = buildCheckoutRedirectUrl(returnUrl, defaultCancelFallback, 'canceled');

    // Guest donors have no WP User ID ('0'); if they left Display Name blank, mark anonymous
    const wpUserId = isAuthenticated ? String(session.user.id) : '0';
    const effectiveIsAnonymous = Boolean(isAnonymous) || (!isAuthenticated && cleanDonorName === '');
    const effectiveDonorName = effectiveIsAnonymous ? '' : cleanDonorName;

    // Build the Stripe Session Configuration
    const sessionConfig = {
      payment_method_types: ['card'],
      line_items: line_items,
      mode: mode,
      allow_promotion_codes: type !== 'dno_donation_only',
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        wpUserId: wpUserId,
        purchaseType: purchaseType,
        ticketQuantity: String(metadataTicketQty),
        donationAmount: String(parsedDonation),
        donorName: effectiveDonorName,
        isAnonymous: String(effectiveIsAnonymous),
      },
    };

    // Only pre-fill customer_email and client_reference_id when authenticated
    if (isAuthenticated) {
      sessionConfig.customer_email = session.user.email;
      sessionConfig.client_reference_id = String(session.user.id);
    }

    // Attach trial data if this is the DNO Bundle
    if (subscription_data) {
      sessionConfig.subscription_data = subscription_data;
    }

    // Create the Stripe Checkout Session
    const stripeSession = await stripe.checkout.sessions.create(sessionConfig);

    // Return the secure Stripe URL to the frontend
    return NextResponse.json({ url: stripeSession.url });
  } catch (err) {
    console.error('Stripe Checkout Error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}