import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import sanitizeHtml from 'sanitize-html';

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
  'dno_live_event_ticket',
  'dno_raffle_bundle',
  'subscription',
]);

/**
 * Sanitizes plain text strings from webhook metadata / Stripe customer fields
 * using sanitize-html instead of regex stripping.
 */
function sanitizePlainText(raw, maxLen = 100) {
  if (typeof raw !== 'string') return '';
  const stripped = sanitizeHtml(raw, { allowedTags: [], allowedAttributes: {} });
  return stripped
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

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
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      console.error('Missing Stripe signature header');
      return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
    }

    let event;

    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
      console.error(`Webhook signature verification failed: ${err.message}`);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const metadata = session?.metadata || {};

      const purchaseType = metadata.purchaseType || '';
      const hasWpUserId = metadata.wpUserId !== undefined && metadata.wpUserId !== '';
      const rawDonation = Number(metadata.donationAmount || '0');
      const donationAmount = Number.isFinite(rawDonation) && rawDonation > 0 ? rawDonation : 0;

      // SHARED STRIPE ACCOUNT GUARD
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

      const parsedUserId = parseInt(metadata.wpUserId || '0', 10);
      const wpUserId = Number.isInteger(parsedUserId) && parsedUserId >= 0 ? parsedUserId : 0;

      const parsedTicketQty = parseInt(metadata.ticketQuantity || '0', 10);
      const ticketQuantity =
        Number.isInteger(parsedTicketQty) && parsedTicketQty > 0 ? parsedTicketQty : 1;

      const donorName = sanitizePlainText(metadata.donorName || '', 60);

      const isAnonymous =
        metadata.isAnonymous === 'true' || (wpUserId === 0 && donorName === '');

      const requiresUserAccount =
        purchaseType === 'dno_extra_ticket' ||
        purchaseType === 'dno_ticket_bundle' ||
        purchaseType === 'subscription';

      if (requiresUserAccount && wpUserId <= 0) {
        console.error(
          `Checkout session ${session.id} (${purchaseType}) is missing a valid wpUserId.`
        );
        return NextResponse.json(
          { received: true, skipped: true, reason: 'Missing valid WP User ID for account item.' },
          { status: 200 }
        );
      }

      const syncErrors = [];

      // LOGIC 1: Handle Online DNO Ticket Purchases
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

      // LOGIC 2: Handle Live Event Drafter / Spectator Ticket Purchases
      if (purchaseType === 'dno_live_event_ticket') {
        const eventId = sanitizePlainText(metadata.eventId || '', 80);
        const ticketType = metadata.ticketType === 'spectator' ? 'spectator' : 'drafter';

        const customNameField = Array.isArray(session.custom_fields)
          ? session.custom_fields.find((f) => f.key === 'attendee_full_name')
          : null;

        const resolvedName =
          sanitizePlainText(metadata.attendeeName || '', 100) ||
          sanitizePlainText(customNameField?.text?.value || '', 100) ||
          sanitizePlainText(session.customer_details?.name || '', 100);

        const resolvedEmail = sanitizePlainText(
          session.customer_details?.email || session.customer_email || '',
          120
        ).toLowerCase();

        const liveEventMutation = `
          mutation AddDnoLiveEventAttendee(
            $eventId: String!,
            $name: String,
            $email: String,
            $ticketType: String!,
            $quantity: Int!,
            $wpUserId: Int!,
            $stripeSessionId: String,
            $secret: String!
          ) {
            addDnoLiveEventAttendee(
              input: {
                eventId: $eventId,
                name: $name,
                email: $email,
                ticketType: $ticketType,
                quantity: $quantity,
                wpUserId: $wpUserId,
                stripeSessionId: $stripeSessionId,
                secret: $secret
              }
            ) {
              success
            }
          }
        `;

        const evJson = await executeWpGraphQL(liveEventMutation, {
          eventId,
          name: resolvedName,
          email: resolvedEmail,
          ticketType,
          quantity: ticketQuantity,
          wpUserId,
          stripeSessionId: String(session.id),
          secret: wpWebhookSecret,
        });

        if (evJson.errors) {
          console.error('WordPress failed to add Live Event attendee:', evJson.errors);
          syncErrors.push('addDnoLiveEventAttendee failed');
        } else {
          console.log(
            `Successfully added Live Event attendee (${resolvedName}, ${ticketType} x${ticketQuantity}) to ${eventId}`
          );
        }
      }

      // LOGIC 3: Handle Door Check-In Raffle Bundle Purchases
      if (purchaseType === 'dno_raffle_bundle') {
        const eventId = sanitizePlainText(metadata.eventId || '', 80);
        const attendeeId = sanitizePlainText(metadata.attendeeId || '', 80);
        const attendeeName =
          sanitizePlainText(metadata.attendeeName || '', 100) ||
          sanitizePlainText(session.customer_details?.name || '', 100) ||
          'Walk-Up Raffle Buyer';
        const raffleTickets = Math.max(1, parseInt(metadata.raffleTickets || '1', 10) || 1);
        const raffleAmount = Math.max(0, parseFloat(metadata.raffleAmount || '0') || 0);

        const raffleMutation = `
          mutation AddDnoRafflePurchase(
            $eventId: String!,
            $attendeeId: String,
            $attendeeName: String,
            $tickets: Int!,
            $amount: Float!,
            $stripeSessionId: String,
            $secret: String!
          ) {
            addDnoRafflePurchase(
              input: {
                eventId: $eventId,
                attendeeId: $attendeeId,
                attendeeName: $attendeeName,
                tickets: $tickets,
                amount: $amount,
                stripeSessionId: $stripeSessionId,
                secret: $secret
              }
            ) {
              success
            }
          }
        `;

        const rafJson = await executeWpGraphQL(raffleMutation, {
          eventId,
          attendeeId,
          attendeeName,
          tickets: raffleTickets,
          amount: raffleAmount,
          stripeSessionId: String(session.id),
          secret: wpWebhookSecret,
        });

        if (rafJson.errors) {
          console.error('WordPress failed to record Raffle purchase:', rafJson.errors);
          syncErrors.push('addDnoRafflePurchase failed');
        } else {
          console.log(
            `Successfully credited ${raffleTickets} raffle ticket(s) ($${raffleAmount}) for ${attendeeName} on ${eventId}`
          );
        }
      }

      // LOGIC 4: Handle Charity Donations
      if (donationAmount > 0 && purchaseType !== 'dno_raffle_bundle') {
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

      // LOGIC 5: Handle Subscription Upgrades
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