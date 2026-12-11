import { NextResponse } from 'next/server';
import Stripe from 'stripe';

export const dynamic = 'force-dynamic';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const WP_GRAPHQL_URL = process.env.WP_GRAPHQL_URL || 'https://admin.fsan.com/graphql';

// Map your Stripe Price IDs to your WordPress Tiers
const priceTierMapping = {
  'price_1RsVXlBaSOn1la2fOQ0EJWIC': 'pro',      // Pro Monthly
  'price_1Rua9uBaSOn1la2fdbOXRkwM': 'pro',      // Pro Yearly
  'price_1RsVe1BaSOn1la2fTvpGPNIr': 'pro-plus', // Pro+ Monthly
  'price_1RrIpqBaSOn1la2foiaJ9ShC': 'pro-plus'  // Pro+ Yearly
};

// Known purchaseType values created by FSAN / DNO checkout
const KNOWN_PURCHASE_TYPES = new Set([
  'dno_extra_ticket',
  'dno_ticket_bundle',
  'dno_donation_only',
  'subscription',
]);

/**
 * Sanitizes custom donor/business display names from webhook metadata.
 */
function sanitizeDonorName(rawName) {
  if (typeof rawName !== 'string') return '';
  return rawName
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 60);
}

/**
 * Helper to execute parameterized GraphQL mutations against WordPress safely
 * without interpolating untrusted strings into the query body.
 */
async function executeWpGraphQL(query, variables) {
  const res = await fetch(WP_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`WordPress GraphQL HTTP error: ${res.status}`);
  }

  return res.json();
}

/**
 * GET /api/stripe/webhook
 * Simple browser health check so visiting https://fsan.com/api/stripe/webhook
 * confirms the webhook route is online and deployed.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'active',
      endpoint: '/api/stripe/webhook',
      message: 'FSAN & Draft Night Out Stripe webhook endpoint is online.',
    },
    { status: 200 }
  );
}

export async function POST(req) {
  try {
    const wpWebhookSecret = process.env.WP_WEBHOOK_SECRET;
    if (!webhookSecret || !wpWebhookSecret) {
      console.error('Missing STRIPE_WEBHOOK_SECRET or WP_WEBHOOK_SECRET environment variable.');
      return NextResponse.json({ error: 'Server webhook configuration error' }, { status: 500 });
    }

    const body = await req.text();

    // Use standard web Request headers
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      console.error('Missing Stripe signature header');
      return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
    }

    let event;

    // Verify the webhook is authentically from Stripe using our webhook secret
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
      console.error(`Webhook signature verification failed: ${err.message}`);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    // We only care about successful checkout completions
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const metadata = session?.metadata || {};

      const purchaseType = metadata.purchaseType || '';
      const hasWpUserId = metadata.wpUserId !== undefined && metadata.wpUserId !== '';
      const rawDonation = Number(metadata.donationAmount || '0');
      const donationAmount = Number.isFinite(rawDonation) && rawDonation > 0 ? rawDonation : 0;

      // 🛡️ SHARED STRIPE ACCOUNT GUARD (FF Expo / Sellout Crowds / External Payment Links):
      // If this Checkout Session does not carry FSAN/DNO metadata, return 200 OK so Stripe
      // marks delivery as successful and does not retry or disable our webhook endpoint.
      if (!KNOWN_PURCHASE_TYPES.has(purchaseType) && !hasWpUserId && donationAmount <= 0) {
        return NextResponse.json(
          {
            received: true,
            ignored: true,
            reason: 'Checkout session belongs to another site/service on this Stripe account.',
          },
          { status: 200 }
        );
      }

      // Parse integers/booleans/strings strictly before sending to WordPress
      const parsedUserId = parseInt(metadata.wpUserId || '0', 10);
      const wpUserId = Number.isInteger(parsedUserId) && parsedUserId >= 0 ? parsedUserId : 0;

      const parsedTicketQty = parseInt(metadata.ticketQuantity || '0', 10);
      const ticketQuantity =
        Number.isInteger(parsedTicketQty) && parsedTicketQty > 0 ? parsedTicketQty : 1;

      const donorName = sanitizeDonorName(metadata.donorName || '');

      // Guest donations (wpUserId === 0) without a custom donorName are treated as anonymous
      const isAnonymous =
        metadata.isAnonymous === 'true' || (wpUserId === 0 && donorName === '');

      // Safeguard: Tickets and Subscriptions MUST have a real logged-in WordPress User ID (> 0)
      const requiresUserAccount =
        purchaseType === 'dno_extra_ticket' ||
        purchaseType === 'dno_ticket_bundle' ||
        purchaseType === 'subscription';

      if (requiresUserAccount && wpUserId <= 0) {
        console.error(
          `Checkout session ${session.id} (${purchaseType}) is missing a valid wpUserId.`
        );
        // Return 200 so Stripe doesn't endlessly retry a permanently malformed session
        return NextResponse.json(
          { received: true, skipped: true, reason: 'Missing valid WP User ID for account item.' },
          { status: 200 }
        );
      }

      // Track any WordPress GraphQL sync errors so we return 500 instead of silently returning 200 OK
      const syncErrors = [];

      // 🚀 LOGIC 1: Handle DNO Ticket Purchases (Bulk or Single)
      if (purchaseType === 'dno_extra_ticket' || purchaseType === 'dno_ticket_bundle') {
        const ticketMutation = `
          mutation AddDnoTicket($userId: Int!, $amount: Int!, $secret: String!, $stripeSessionId: String) {
            addDnoTicket(
              input: {
                userId: $userId,
                amount: $amount,
                secret: $secret,
                stripeSessionId: $stripeSessionId
              }
            ) {
              success
            }
          }
        `;

        const wpJson = await executeWpGraphQL(ticketMutation, {
          userId: wpUserId,
          amount: ticketQuantity,
          secret: wpWebhookSecret,
          stripeSessionId: String(session.id),
        });

        if (wpJson.errors) {
          console.error('WordPress failed to add DNO tickets:', wpJson.errors);
          syncErrors.push('addDnoTicket failed');
        } else {
          console.log(`Successfully added ${ticketQuantity} DNO ticket(s) to WP User ${wpUserId}`);
        }
      }

      // 🚀 LOGIC 2: Handle Charity Donations (Standalone OR Bundled Add-On, Logged-In, Custom Business Name, OR Guest)
      if (donationAmount > 0) {
        const donationMutation = `
          mutation AddDnoDonation(
            $userId: Int!,
            $amount: Float!,
            $isAnonymous: Boolean!,
            $donorName: String,
            $secret: String!,
            $stripeSessionId: String
          ) {
            addDnoDonation(
              input: {
                userId: $userId,
                amount: $amount,
                isAnonymous: $isAnonymous,
                donorName: $donorName,
                secret: $secret,
                stripeSessionId: $stripeSessionId
              }
            ) {
              success
            }
          }
        `;

        const donJson = await executeWpGraphQL(donationMutation, {
          userId: wpUserId,
          amount: donationAmount,
          isAnonymous: isAnonymous,
          donorName: isAnonymous ? '' : donorName,
          secret: wpWebhookSecret,
          stripeSessionId: String(session.id),
        });

        if (donJson.errors) {
          console.error('WordPress failed to add DNO donation:', donJson.errors);
          syncErrors.push('addDnoDonation failed');
        } else {
          console.log(
            `Successfully added $${donationAmount} DNO donation (WP User: ${wpUserId}, Name: "${donorName}", Anonymous: ${isAnonymous})`
          );
        }
      }

      // 🚀 LOGIC 3: Handle Subscription Upgrades (Includes sending the Source)
      if (purchaseType === 'subscription' || purchaseType === 'dno_ticket_bundle') {
        let assignedTier = 'subscriber';

        if (purchaseType === 'dno_ticket_bundle') {
          assignedTier = 'pro-plus';
        } else {
          const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
          const purchasedPriceId = lineItems.data[0]?.price?.id;

          if (purchasedPriceId && priceTierMapping[purchasedPriceId]) {
            assignedTier = priceTierMapping[purchasedPriceId];
          } else {
            // LOG THE MISSING PRICE ID FOR EASY DEBUGGING IN VERCEL
            console.warn(
              `⚠️ WARNING: Unmapped Stripe Price ID detected: ${purchasedPriceId}. Falling back to 'subscriber'. Add this ID to priceTierMapping in your webhook!`
            );
            assignedTier = 'subscriber';
          }
        }

        const upgradeMutation = `
          mutation UpgradeUser($userId: Int!, $tier: String!, $secret: String!, $source: String!) {
            updateUserTier(
              input: {
                userId: $userId,
                tier: $tier,
                secret: $secret,
                source: $source
              }
            ) {
              success
            }
          }
        `;

        const wpJson = await executeWpGraphQL(upgradeMutation, {
          userId: wpUserId,
          tier: assignedTier,
          secret: wpWebhookSecret,
          source: purchaseType,
        });

        if (wpJson.errors) {
          console.error('WordPress failed to upgrade user:', wpJson.errors);
          syncErrors.push('updateUserTier failed');
        } else {
          console.log(
            `Successfully upgraded WP User ${wpUserId} to ${assignedTier} from source ${purchaseType}`
          );
        }
      }

      // If any WordPress GraphQL mutation returned an error, respond with 500 so Stripe
      // flags the failure and retries automatically instead of silently losing the record.
      if (syncErrors.length > 0) {
        return NextResponse.json(
          { error: 'WordPress sync failed', details: syncErrors },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error('Webhook Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}