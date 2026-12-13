import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../auth/[...nextauth]/route';

export const dynamic = 'force-dynamic';

const WP_AJAX_URL = 'https://admin.fsan.com/wp-admin/admin-ajax.php';
const WP_GRAPHQL_URL = process.env.WP_GRAPHQL_URL || 'https://admin.fsan.com/graphql';

// Strict allowlist of read-only WordPress AJAX actions permitted via GET
const ALLOWED_GET_ACTIONS = new Set([
  'dno_get_leaderboard_data',
  'dno_get_user_details',
  'dno_get_weekly_data',
  'dno_get_charity_total',
  'dno_get_site_content',
  'dno_get_user_data',
]);

// Strict ID validator (Sleeper IDs, WP user IDs, event IDs) to prevent SSRF path manipulation
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function isSafeId(val) {
  return typeof val === 'string' && SAFE_ID_PATTERN.test(val);
}

function isSessionAdmin(session) {
  return (
    Array.isArray(session?.user?.roles) &&
    session.user.roles.some((r) => String(r).toLowerCase() === 'administrator')
  );
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');
  const session = await getServerSession(authOptions);
  const wpWebhookSecret = process.env.WP_WEBHOOK_SECRET;

  try {
    if (type === 'dno_pool') {
      const wpParams = new URLSearchParams({
        action: 'dno_get_leagues_pool',
        t: String(Date.now()),
      });

      if (session?.user?.id && isSafeId(String(session.user.id))) {
        wpParams.set('user_id', String(session.user.id));
        if (wpWebhookSecret) {
          wpParams.set('secret', wpWebhookSecret);
        }
      }

      const res = await fetch(`${WP_AJAX_URL}?${wpParams.toString()}`, { cache: 'no-store' });
      const wpData = await res.json();

      if (!wpData.success || !wpData.data) {
        return NextResponse.json({
          leagues: [],
          user_joined_count: 0,
          allotted_entries: 0,
          joined_leagues: [],
          joined_leagues_details: [],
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
          const safeLeagueId = String(league.id || '');
          if (!isSafeId(safeLeagueId)) return league;
          try {
            const slpRes = await fetch(
              `https://api.sleeper.app/v1/league/${safeLeagueId}/rosters?t=${Date.now()}`,
              { cache: 'no-store' }
            );
            if (slpRes.ok) {
              const rosters = await slpRes.json();
              league.filled_spots = rosters.filter((r) => r.owner_id && r.owner_id !== '').length;
            }
          } catch (e) {
            console.warn(`Could not sync live roster count for ${safeLeagueId}`);
          }
          return league;
        })
      );

      const userJoinedCount = Number(wpData.data.user_joined_count ?? 0);
      const allottedEntries = Number(wpData.data.allotted_entries ?? 0);
      const joinedLeagues = Array.isArray(wpData.data.joined_leagues)
        ? wpData.data.joined_leagues.map(String)
        : [];
      const joinedLeaguesDetails = Array.isArray(wpData.data.joined_leagues_details)
        ? wpData.data.joined_leagues_details
        : [];

      return NextResponse.json({
        leagues: liveLeagues,
        user_joined_count: userJoinedCount,
        allotted_entries: allottedEntries,
        joined_leagues: joinedLeagues,
        joined_leagues_details: joinedLeaguesDetails,
      });
    }

    const action = searchParams.get('action') || '';
    if (!ALLOWED_GET_ACTIONS.has(action)) {
      return NextResponse.json({ success: false, message: 'Invalid or unsupported GET action.' }, { status: 400 });
    }

    // Build a strictly allowlisted query string instead of forwarding arbitrary user parameters
    const safeWpParams = new URLSearchParams({
      action,
      t: String(Date.now()),
    });

    const userIdParam = searchParams.get('user_id');
    if (userIdParam) {
      if (!isSafeId(userIdParam)) {
        return NextResponse.json({ success: false, message: 'Invalid user_id.' }, { status: 400 });
      }
      safeWpParams.set('user_id', userIdParam);
    }

    const leagueIdParam = searchParams.get('league_id');
    if (leagueIdParam) {
      if (!isSafeId(leagueIdParam)) {
        return NextResponse.json({ success: false, message: 'Invalid league_id.' }, { status: 400 });
      }
      safeWpParams.set('league_id', leagueIdParam);
    }

    const weekParam = searchParams.get('week');
    if (weekParam) {
      const weekNum = parseInt(weekParam, 10);
      if (!Number.isInteger(weekNum) || weekNum < 1 || weekNum > 18) {
        return NextResponse.json({ success: false, message: 'Invalid week.' }, { status: 400 });
      }
      safeWpParams.set('week', String(weekNum));
    }

    const res = await fetch(`${WP_AJAX_URL}?${safeWpParams.toString()}`, { cache: 'no-store' });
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

    let jsonBody = null;
    if (contentType.includes('application/json')) {
      jsonBody = await request.json();

      // PRE-LOGIN ACTION: DNO Legacy Drafter 30-Day Auto-Trial Check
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

        return NextResponse.json({ success: true });
      }
    }

    // Require an authenticated session for all other POST operations
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ success: false, message: 'Authentication required' }, { status: 401 });
    }

    if (jsonBody !== null) {
      const requestedAction = String(jsonBody.action || url.searchParams.get('action') || '');

      // DOUBLE-LOCKED ADMIN ACTIONS
      if (requestedAction === 'dno_admin_save_site_content' || requestedAction === 'dno_admin_manage_attendees') {
        if (!isSessionAdmin(session)) {
          return NextResponse.json(
            { success: false, message: 'Forbidden: WordPress Administrator access required.' },
            { status: 403 }
          );
        }

        if (!wpWebhookSecret) {
          console.error('Missing WP_WEBHOOK_SECRET for admin action:', requestedAction);
          return NextResponse.json(
            { success: false, message: 'Server configuration error.' },
            { status: 500 }
          );
        }

        const adminPayload = {
          ...jsonBody,
          action: requestedAction,
          admin_user_id: Number(session.user.id),
          secret: wpWebhookSecret,
        };

        const wpAdminRes = await fetch(
          `${WP_AJAX_URL}?action=${requestedAction}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(adminPayload),
            cache: 'no-store',
          }
        );

        const wpAdminJson = await wpAdminRes.json();
        return NextResponse.json(wpAdminJson, { status: wpAdminJson.success ? 200 : 400 });
      }

      // Reserve/Claim Spot logic
      if (requestedAction === 'claim-spot') {
        if (!wpWebhookSecret) {
          console.error('Missing WP_WEBHOOK_SECRET environment variable for claim-spot.');
          return NextResponse.json(
            { success: false, message: 'Server configuration error. Please contact support.' },
            { status: 500 }
          );
        }

        const leagueId = String(jsonBody.leagueId || jsonBody.league_id || '').trim();
        if (!isSafeId(leagueId)) {
          return NextResponse.json({ success: false, message: 'Valid League ID is required.' }, { status: 400 });
        }

        const wpParams = new URLSearchParams({
          action: 'dno_get_leagues_pool',
          user_id: String(session.user.id),
          secret: wpWebhookSecret,
          t: String(Date.now()),
        });

        const wpRes = await fetch(`${WP_AJAX_URL}?${wpParams.toString()}`, { cache: 'no-store' });
        const wpData = await wpRes.json();

        if (!wpData.success || !wpData.data) {
          return NextResponse.json({ success: false, message: 'DNO configurations unavailable.' }, { status: 500 });
        }

        const userJoinedCount = Number(wpData.data.user_joined_count ?? 0);
        const allottedEntries = Number(wpData.data.allotted_entries ?? 0);
        const alreadyJoinedIds = Array.isArray(wpData.data.joined_leagues)
          ? wpData.data.joined_leagues.map(String)
          : [];
        const joinedDetails = Array.isArray(wpData.data.joined_leagues_details)
          ? wpData.data.joined_leagues_details
          : [];

        if (alreadyJoinedIds.includes(leagueId)) {
          const existingLeague = joinedDetails.find((l) => String(l.id) === leagueId);
          if (existingLeague?.invite_link) {
            return NextResponse.json({
              success: true,
              invite_link: existingLeague.invite_link,
              already_joined: true,
            });
          }
        }

        if (userJoinedCount >= allottedEntries) {
          return NextResponse.json(
            {
              success: false,
              message: 'No available entries remaining. Purchase an additional entry token to continue!',
            },
            { status: 403 }
          );
        }

        const targetedLeague = (wpData.data.leagues || []).find((l) => String(l.id) === leagueId);
        if (!targetedLeague) {
          return NextResponse.json(
            { success: false, message: 'This division is not currently open for registration.' },
            { status: 404 }
          );
        }

        let currentSleeperCount = Number(targetedLeague.filled_spots || 0);
        const totalSpots = Number(targetedLeague.total_spots || 12);
        try {
          const slpRes = await fetch(
            `https://api.sleeper.app/v1/league/${leagueId}/rosters?t=${Date.now()}`,
            { cache: 'no-store' }
          );
          if (slpRes.ok) {
            const rosters = await slpRes.json();
            currentSleeperCount = rosters.filter((r) => r.owner_id && r.owner_id !== '').length;
          }
        } catch (e) {
          console.warn('Failed pre-join capacity check on Sleeper');
        }

        if (currentSleeperCount >= totalSpots) {
          return NextResponse.json({ success: false, message: 'This draft room is full!' }, { status: 400 });
        }

        const ledgerFormData = new FormData();
        ledgerFormData.append('action', 'dno_log_user_entry');
        ledgerFormData.append('user_id', String(session.user.id));
        ledgerFormData.append('league_id', leagueId);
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

        const confirmParams = new URLSearchParams({
          action: 'dno_get_leagues_pool',
          user_id: String(session.user.id),
          secret: wpWebhookSecret,
          t: String(Date.now()),
        });
        const confirmRes = await fetch(`${WP_AJAX_URL}?${confirmParams.toString()}`, { cache: 'no-store' });
        const confirmData = await confirmRes.json();
        const confirmedLeague = (confirmData?.data?.joined_leagues_details || []).find(
          (l) => String(l.id) === leagueId
        );

        if (!confirmedLeague?.invite_link) {
          return NextResponse.json(
            {
              success: false,
              message: 'Spot reserved, but invite link could not be retrieved. Please check your Dashboard.',
            },
            { status: 500 }
          );
        }

        return NextResponse.json({
          success: true,
          invite_link: confirmedLeague.invite_link,
        });
      }

      if (requestedAction === 'dno_log_user_entry' || requestedAction === 'dno_join_league') {
        return NextResponse.json(
          { success: false, message: 'Use claim-spot to reserve a division entry.' },
          { status: 400 }
        );
      }

      const params = new URLSearchParams();
      Object.keys(jsonBody).forEach((key) => {
        if (key !== 'user_id' && key !== 'secret' && key !== 'admin_user_id') {
          params.append(key, jsonBody[key]);
        }
      });

      params.set('user_id', String(session.user.id));

      const wpRes = await fetch(WP_AJAX_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = await wpRes.json();
      return NextResponse.json(data);
    }

    const incomingFormData = await request.formData();
    const formAction = String(incomingFormData.get('action') || '');

    if (
      formAction === 'dno_log_user_entry' ||
      formAction === 'dno_join_league' ||
      formAction.startsWith('dno_admin_')
    ) {
      return NextResponse.json(
        { success: false, message: 'Invalid submission method for this action.' },
        { status: 400 }
      );
    }

    const outgoingFormData = new FormData();
    for (const [key, value] of incomingFormData.entries()) {
      if (key !== 'user_id' && key !== 'secret' && key !== 'admin_user_id') {
        outgoingFormData.append(key, value);
      }
    }
    outgoingFormData.set('user_id', String(session.user.id));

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