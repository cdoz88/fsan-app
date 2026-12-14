"use client";
import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Trophy, Share2, Gift, UserCog, ShieldAlert, ArrowLeft, Loader2 } from 'lucide-react';

// Importing Modular Components
import DNOHeader from '../../../components/dno/DNOHeader';
import GraphicTab from '../../../components/dno/tabs/GraphicTab';
import MyLeaguesTab from '../../../components/dno/tabs/dashboard/MyLeaguesTab';
import PerksTab from '../../../components/dno/tabs/dashboard/PerksTab';
import AccountTab from '../../../components/dno/tabs/dashboard/AccountTab';
import AdminTab from '../../../components/dno/tabs/dashboard/AdminTab';
import PurchaseModal from '../../../components/dno/dashboard/PurchaseModal';
import StatsModal from '../../../components/dno/dashboard/StatsModal';
import DashboardHero from '../../../components/dno/dashboard/DashboardHero';

const VALID_DASHBOARD_TABS = new Set(['my-leagues', 'share', 'perks', 'account', 'admin']);

function isCleanDnoHost() {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase().includes('draftnightout.com');
}

function getDnoLobbyPath() {
  return isCleanDnoHost() ? '/' : '/dno';
}

function getDnoDashboardUrl(tab) {
  if (typeof window === 'undefined') return '/dno/dashboard';
  const basePath = isCleanDnoHost() ? '/dashboard' : '/dno/dashboard';
  const url = new URL(basePath, window.location.origin);
  if (tab && VALID_DASHBOARD_TABS.has(tab)) {
    url.searchParams.set('tab', tab);
  }
  return url.toString();
}

/**
 * Validates external or relative URLs before storing/passing into href attributes
 * to block javascript: or protocol-relative // open-redirect injection.
 */
function sanitizeSafeHref(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

function DashboardContent() {
  const { data: session, status } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Stable primitive User ID so NextAuth's window-focus session refreshes
  // do not re-trigger data fetches or unmount active tabs/forms.
  const currentUserId = session?.user?.id ? String(session.user.id) : null;
  const loadedUserIdRef = useRef(null);
  const hydratedCacheUserIdRef = useRef(null);

  // Check if the authenticated user holds the WordPress Administrator role
  const isWordPressAdmin =
    Array.isArray(session?.user?.roles) &&
    session.user.roles.some((r) => String(r).toLowerCase() === 'administrator');

  const rawInitialTab = searchParams.get('tab');
  const initialTab =
    rawInitialTab && VALID_DASHBOARD_TABS.has(rawInitialTab) ? rawInitialTab : 'my-leagues';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [hasOpenedAdmin, setHasOpenedAdmin] = useState(initialTab === 'admin');
  const [hasBootstrapped, setHasBootstrapped] = useState(false);

  const [ticketCount, setTicketCount] = useState(0);
  const [userJoinedCount, setUserJoinedCount] = useState(0);
  const [isLegacyDrafter, setIsLegacyDrafter] = useState(false);

  const [myLeagues, setMyLeagues] = useState([]);
  const [liveLeaderboard, setLiveLeaderboard] = useState({ teams: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [loadingLeagues, setLoadingLeagues] = useState(false);

  const hasPurchasedTicket = ticketCount > 0 || userJoinedCount > 0 || isLegacyDrafter;

  const [rookieGuideUrl, setRookieGuideUrl] = useState(null);
  const [guideLoading, setGuideLoading] = useState(true);

  const [selectedTeam, setSelectedTeam] = useState(null);
  const [modalData, setModalData] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);

  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [purchaseQuantity, setPurchaseQuantity] = useState(1);
  const [donationAmount, setDonationAmount] = useState(0);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPortalLoading, setIsPortalLoading] = useState(false);

  const [sleeperInput, setSleeperInput] = useState('');
  const [livePreviewUser, setLivePreviewUser] = useState(null);
  const [syncedSleeperUser, setSyncedSleeperUser] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [isEditingSync, setIsEditingSync] = useState(false);

  const getDnoStorageKey = (userId) => `dno_dedicated_sleeper_${userId}`;

  useEffect(() => {
    const checkoutStatus = searchParams.get('checkout');
    const posEventParam = searchParams.get('posEvent');

    // Let AdminTab handle ?posEvent=...&checkout=... cleanup after reading Door Raffle POS results
    if (posEventParam) return;

    if (checkoutStatus && typeof window !== 'undefined') {
      const tabParam = searchParams.get('tab');
      const safeTab = tabParam && VALID_DASHBOARD_TABS.has(tabParam) ? tabParam : activeTab;
      const leagueIdParam = searchParams.get('leagueId');

      const nextParams = new URLSearchParams();
      nextParams.set('tab', safeTab);
      if (leagueIdParam && /^[a-zA-Z0-9_-]{1,64}$/.test(leagueIdParam)) {
        nextParams.set('leagueId', leagueIdParam);
      }

      const cleanUrl = `${window.location.pathname}?${nextParams.toString()}`;
      window.history.replaceState(null, '', cleanUrl);
    }
  }, [searchParams, activeTab]);

  const fetchRookieGuide = useCallback(async () => {
    setGuideLoading(true);
    try {
      const res = await fetch(`https://admin.fsan.com/graphql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `
          query GetRookieGuide {
            guideByLocation: menuItems(where: {location: ROOKIE_GUIDE}) { nodes { url path uri } }
            guideBySlug: menu(id: "rookie-guide", idType: SLUG) { menuItems { nodes { url path uri } } }
          }
        `,
        }),
        cache: 'no-store',
      });
      const json = await res.json();
      let guideNodes =
        json?.data?.guideByLocation?.nodes || json?.data?.guideBySlug?.menuItems?.nodes;
      if (guideNodes && guideNodes.length > 0) {
        const rawCandidate = guideNodes[0].url || guideNodes[0].path || guideNodes[0].uri;
        setRookieGuideUrl(sanitizeSafeHref(rawCandidate));
      }
    } catch (err) {
      console.warn('Could not fetch Rookie Draft Guide URL:', err);
    } finally {
      setGuideLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRookieGuide();
  }, [fetchRookieGuide]);

  // Read cached Sleeper user only once per authenticated userId (ignores window-focus session refreshes)
  useEffect(() => {
    if (currentUserId && hydratedCacheUserIdRef.current !== currentUserId) {
      hydratedCacheUserIdRef.current = currentUserId;
      const cached = localStorage.getItem(getDnoStorageKey(currentUserId));
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed && (parsed.sleeper_id || parsed.sleeper_username)) {
            setSyncedSleeperUser(parsed);
            setSleeperInput(parsed.sleeper_username || parsed.displayName || '');
          }
        } catch (e) {
          console.warn('Failed reading cached DNO Sleeper user:', e);
        }
      }
    }
  }, [currentUserId]);

  // Sync tab from URL (allowlisted) and block non-admins from accessing ?tab=admin
  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (!tabFromUrl || !VALID_DASHBOARD_TABS.has(tabFromUrl)) {
      return;
    }
    if (tabFromUrl === 'admin') {
      if (status === 'authenticated' && !isWordPressAdmin) {
        setActiveTab('my-leagues');
        router.replace('?tab=my-leagues', { scroll: false });
        return;
      }
      if (isWordPressAdmin) {
        setHasOpenedAdmin(true);
      }
    }
    setActiveTab(tabFromUrl);
  }, [searchParams, status, isWordPressAdmin, router]);

  const handleTabClick = (tabId) => {
    if (!VALID_DASHBOARD_TABS.has(tabId)) return;
    if (tabId === 'admin' && !isWordPressAdmin) return;
    if (tabId === 'admin') {
      setHasOpenedAdmin(true);
    }
    setActiveTab(tabId);
    router.push(`?tab=${encodeURIComponent(tabId)}`, { scroll: false });
  };

  const hydrateSleeperUser = useCallback(
    async (identifier) => {
      try {
        const slpRes = await fetch(
          `https://api.sleeper.app/v1/user/${encodeURIComponent(identifier)}`
        );
        if (slpRes.ok) {
          const slpData = await slpRes.json();
          const userObj = {
            sleeper_id: slpData.user_id,
            sleeper_username: slpData.username || slpData.display_name,
            displayName: slpData.display_name,
            avatar: slpData.avatar,
          };
          setSyncedSleeperUser((prev) => {
            if (
              prev &&
              prev.sleeper_id === userObj.sleeper_id &&
              prev.sleeper_username === userObj.sleeper_username &&
              prev.avatar === userObj.avatar
            ) {
              return prev;
            }
            return userObj;
          });
          setSleeperInput(userObj.sleeper_username);
          if (currentUserId) {
            localStorage.setItem(getDnoStorageKey(currentUserId), JSON.stringify(userObj));
          }
          return userObj;
        }
      } catch (e) {
        console.warn('Could not hydrate Sleeper details:', e);
      }
      return null;
    },
    [currentUserId]
  );

  const fetchMyDnoLeagues = useCallback(
    async (targetUser) => {
      const sleeperIdentifier =
        targetUser?.sleeper_id || targetUser?.user_id || targetUser?.sleeper_username;
      if (!sleeperIdentifier) {
        setMyLeagues([]);
        return;
      }

      setLoadingLeagues(true);
      try {
        let slpUserId = targetUser?.sleeper_id || targetUser?.user_id;
        if (!slpUserId) {
          const uRes = await fetch(
            `https://api.sleeper.app/v1/user/${encodeURIComponent(sleeperIdentifier)}`
          );
          if (uRes.ok) {
            const uData = await uRes.json();
            slpUserId = uData.user_id;
          }
        }

        if (!slpUserId) {
          setMyLeagues([]);
          setLoadingLeagues(false);
          return;
        }

        const userIdParam = currentUserId ? `&user_id=${encodeURIComponent(currentUserId)}` : '';
        const pRes = await fetch(`/api/scl?type=dno_pool${userIdParam}&t=${Date.now()}`, {
          cache: 'no-store',
        });

        let validDnoLeagueIds = new Set();
        let wpJoinedIds = new Set();
        let poolMap = {};

        if (pRes.ok) {
          const pData = await pRes.json();
          const publicLeagues = pData.leagues || [];
          const joinedDetails = pData.joined_leagues_details || [];

          publicLeagues.forEach((l) => {
            validDnoLeagueIds.add(String(l.id));
            poolMap[String(l.id)] = l;
          });

          joinedDetails.forEach((l) => {
            validDnoLeagueIds.add(String(l.id));
            poolMap[String(l.id)] = {
              ...(poolMap[String(l.id)] || {}),
              ...l,
            };
          });

          if (pData.joined_leagues && Array.isArray(pData.joined_leagues)) {
            pData.joined_leagues.forEach((id) => wpJoinedIds.add(String(id)));
          }
        }

        const slpLeaguesRes = await fetch(
          `https://api.sleeper.app/v1/user/${encodeURIComponent(slpUserId)}/leagues/nfl/2026?t=${Date.now()}`,
          { cache: 'no-store' }
        );
        let slpLeagues = [];
        if (slpLeaguesRes.ok) {
          slpLeagues = await slpLeaguesRes.json();
        }

        const mergedLeaguesMap = new Map();

        slpLeagues.forEach((l) => {
          const inPool = poolMap[String(l.league_id)];
          const hasDnoName =
            l.name &&
            (l.name.toUpperCase().includes('DNO') ||
              l.name.toUpperCase().includes('DRAFT NIGHT OUT'));

          if (validDnoLeagueIds.has(String(l.league_id)) || hasDnoName) {
            mergedLeaguesMap.set(String(l.league_id), {
              id: l.league_id,
              sleeper_id: l.league_id,
              name: l.name,
              total_spots: l.total_rosters || inPool?.total_spots || 12,
              filled_spots: inPool?.filled_spots || l.total_rosters || 12,
              avatar: l.avatar,
              pending_join: false,
              invite_link:
                inPool?.invite_link ||
                inPool?.inviteLink ||
                inPool?.sleeper_invite_link ||
                inPool?.invite,
            });
          }
        });

        const cacheCheckPromises = [];
        wpJoinedIds.forEach((id) => {
          if (!mergedLeaguesMap.has(id) && poolMap[id]) {
            cacheCheckPromises.push(
              fetch(`https://api.sleeper.app/v1/league/${encodeURIComponent(id)}/users`)
                .then((res) => res.json())
                .then((users) => {
                  if (Array.isArray(users)) {
                    const isStillInLeague = users.some(
                      (u) => String(u.user_id) === String(slpUserId)
                    );
                    const poolLeague = poolMap[id];

                    if (isStillInLeague) {
                      mergedLeaguesMap.set(id, {
                        id: poolLeague.id,
                        sleeper_id: poolLeague.id,
                        name: poolLeague.name,
                        total_spots: poolLeague.total_spots || 12,
                        filled_spots: poolLeague.filled_spots || 1,
                        avatar: null,
                        pending_join: false,
                        invite_link:
                          poolLeague.invite_link ||
                          poolLeague.inviteLink ||
                          poolLeague.sleeper_invite_link ||
                          poolLeague.invite,
                      });
                    } else {
                      mergedLeaguesMap.set(id, {
                        id: poolLeague.id,
                        sleeper_id: poolLeague.id,
                        name: poolLeague.name,
                        total_spots: poolLeague.total_spots || 12,
                        filled_spots: poolLeague.filled_spots || 0,
                        avatar: null,
                        pending_join: true,
                        invite_link:
                          poolLeague.invite_link ||
                          poolLeague.inviteLink ||
                          poolLeague.sleeper_invite_link ||
                          poolLeague.invite,
                      });
                    }
                  }
                })
                .catch(() => console.warn('Cache check failed for', id))
            );
          }
        });

        if (cacheCheckPromises.length > 0) {
          await Promise.all(cacheCheckPromises);
        }

        setMyLeagues(Array.from(mergedLeaguesMap.values()));
      } catch (err) {
        console.warn('Failed fetching My Leagues from Sleeper:', err);
        setMyLeagues([]);
      } finally {
        setLoadingLeagues(false);
      }
    },
    [currentUserId]
  );

  const loadAccountData = useCallback(
    async ({ showFullPageSpinner = false } = {}) => {
      if (!currentUserId) return;

      if (showFullPageSpinner) {
        setIsLoading(true);
      }

      try {
        let dnoSleeperId = null;

        try {
          const uRes = await fetch(
            `/api/scl?action=dno_get_user_data&user_id=${encodeURIComponent(currentUserId)}&t=${Date.now()}`,
            { cache: 'no-store' }
          );
          if (uRes.ok) {
            const uDataRaw = await uRes.json();
            const uData = uDataRaw.data || uDataRaw;
            dnoSleeperId =
              uData.dno_sleeper_id || uData.dno_sleeper_user_id || uData.sleeper_id || null;

            setIsLegacyDrafter(uData.is_legacy || false);

            if (dnoSleeperId) {
              await hydrateSleeperUser(dnoSleeperId);
            }
          }
        } catch (e) {
          console.warn('DNO User data fetch warning', e);
        }

        try {
          const poolRes = await fetch(
            `/api/scl?type=dno_pool&user_id=${encodeURIComponent(currentUserId)}&t=${Date.now()}`,
            { cache: 'no-store' }
          );
          if (poolRes.ok) {
            const poolData = await poolRes.json();
            const allotted =
              poolData.allotted_entries !== undefined ? poolData.allotted_entries : 0;
            const joined = poolData.user_joined_count || 0;
            setTicketCount(Math.max(0, allotted - joined));
            setUserJoinedCount(joined);
          }
        } catch (e) {
          console.warn('DNO Ticket fetch warning', e);
        }

        try {
          const lbRes = await fetch(`/api/scl?action=dno_get_leaderboard_data&t=${Date.now()}`);
          const lbJson = await lbRes.json();
          if (lbJson.success && lbJson.data) {
            setLiveLeaderboard(lbJson.data);
          }
        } catch (e) {
          console.warn('Failed to load global leaderboard data:', e);
        }
      } catch (err) {
        console.error('Failed loading account data', err);
      } finally {
        setIsLoading(false);
        setHasBootstrapped(true);
      }
    },
    [currentUserId, hydrateSleeperUser]
  );

  // Only run initial boot load ONCE per authenticated userId; never unmount on window focus
  useEffect(() => {
    if (status === 'authenticated' && currentUserId) {
      if (loadedUserIdRef.current !== currentUserId) {
        loadedUserIdRef.current = currentUserId;
        loadAccountData({ showFullPageSpinner: !hasBootstrapped });
      }
    } else if (status === 'unauthenticated') {
      window.location.href = getDnoLobbyPath();
    }
  }, [status, currentUserId, hasBootstrapped, loadAccountData]);

  useEffect(() => {
    if (syncedSleeperUser) {
      fetchMyDnoLeagues(syncedSleeperUser);
    } else {
      setMyLeagues([]);
    }
  }, [syncedSleeperUser, fetchMyDnoLeagues]);

  useEffect(() => {
    if (!sleeperInput || sleeperInput.trim().length < 3 || (syncedSleeperUser && !isEditingSync)) {
      setLivePreviewUser(null);
      setSyncError('');
      return;
    }

    setIsSearching(true);
    setSyncError('');

    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api.sleeper.app/v1/user/${encodeURIComponent(sleeperInput.trim())}`
        );
        if (!res.ok) throw new Error('Sleeper account not found');
        const data = await res.json();

        if (!data || !data.user_id) throw new Error('Sleeper account not found');

        setLivePreviewUser({
          user_id: data.user_id,
          username: data.username || data.display_name,
          displayName: data.display_name,
          avatar: data.avatar,
        });
      } catch {
        setLivePreviewUser(null);
        setSyncError('Username not found on Sleeper');
      } finally {
        setIsSearching(false);
      }
    }, 600);

    return () => clearTimeout(delayDebounceFn);
  }, [sleeperInput, syncedSleeperUser, isEditingSync]);

  const handleConfirmSync = async (userToSync) => {
    if (!userToSync || !currentUserId) return;
    setIsSaving(true);
    setSyncError('');

    const sleeperIdToSave = userToSync.user_id || userToSync.sleeper_id;
    const sleeperUsernameToSave = userToSync.username || userToSync.sleeper_username;

    try {
      const saveRes = await fetch('/api/scl?action=dno_update_sleeper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_update_sleeper',
          dno_sleeper_id: sleeperIdToSave,
          dno_sleeper_username: sleeperUsernameToSave,
        }),
      });

      const saveJson = await saveRes.json();
      if (!saveRes.ok || !saveJson.success) {
        throw new Error(saveJson?.data?.message || 'Failed saving DNO Sleeper connection');
      }

      const finalUser = {
        sleeper_id: sleeperIdToSave,
        sleeper_username: sleeperUsernameToSave,
        displayName: userToSync.displayName || userToSync.display_name,
        avatar: userToSync.avatar,
      };

      setSyncedSleeperUser(finalUser);
      localStorage.setItem(getDnoStorageKey(currentUserId), JSON.stringify(finalUser));
      setLivePreviewUser(null);
      setIsEditingSync(false);

      fetchMyDnoLeagues(finalUser);
    } catch (err) {
      console.warn('Server save error:', err);
      setSyncError('Unable to save to database. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const executeStripeCheckout = async () => {
    setIsProcessing(true);
    try {
      const userTier = session?.user?.tier;
      const userRoles = Array.isArray(session?.user?.roles) ? session.user.roles : [];
      const isExistingMember =
        userTier === 'pro' ||
        userTier === 'pro-plus' ||
        userRoles.some((r) => r === 'pro' || r === 'pro_plus' || r === 'pro-plus');

      const isFirstTicket = ticketCount <= 0 && userJoinedCount === 0;
      const purchaseType =
        isFirstTicket && !isExistingMember ? 'dno_bundle' : 'dno_extra_ticket';

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: purchaseType,
          quantity: purchaseQuantity,
          donationAmount: donationAmount,
          isAnonymous: isAnonymous,
          returnUrl: getDnoDashboardUrl(activeTab),
        }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL returned');
      }
    } catch (err) {
      console.error('Stripe Checkout Error:', err);
      alert('Unable to initiate checkout. Please try again.');
      setIsProcessing(false);
    }
  };

  const handleBillingPortal = async () => {
    setIsPortalLoading(true);
    try {
      const res = await fetch('/api/stripe/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: session.user.id,
          email: session.user.email,
          returnUrl: getDnoDashboardUrl('account'),
        }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert('Billing portal is currently unavailable or you have no previous purchases.');
      }
    } catch (err) {
      console.error('Portal Error:', err);
      alert('Something went wrong accessing the billing portal.');
    } finally {
      setIsPortalLoading(false);
    }
  };

  const handleViewStats = async (team) => {
    setSelectedTeam(team);
    setModalLoading(true);
    setModalData(null);
    try {
      const res = await fetch(
        `/api/scl?action=dno_get_user_details&user_id=${encodeURIComponent(team.ownerId)}&league_id=${encodeURIComponent(team.leagueId)}&t=${Date.now()}`
      );
      const json = await res.json();
      if (json.success) setModalData(json.data);
    } catch (err) {
      console.error('Manager lookup failed', err);
    } finally {
      setModalLoading(false);
    }
  };

  const handleShareRoster = (leagueId) => {
    setActiveTab('share');
    router.push(`?tab=share&leagueId=${encodeURIComponent(leagueId)}`, { scroll: false });
  };

  const handleManualRefresh = async () => {
    setLoadingLeagues(true);
    if (currentUserId) {
      await loadAccountData({ showFullPageSpinner: false });
    }
    if (syncedSleeperUser) {
      await hydrateSleeperUser(syncedSleeperUser.sleeper_id);
      await fetchMyDnoLeagues(syncedSleeperUser);
    } else {
      setLoadingLeagues(false);
    }
  };

  // Show the full-page loader ONLY during the very first bootstrap, never on tab focus
  if (!hasBootstrapped && (status === 'loading' || isLoading)) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-[#1b75bb] animate-spin" />
      </div>
    );
  }

  return (
    <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 md:px-8 pt-28 pb-24 z-10 relative">
      <Link
        href={getDnoLobbyPath()}
        className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-white transition-colors mb-4 group"
      >
        <ArrowLeft
          size={16}
          className="text-[#1b75bb] group-hover:-translate-x-1 transition-transform"
        />
        <span>Back to Draft Lobby</span>
      </Link>

      {showPurchaseModal && (
        <PurchaseModal
          setShowPurchaseModal={setShowPurchaseModal}
          isProcessing={isProcessing}
          ticketCount={ticketCount}
          userJoinedCount={userJoinedCount}
          purchaseQuantity={purchaseQuantity}
          setPurchaseQuantity={setPurchaseQuantity}
          donationAmount={donationAmount}
          setDonationAmount={setDonationAmount}
          isAnonymous={isAnonymous}
          setIsAnonymous={setIsAnonymous}
          executeStripeCheckout={executeStripeCheckout}
        />
      )}

      {selectedTeam && (
        <StatsModal
          selectedTeam={selectedTeam}
          setSelectedTeam={setSelectedTeam}
          modalLoading={modalLoading}
          modalData={modalData}
          liveLeaderboard={liveLeaderboard}
        />
      )}

      <DashboardHero
        session={session}
        ticketCount={ticketCount}
        setShowPurchaseModal={setShowPurchaseModal}
        syncedSleeperUser={syncedSleeperUser}
        isEditingSync={isEditingSync}
        setIsEditingSync={setIsEditingSync}
        setLivePreviewUser={setLivePreviewUser}
        sleeperInput={sleeperInput}
        setSleeperInput={setSleeperInput}
        isSearching={isSearching}
        syncError={syncError}
        livePreviewUser={livePreviewUser}
        handleConfirmSync={handleConfirmSync}
        isSaving={isSaving}
      />

      {/* Navigation Tabs */}
      <div className="flex items-center gap-4 mb-8 border-b border-gray-800 pb-px overflow-x-auto scrollbar-hide">
        <button
          onClick={() => handleTabClick('my-leagues')}
          className={`pb-4 px-2 font-black uppercase tracking-widest text-xs transition-colors whitespace-nowrap relative ${
            activeTab === 'my-leagues' ? 'text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Trophy size={16} /> My Leagues
          </div>
          {activeTab === 'my-leagues' && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-teal-400 to-[#1b75bb] rounded-t-full"></div>
          )}
        </button>

        <button
          onClick={() => handleTabClick('share')}
          className={`pb-4 px-2 font-black uppercase tracking-widest text-xs transition-colors whitespace-nowrap relative ${
            activeTab === 'share' ? 'text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Share2 size={16} /> Share Roster
          </div>
          {activeTab === 'share' && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-teal-400 to-[#1b75bb] rounded-t-full"></div>
          )}
        </button>

        <button
          onClick={() => handleTabClick('perks')}
          className={`pb-4 px-2 font-black uppercase tracking-widest text-xs transition-colors whitespace-nowrap relative ${
            activeTab === 'perks' ? 'text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Gift size={16} /> Perks
          </div>
          {activeTab === 'perks' && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-teal-400 to-[#1b75bb] rounded-t-full"></div>
          )}
        </button>

        <button
          onClick={() => handleTabClick('account')}
          className={`pb-4 px-2 font-black uppercase tracking-widest text-xs transition-colors whitespace-nowrap relative ${
            activeTab === 'account' ? 'text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <UserCog size={16} /> Account
          </div>
          {activeTab === 'account' && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-teal-400 to-[#1b75bb] rounded-t-full"></div>
          )}
        </button>

        {/* WordPress Administrator Exclusive Tab */}
        {isWordPressAdmin && (
          <button
            onClick={() => handleTabClick('admin')}
            className={`pb-4 px-2 font-black uppercase tracking-widest text-xs transition-colors whitespace-nowrap relative ${
              activeTab === 'admin' ? 'text-[#f5a623]' : 'text-amber-500/70 hover:text-[#f5a623]'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert size={16} /> Admin
            </div>
            {activeTab === 'admin' && (
              <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#f5a623] to-[#c30b16] rounded-t-full"></div>
            )}
          </button>
        )}
      </div>

      {/* Dynamic Tab Content */}
      <div className="bg-[#151515] border border-gray-800 rounded-3xl min-h-[400px]">
        {activeTab === 'my-leagues' && (
          <MyLeaguesTab
            syncedSleeperUser={syncedSleeperUser}
            handleManualRefresh={handleManualRefresh}
            loadingLeagues={loadingLeagues}
            isLoading={isLoading}
            myLeagues={myLeagues}
            liveLeaderboard={liveLeaderboard}
            handleShareRoster={handleShareRoster}
            handleViewStats={handleViewStats}
          />
        )}
        {activeTab === 'share' && <GraphicTab syncedSleeperUser={syncedSleeperUser} />}
        {activeTab === 'perks' && (
          <PerksTab
            hasPurchasedTicket={hasPurchasedTicket}
            guideLoading={guideLoading}
            rookieGuideUrl={rookieGuideUrl}
          />
        )}
        {activeTab === 'account' && (
          <AccountTab
            session={session}
            ticketCount={ticketCount}
            userJoinedCount={userJoinedCount}
            handleBillingPortal={handleBillingPortal}
            isPortalLoading={isPortalLoading}
          />
        )}

        {/* Keep AdminTab mounted once opened so switching browser or dashboard tabs never loses unsaved work */}
        {isWordPressAdmin && (hasOpenedAdmin || activeTab === 'admin') && (
          <div className={activeTab === 'admin' ? 'block' : 'hidden'}>
            <AdminTab />
          </div>
        )}
      </div>
    </main>
  );
}

export default function DNODashboard() {
  return (
    <div className="min-h-screen bg-[#09090b] flex flex-col font-sans selection:bg-[#1b75bb] selection:text-white relative">
      <DNOHeader onOpenAuthModal={() => {}} />
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
            <Loader2 className="w-12 h-12 text-[#1b75bb] animate-spin" />
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </div>
  );
}