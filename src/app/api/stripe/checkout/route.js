import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import sanitizeHtml from 'sanitize-html';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../../auth/[...nextauth]/route';

export const dynamic = 'force-dynamic';

const WP_AJAX_URL = 'https://admin.fsan.com/wp-admin/admin-ajax.php';

// Security allowlist of trusted origins to prevent Open Redirect vulnerabilities
const ALLOWED_ORIGINS = [
  'https://fsan.com',
  'https://www.fsan.com',
  'https://draftnightout.com',
  'https://www.draftnightout.com',
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000'] : []),
];

let cachedStripeClient = null;

/**
 * Lazily initializes Stripe so a missing local .env.local key returns a clean error
 * rather than crashing module evaluation.
 */
function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error(
      'Missing STRIPE_SECRET_KEY environment variable. Add STRIPE_SECRET_KEY to .env.local and restart npm run dev.'
    );
  }
  if (!cachedStripeClient) {
    cachedStripeClient = new Stripe(key);
  }
  return cachedStripeClient;
}

/**
 * Sanitizes plain text strings (donor display names, attendee names, charity names)
 * using sanitize-html instead of regex stripping.
 */
function sanitizePlainText(raw, maxLen = 60) {
  if (typeof raw !== 'string') return '';
  const stripped = sanitizeHtml(raw, { allowedTags: [], allowedAttributes: {} });
  return stripped
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates email format before passing customer_email to Stripe Checkout
 * so malformed CSV emails never cause Stripe to reject the session.
 */
function isValidStripeEmail(email) {
  if (typeof email !== 'string' || email.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveBaseUrl(req, isDno) {
  const defaultDomain = isDno ? 'https://draftnightout.com' : 'https://fsan.com';

  const requestOrigin = req.headers.get('origin');
  if (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin)) {
    return requestOrigin;
  }

  const envBaseUrl = process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/$/, '');
  if (envBaseUrl && ALLOWED_ORIGINS.includes(envBaseUrl)) {
    return envBaseUrl;
  }

  return defaultDomain;
}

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

async function fetchAuthoritativeSiteContent() {
  const res = await fetch(`${WP_AJAX_URL}?action=dno_get_site_content&t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Failed to load DNO event & bundle configurations from WordPress.');
  }
  const json = await res.json();
  if (!json?.success || !json?.data) {
    throw new Error('Invalid DNO configuration payload.');
  }
  return json.data;
}

export async function POST(req) {
  try {
    const stripe = getStripeClient();

    const session = await getServerSession(authOptions);
    const isAuthenticated = Boolean(session?.user?.email && session?.user?.id);
    const isWordPressAdmin =
      Array.isArray(session?.user?.roles) &&
      session.user.roles.some((r) => String(r).toLowerCase() === 'administrator');

    const body = await req.json();

    let {
      priceId,
      type,
      returnUrl,
      quantity = 1,
      donationAmount = 0,
      donorName = '',
      charityName = '',
      isAnonymous = false,
      eventId = '',
      ticketType = 'drafter',
      attendeeId = '',
      attendeeName = '',
      attendeeEmail = '',
      bundleId = '',
    } = body;

    const allowsGuestCheckout =
      type === 'dno_donation_only' || type === 'dno_live_event_ticket';

    if (!allowsGuestCheckout && !isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    if (type === 'dno_raffle_bundle' && !isWordPressAdmin) {
      return NextResponse.json(
        { error: 'Forbidden: WordPress Administrator access required for raffle check-in POS.' },
        { status: 403 }
      );
    }

    const ticketQty = Math.max(1, Math.min(25, parseInt(quantity, 10) || 1));

    const rawDonation = Number(donationAmount);
    const parsedDonation = Number.isFinite(rawDonation) && rawDonation > 0 ? rawDonation : 0;

    if (parsedDonation > 50000) {
      return NextResponse.json(
        { error: 'Donation amount exceeds maximum single-transaction limit.' },
        { status: 400 }
      );
    }

    const cleanDonorName = sanitizePlainText(donorName, 60);
    const safeCharityName = sanitizePlainText(charityName, 80) || 'our featured charity';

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
    let extraMetadata = {};
    let overrideCustomerEmail =
      isAuthenticated && isValidStripeEmail(session.user.email) ? session.user.email : undefined;
    let collectAttendeeNameField = false;

    if (type === 'dno_bundle') {
      mode = 'subscription';
      purchaseType = 'dno_ticket_bundle';

      const dnoBundlePriceId = 'price_1Tze2DBaSOn1la2fjK7ediju';
      const proPlusMonthlyPriceId =
        process.env.STRIPE_PRO_PLUS_MONTHLY_PRICE_ID || 'price_1RsVe1BaSOn1la2fTvpGPNIr';

      line_items = [
        {
          price: dnoBundlePriceId,
          quantity: ticketQty,
        },
        {
          price: proPlusMonthlyPriceId,
          quantity: 1,
        },
      ];

      subscription_data = {
        trial_period_days: 30,
      };
    } else if (type === 'dno_extra_ticket') {
      mode = 'payment';
      purchaseType = 'dno_extra_ticket';

      const dnoExtraTicketPriceId = 'price_1TzeUyBaSOn1la2fhgegZYeC';

      line_items = [
        {
          price: dnoExtraTicketPriceId,
          quantity: ticketQty,
        },
      ];
    } else if (type === 'dno_live_event_ticket') {
      const safeEventId = sanitizePlainText(String(eventId || ''), 80);
      const safeTicketType = ticketType === 'spectator' ? 'spectator' : 'drafter';

      if (!safeEventId) {
        return NextResponse.json({ error: 'Live event ID is required.' }, { status: 400 });
      }

      const siteContent = await fetchAuthoritativeSiteContent();
      const targetEvent = (siteContent.live_events || []).find(
        (ev) => String(ev.id) === safeEventId
      );

      if (!targetEvent) {
        return NextResponse.json({ error: 'Live event not found.' }, { status: 404 });
      }

      if (targetEvent.ticket_source !== 'dno' || targetEvent.status !== 'open') {
        return NextResponse.json(
          { error: 'Registration is not currently open for this live event on DNO.' },
          { status: 400 }
        );
      }

      if (safeTicketType === 'spectator' && !targetEvent.spectator_enabled) {
        return NextResponse.json(
          { error: 'Spectator passes are not available for this live event.' },
          { status: 400 }
        );
      }

      const capacity =
        safeTicketType === 'spectator'
          ? Number(targetEvent.spectator_capacity || 0)
          : Number(targetEvent.drafter_capacity || 0);
      const sold =
        safeTicketType === 'spectator'
          ? Number(targetEvent.spectator_sold || 0)
          : Number(targetEvent.drafter_sold || 0);

      if (capacity > 0 && sold + ticketQty > capacity) {
        const remaining = Math.max(0, capacity - sold);
        return NextResponse.json(
          {
            error:
              remaining === 0
                ? `Sorry, ${safeTicketType} spots for ${targetEvent.city} are sold out!`
                : `Only ${remaining} ${safeTicketType} spot(s) remaining for ${targetEvent.city}.`,
          },
          { status: 400 }
        );
      }

      const unitPriceDollars =
        safeTicketType === 'spectator'
          ? Number(targetEvent.spectator_price || 20)
          : Number(targetEvent.drafter_price || 35);

      if (!Number.isFinite(unitPriceDollars) || unitPriceDollars < 1) {
        return NextResponse.json({ error: 'Invalid event ticket price configured.' }, { status: 400 });
      }

      const cleanAttName =
        sanitizePlainText(attendeeName, 100) ||
        (isAuthenticated ? sanitizePlainText(session.user.name || '', 100) : '');

      mode = 'payment';
      purchaseType = 'dno_live_event_ticket';
      metadataTicketQty = ticketQty;
      collectAttendeeNameField = !cleanAttName;

      const passLabel =
        safeTicketType === 'spectator' ? 'Spectator Party Pass' : 'Live Draft Entry Ticket';

      line_items = [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `DNO Live Event (${targetEvent.city}) — ${passLabel}`,
              description: `${targetEvent.date_label} • ${targetEvent.venue_name}`,
            },
            unit_amount: Math.round(unitPriceDollars * 100),
          },
          quantity: ticketQty,
        },
      ];

      extraMetadata = {
        eventId: safeEventId,
        ticketType: safeTicketType,
        attendeeName: cleanAttName,
      };
    } else if (type === 'dno_raffle_bundle') {
      const safeEventId = sanitizePlainText(String(eventId || ''), 80);
      const safeBundleId = sanitizePlainText(String(bundleId || ''), 80);
      const safeAttendeeId = sanitizePlainText(String(attendeeId || ''), 80);
      const safeAttendeeName =
        sanitizePlainText(String(attendeeName || ''), 100) || 'Walk-Up Raffle Buyer';
      const safeAttendeeEmail = sanitizePlainText(String(attendeeEmail || ''), 120);

      if (!safeEventId || !safeBundleId) {
        return NextResponse.json(
          { error: 'Event ID and Raffle Bundle ID are required.' },
          { status: 400 }
        );
      }

      const siteContent = await fetchAuthoritativeSiteContent();
      const targetEvent = (siteContent.live_events || []).find(
        (ev) => String(ev.id) === safeEventId
      );
      const targetBundle = (siteContent.raffle_bundles || []).find(
        (b) => String(b.id) === safeBundleId
      );

      if (!targetEvent) {
        return NextResponse.json(
          { error: 'Live event not found in WordPress. Make sure you clicked Save & Publish Live Events first.' },
          { status: 404 }
        );
      }
      if (!targetBundle) {
        return NextResponse.json(
          { error: 'Raffle bundle not found in WordPress. Make sure you clicked Save Raffle Bundles first.' },
          { status: 404 }
        );
      }

      const bundleTickets = Math.max(1, parseInt(targetBundle.tickets, 10) || 1);
      const bundlePriceDollars = Number(targetBundle.price || 0);

      if (!Number.isFinite(bundlePriceDollars) || bundlePriceDollars < 1) {
        return NextResponse.json({ error: 'Invalid raffle bundle price.' }, { status: 400 });
      }

      mode = 'payment';
      purchaseType = 'dno_raffle_bundle';
      metadataTicketQty = 0;

      overrideCustomerEmail = isValidStripeEmail(safeAttendeeEmail)
        ? safeAttendeeEmail
        : undefined;

      line_items = [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `DNO Live Raffle — ${targetBundle.label} (${bundleTickets} Tickets)`,
              description: `${targetEvent.city} • Attendee: ${safeAttendeeName}`,
            },
            unit_amount: Math.round(bundlePriceDollars * 100),
          },
          quantity: 1,
        },
      ];

      extraMetadata = {
        eventId: safeEventId,
        attendeeId: safeAttendeeId,
        attendeeName: safeAttendeeName,
        raffleTickets: String(bundleTickets),
        raffleAmount: String(bundlePriceDollars),
      };
    } else if (type === 'dno_donation_only') {
      if (parsedDonation < 1) {
        return NextResponse.json(
          { error: 'Please enter a valid donation amount of at least $1.00.' },
          { status: 400 }
        );
      }

      mode = 'payment';
      purchaseType = 'dno_donation_only';
      metadataTicketQty = 0;
    } else if (priceId && typeof priceId === 'string' && priceId.startsWith('price_')) {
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

    if (parsedDonation > 0 && type !== 'dno_raffle_bundle') {
      line_items.push({
        price_data: {
          currency: 'usd',
          product_data: {
            name: 'DNO Charity Donation',
            description: `100% of this donation goes directly to supporting ${safeCharityName}!`,
          },
          unit_amount: Math.round(parsedDonation * 100),
        },
        quantity: 1,
      });
    }

    const isDno =
      type === 'dno_bundle' ||
      type === 'dno_extra_ticket' ||
      type === 'dno_donation_only' ||
      type === 'dno_live_event_ticket' ||
      type === 'dno_raffle_bundle';
    const baseUrl = resolveBaseUrl(req, isDno);

    const defaultDnoFallback =
      type === 'dno_donation_only'
        ? 'https://draftnightout.com/?tab=charity'
        : type === 'dno_live_event_ticket'
          ? 'https://draftnightout.com/?tab=drafts'
          : 'https://draftnightout.com/dashboard';

    const defaultSuccessFallback = isDno ? defaultDnoFallback : `${baseUrl}/account`;
    const defaultCancelFallback = isDno ? defaultDnoFallback : `${baseUrl}/subscribe`;

    const successUrl = buildCheckoutRedirectUrl(returnUrl, defaultSuccessFallback, 'success');
    const cancelUrl = buildCheckoutRedirectUrl(returnUrl, defaultCancelFallback, 'canceled');

    const wpUserId =
      type === 'dno_raffle_bundle' ? '0' : isAuthenticated ? String(session.user.id) : '0';

    const effectiveDonation = type === 'dno_raffle_bundle' ? 0 : parsedDonation;
    const effectiveIsAnonymous = Boolean(isAnonymous) || (!isAuthenticated && cleanDonorName === '');
    const effectiveDonorName = effectiveIsAnonymous ? '' : cleanDonorName;

    const sessionConfig = {
      payment_method_types: ['card'],
      line_items: line_items,
      mode: mode,
      allow_promotion_codes: type !== 'dno_donation_only' && type !== 'dno_raffle_bundle',
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        wpUserId: wpUserId,
        purchaseType: purchaseType,
        ticketQuantity: String(metadataTicketQty),
        donationAmount: String(effectiveDonation),
        donorName: effectiveDonorName,
        isAnonymous: String(effectiveIsAnonymous),
        ...extraMetadata,
      },
    };

    if (overrideCustomerEmail) {
      sessionConfig.customer_email = overrideCustomerEmail;
    }

    if (isAuthenticated && type !== 'dno_raffle_bundle') {
      sessionConfig.client_reference_id = String(session.user.id);
    }

    if (collectAttendeeNameField) {
      sessionConfig.custom_fields = [
        {
          key: 'attendee_full_name',
          label: {
            type: 'custom',
            custom: 'Attendee Full Name (for Event Check-In)',
          },
          type: 'text',
        },
      ];
    }

    if (subscription_data) {
      sessionConfig.subscription_data = subscription_data;
    }

    const stripeSession = await stripe.checkout.sessions.create(sessionConfig);

    return NextResponse.json({ url: stripeSession.url });
  } catch (err) {
    console.error('Stripe Checkout Error:', err);
    const clientErrorMessage =
      process.env.NODE_ENV !== 'production' && err?.message
        ? err.message
        : 'Internal Server Error';
    return NextResponse.json({ error: clientErrorMessage }, { status: 500 });
  }
}