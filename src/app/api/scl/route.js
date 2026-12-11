import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../auth/[...nextauth]/route';

const WP_AJAX_URL = 'https://admin.fsan.com/wp-admin/admin-ajax.php';
const WP_GRAPHQL_URL = process.env.WP_GRAPHQL_URL || 'https://admin.fsan.com/graphql';

// Block state-mutating WordPress actions from ever being triggered via GET requests
const BLOCKED_GET_ACTIONS = new Set([
  'dno_log_user_entry',
  'dno_join_league',
  'dno_update_sleeper',
  'dno_deactivate_profile',
]);

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');
  const session = await getServerSession(authOptions);

  try {
    if (type === 'dno_pool') {
      const wpUrl = session?.user?.id
        ? `${WP_AJAX_URL}?action=dno_get_leagues_pool&user_id=${encodeURIComponent(session.user.id)}&t=${Date.now()}`
        : `${WP_AJAX_URL}?action=dno_get_leagues_pool&t=${Date.now()}`;

      const res = await fetch(wpUrl, { cache: 'no-store' });
      const wpData = await res.json();

      if (!wpData.success || !wpData.data) {
        return NextResponse.json({
          leagues: [],
          user_joined_count: 0,
          allotted_entries: 0,
          joined_leagues: [],
        });
      }

      const sanitizedLeagues = wpData.data.leagues.map((l) => ({
        id: l.id,
        name: l.name,
        total_spots: l.total_spots || 12,
        filled_spots: l.filled_spots || 0,
        draft_date: l.draft_date || '',
        draft_hour: l.draft_hour || '',
        draft_minute: l.draft_minute || '',
        draft_ampm: l.draft_ampm || 'PM',
        draft_style: l.draft_style || 'fast',
      }));

      const liveLeagues = await Promise.all(
        sanitizedLeagues.map(async (league) => {
          try {
            const slpRes = await fetch(
              `https://api.sleeper.app/v1/league/${encodeURIComponent(league.id)}/rosters?t=${Date.now()}`,
              { cache: 'no-store' }
            );
            if (slpRes.ok) {
              const rosters = await slpRes.json();
              league.filled_spots = rosters.filter((r) => r.owner_id && r.owner_id !== '').length;
            }
          } catch (e) {
            console.warn(`Could not sync live roster count for ${league.id}`);
          }
          return league;
        })
      );

      const userJoinedCount = wpData.data.user_joined_count || 0;
      const allottedEntries = wpData.data.allotted_entries || 0;
      const joinedLeagues = wpData.data.joined_leagues || [];

      return NextResponse.json({
        leagues: liveLeagues,
        user_joined_count: userJoinedCount,
        allotted_entries: allottedEntries,
        joined_leagues: joinedLeagues,
      });
    }

    const action = searchParams.get('action');
    if (!action) {
      return NextResponse.json({ success: false, message: 'Action or type required' }, { status: 400 });
    }

    if (BLOCKED_GET_ACTIONS.has(action)) {
      return NextResponse.json({ success: false, message: 'Method not allowed for this action' }, { status: 405 });
    }

    const wpUrl = `${WP_AJAX_URL}?${searchParams.toString()}`;
    const res = await fetch(wpUrl, { cache: 'no-store' });
    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('DNO Bridge Proxy GET Error:', error);
    return NextResponse.json({ success: false, message: 'Proxy Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const url = new URL(request.url);
    const contentType = request.headers.get('content-type') || '';
    const wpWebhookSecret = process.env.WP_WEBHOOK_SECRET;

    // Parse JSON upfront if content-type is application/json so we can handle
    // the pre-login legacy trial check before enforcing session authentication
    let jsonBody = null;
    if (contentType.includes('application/json')) {
      jsonBody = await request.json();

      // 🛡️ PRE-LOGIN ACTION: DNO Legacy Drafter 30-Day Auto-Trial Check
      if (jsonBody?.action === 'claim-legacy-trial') {
        if (!wpWebhookSecret) {
          console.error('Missing WP_WEBHOOK_SECRET environment variable for claim-legacy-trial.');
          return NextResponse.json({ success: false }, { status: 500 });
        }

        const identifier =
          typeof jsonBody.identifier === 'string' ? jsonBody.identifier.trim() : '';

        if (!identifier || identifier.length > 254) {
          return NextResponse.json({ success: true });
        }

        const mutation = `
          mutation ClaimLegacyTrial($identifier: String!, $secret: String!) {
            claimLegacyTrial(
              input: {
                identifier: $identifier,
                secret: $secret
              }
            ) {
              success
            }
          }
        `;

        try {
          await fetch(WP_GRAPHQL_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: mutation,
              variables: {
                identifier,
                secret: wpWebhookSecret,
              },
            }),
            cache: 'no-store',
          });
        } catch (err) {
          console.warn('Server legacy trial check failed:', err);
        }

        // Return a generic response so unauthenticated callers cannot enumerate user emails
        return NextResponse.json({ success: true });
      }
    }

    // Require an authenticated session for all other POST operations
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ success: false, message: 'Authentication required' }, { status: 401 });
    }

    // 🚀 Handle JSON payloads cleanly (DNO Sleeper sync, spot claims, profile deactivation, etc.)
    if (jsonBody !== null) {
      // Reserve/Claim Spot logic
      if (jsonBody.action === 'claim-spot' || url.searchParams.get('action') === 'claim-spot') {
        if (!wpWebhookSecret) {
          console.error('Missing WP_WEBHOOK_SECRET environment variable for claim-spot.');
          return NextResponse.json(
            { success: false, message: 'Server configuration error. Please contact support.' },
            { status: 500 }
          );
        }

        const leagueId = jsonBody.leagueId;

        const wpUrl = `${WP_AJAX_URL}?action=dno_get_leagues_pool&user_id=${encodeURIComponent(session.user.id)}&t=${Date.now()}`;
        const wpRes = await fetch(wpUrl, { cache: 'no-store' });
        const wpData = await wpRes.json();

        if (!wpData.success || !wpData.data) {
          return NextResponse.json({ success: false, message: 'DNO configurations unavailable.' }, { status: 500 });
        }

        const userJoinedCount = wpData.data.user_joined_count || 0;
        const allottedEntries = wpData.data.allotted_entries || 1;

        if (userJoinedCount >= allottedEntries) {
          return NextResponse.json(
            {
              success: false,
              message: 'No available entries remaining. Purchase an additional entry token to continue!',
            },
            { status: 403 }
          );
        }

        const targetedLeague = wpData.data.leagues.find((l) => l.id === leagueId);
        if (!targetedLeague || !targetedLeague.invite_link) {
          return NextResponse.json(
            { success: false, message: 'Targeted draft room invite link missing or invalid.' },
            { status: 404 }
          );
        }

        let currentSleeperCount = targetedLeague.filled_spots;
        try {
          const slpRes = await fetch(
            `https://api.sleeper.app/v1/league/${encodeURIComponent(leagueId)}/rosters?t=${Date.now()}`,
            { cache: 'no-store' }
          );
          if (slpRes.ok) {
            const rosters = await slpRes.json();
            currentSleeperCount = rosters.filter((r) => r.owner_id && r.owner_id !== '').length;
          }
        } catch (e) {
          console.warn('Failed pre-join capacity check on Sleeper');
        }

        if (currentSleeperCount >= targetedLeague.total_spots) {
          return NextResponse.json({ success: false, message: 'This draft room is full!' }, { status: 400 });
        }

        const ledgerFormData = new FormData();
        ledgerFormData.append('action', 'dno_log_user_entry');
        ledgerFormData.append('user_id', String(session.user.id));
        ledgerFormData.append('league_id', String(leagueId));
        ledgerFormData.append('secret', wpWebhookSecret);

        try {
          const ledgerRes = await fetch(WP_AJAX_URL, {
            method: 'POST',
            body: ledgerFormData,
          });
          const ledgerData = await ledgerRes.json();

          if (!ledgerData.success) {
            throw new Error('WP ledger sync rejected');
          }
        } catch (e) {
          console.error('Failed to deduct ticket in WP:', e);
          return NextResponse.json(
            {
              success: false,
              message: 'Database sync failed while reserving spot. Roster claim aborted.',
            },
            { status: 500 }
          );
        }

        return NextResponse.json({ success: true, invite_link: targetedLeague.invite_link });
      }

      // Convert JSON body into URLSearchParams to forward to WordPress admin-ajax.php
      const params = new URLSearchParams();
      Object.keys(jsonBody).forEach((key) => {
        if (key !== 'user_id' && key !== 'secret') {
          params.append(key, jsonBody[key]);
        }
      });

      // Enforce authenticated user ID so a user cannot overwrite another user's profile
      params.set('user_id', String(session.user.id));

      // Attach server secret if forwarding a ticket ledger action
      if (
        (jsonBody.action === 'dno_log_user_entry' || jsonBody.action === 'dno_join_league') &&
        wpWebhookSecret
      ) {
        params.set('secret', wpWebhookSecret);
      }

      const wpRes = await fetch(WP_AJAX_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = await wpRes.json();
      return NextResponse.json(data);
    }

    // Handle standard FormData submissions
    const incomingFormData = await request.formData();
    const outgoingFormData = new FormData();

    for (const [key, value] of incomingFormData.entries()) {
      if (key !== 'user_id' && key !== 'secret') {
        outgoingFormData.append(key, value);
      }
    }
    outgoingFormData.set('user_id', String(session.user.id));

    const formAction = incomingFormData.get('action');
    if (
      (formAction === 'dno_log_user_entry' || formAction === 'dno_join_league') &&
      wpWebhookSecret
    ) {
      outgoingFormData.set('secret', wpWebhookSecret);
    }

    const authHeader = request.headers.get('authorization');
    const headers = {};
    if (authHeader) headers['Authorization'] = authHeader;

    const res = await fetch(WP_AJAX_URL, {
      method: 'POST',
      body: outgoingFormData,
      headers: headers,
    });

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('SCL Proxy POST Error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to process DNO action submission.' },
      { status: 500 }
    );
  }
}