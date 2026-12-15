"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  MonitorSmartphone,
  MapPin,
  SlidersHorizontal,
  Ticket,
  Loader2,
  Coins,
  ExternalLink,
  Calendar,
  Clock,
  ChevronDown,
  AlertCircle,
  Hourglass,
  Eye,
  Trophy,
  Plus,
  Minus,
  X,
  Users,
} from 'lucide-react';

const DEFAULT_LIVE_EVENTS = [
  {
    id: 'canton-oh-2026',
    city: 'Canton, OH',
    subtitle: 'Fantasy Football Expo',
    description:
      'This live drafting event has successfully concluded! Thank you to everyone who joined us in Canton. The divisions drafted here are now competing for the Overall Season Championship.',
    date_label: 'July 25, 2026',
    time_label: '12pm - 4pm ET',
    venue_name: "Jerzee's Sports Grille",
    venue_address: '5260 Dressler Rd NW, Canton, OH 44718',
    status: 'concluded',
    ticket_source: 'external',
    external_url: '',
    external_button_label: 'Get Tickets',
    drafter_price: 35,
    drafter_capacity: 60,
    drafter_sold: 60,
    spectator_enabled: true,
    spectator_price: 20,
    spectator_capacity: 40,
    spectator_sold: 0,
  },
];

/**
 * Validates external URLs before placing them in href attributes
 * to prevent javascript: URI injection (Rafter R-15BB5).
 */
function sanitizeExternalHref(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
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

const CustomDropdown = ({ value, options, onChange, minWidth = "sm:w-40" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div className={`relative shrink-0 w-full ${minWidth} z-20`}>
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full bg-[#1a1a1a] px-4 py-2.5 rounded-lg border border-gray-700 text-xs font-bold text-gray-300 cursor-pointer hover:border-[#1b75bb] transition-colors"
      >
        <span>{selectedOption ? selectedOption.label : ''}</span>
        <ChevronDown
          size={14}
          className={`text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </div>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setIsOpen(false)}></div>
          <div className="absolute top-full left-0 mt-2 w-full bg-[#151515] border border-gray-700 rounded-lg shadow-xl z-40 overflow-hidden">
            {options.map((opt) => (
              <div
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`px-4 py-3 text-xs font-bold cursor-pointer transition-colors ${
                  value === opt.value
                    ? 'bg-[#1b75bb]/20 text-[#1b75bb]'
                    : 'text-gray-300 hover:bg-gray-800'
                }`}
              >
                {opt.label}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default function DraftsTab({
  draftView,
  setDraftView,
  isProPlus,
  ticketsAvailable,
  handlePurchaseExtraEntry,
  errorMessage,
  loadingLeagues,
  leagues,
  sortedLeagues,
  recentlyJoinedLeagues,
  setConfirmingLeague,
}) {
  const { data: session } = useSession();
  const [statusFilter, setStatusFilter] = useState('all');
  const [styleFilter, setStyleFilter] = useState('all');
  const [mySleeperLeagueIds, setMySleeperLeagueIds] = useState(new Set());
  const [liveDraftStatuses, setLiveDraftStatuses] = useState({});

  // Dynamic Live Events & Ticket Checkout Modal State
  const [liveEvents, setLiveEvents] = useState(DEFAULT_LIVE_EVENTS);
  const [selectedLiveEvent, setSelectedLiveEvent] = useState(null);
  const [liveTicketType, setLiveTicketType] = useState('drafter'); // 'drafter' | 'spectator'
  const [liveTicketQty, setLiveTicketQty] = useState(1);
  const [liveAttendeeName, setLiveAttendeeName] = useState('');
  const [processingLiveCheckout, setProcessingLiveCheckout] = useState(false);

  // Fetch dynamic Live Event locations & availability from WordPress
  useEffect(() => {
    fetch(`/api/scl?action=dno_get_site_content&t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && Array.isArray(json?.data?.live_events)) {
          setLiveEvents(json.data.live_events);
        }
      })
      .catch((err) => console.warn('Could not load live events CMS:', err));
  }, []);

  // Pre-fill attendee name if user is signed in
  useEffect(() => {
    if (session?.user?.name && !liveAttendeeName) {
      setLiveAttendeeName(session.user.name);
    }
  }, [session, liveAttendeeName]);

  // Dynamically fetch live draft statuses from Sleeper API for full online leagues
  useEffect(() => {
    const fetchLiveStatuses = async () => {
      const fullLeagues = leagues.filter((l) => {
        return Math.max(0, l.total_spots - l.filled_spots) === 0;
      });

      if (fullLeagues.length === 0) return;

      const newStatuses = {};

      await Promise.all(
        fullLeagues.map(async (league) => {
          try {
            let draftId = league.draft_id;
            let leagueStatus = league.status || '';

            if (!draftId) {
              const targetId = league.sleeper_id || league.id;
              const lgRes = await fetch(
                `https://api.sleeper.app/v1/league/${encodeURIComponent(targetId)}`
              );
              if (lgRes.ok) {
                const lgData = await lgRes.json();
                if (lgData) {
                  draftId = lgData.draft_id;
                  leagueStatus = lgData.status || '';
                }
              }
            }

            let draftStatus = '';
            if (draftId) {
              const drRes = await fetch(
                `https://api.sleeper.app/v1/draft/${encodeURIComponent(draftId)}`
              );
              if (drRes.ok) {
                const drData = await drRes.json();
                if (drData && drData.status) {
                  draftStatus = drData.status;
                }
              }
            }

            newStatuses[league.id] = {
              status: (draftStatus || leagueStatus).toLowerCase(),
              draft_id: draftId,
            };
          } catch {
            console.warn(`Could not fetch Sleeper status for ${league.id}`);
          }
        })
      );

      if (Object.keys(newStatuses).length > 0) {
        setLiveDraftStatuses(newStatuses);
      }
    };

    fetchLiveStatuses();
  }, [leagues]);

  // Fetch connected Sleeper user's leagues automatically on load
  useEffect(() => {
    const fetchUserSleeperLeagues = async () => {
      let sleeperIdentifier = null;

      if (session?.user?.id) {
        const cached = localStorage.getItem(`dno_dedicated_sleeper_${session.user.id}`);
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            sleeperIdentifier = parsed.sleeper_id || parsed.sleeper_username;
          } catch (e) {
            console.warn(e);
          }
        }
      }

      if (!sleeperIdentifier && session?.user?.sleeperId) {
        sleeperIdentifier = session.user.sleeperId;
      }

      if (!sleeperIdentifier) return;

      try {
        let userId = sleeperIdentifier;
        if (isNaN(userId)) {
          const uRes = await fetch(
            `https://api.sleeper.app/v1/user/${encodeURIComponent(sleeperIdentifier)}`
          );
          if (uRes.ok) {
            const uData = await uRes.json();
            userId = uData.user_id;
          }
        }

        if (!userId) return;

        const res = await fetch(
          `https://api.sleeper.app/v1/user/${encodeURIComponent(userId)}/leagues/nfl/2026`
        );
        if (res.ok) {
          const userLeagues = await res.json();
          const leagueIdSet = new Set(userLeagues.map((l) => String(l.league_id)));
          setMySleeperLeagueIds(leagueIdSet);
        }
      } catch (err) {
        console.warn("Could not fetch user's Sleeper leagues for DraftsTab:", err);
      }
    };

    fetchUserSleeperLeagues();
  }, [session]);

  const filteredLeagues = sortedLeagues.filter((league) => {
    const openSpots = Math.max(0, league.total_spots - league.filled_spots);
    const isFull = openSpots === 0;

    if (statusFilter === 'open' && isFull) return false;
    if (statusFilter === 'filled' && !isFull) return false;
    if (styleFilter !== 'all' && league.draft_style !== styleFilter) return false;

    return true;
  });

  const openLiveTicketModal = (ev) => {
    const drafterRemaining =
      Number(ev.drafter_capacity || 0) > 0
        ? Math.max(0, Number(ev.drafter_capacity) - Number(ev.drafter_sold || 0))
        : 999;

    setSelectedLiveEvent(ev);
    setLiveTicketType(drafterRemaining > 0 ? 'drafter' : 'spectator');
    setLiveTicketQty(1);
  };

  const executeLiveEventCheckout = async () => {
    if (!selectedLiveEvent) return;
    setProcessingLiveCheckout(true);
    try {
      const isDnoDomain =
        typeof window !== 'undefined' &&
        window.location.hostname.toLowerCase().includes('draftnightout.com');
      const returnPath = isDnoDomain ? '/?tab=drafts' : '/dno?tab=drafts';

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'dno_live_event_ticket',
          eventId: selectedLiveEvent.id,
          ticketType: liveTicketType,
          quantity: liveTicketQty,
          attendeeName: liveAttendeeName.trim(),
          returnUrl: `${window.location.origin}${returnPath}`,
        }),
      });

      const data = await res.json();
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data?.error || 'Unable to start live event checkout.');
      }
    } catch (err) {
      alert(err.message || 'Unable to start checkout. Please try again.');
      setProcessingLiveCheckout(false);
    }
  };

  const isCleanHost =
    typeof window !== 'undefined' &&
    window.location.hostname.toLowerCase().includes('draftnightout.com');

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 mb-16">
      {/* Live Event Ticket Checkout Modal */}
      {selectedLiveEvent && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-[#151515] border border-gray-800 rounded-3xl p-6 md:p-8 w-full max-w-md text-white shadow-2xl relative my-auto">
            <button
              type="button"
              onClick={() => setSelectedLiveEvent(null)}
              disabled={processingLiveCheckout}
              className="absolute top-4 right-4 text-gray-500 hover:text-white p-2"
            >
              <X size={20} />
            </button>

            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#1b75bb]/20 border border-[#1b75bb]/30 flex items-center justify-center text-[#1b75bb] mb-4">
              <MapPin size={24} />
            </div>

            <h3 className="text-2xl font-black uppercase italic tracking-tighter text-center mb-1">
              {selectedLiveEvent.city}
            </h3>
            <p className="text-xs text-gray-400 text-center mb-6">
              {selectedLiveEvent.date_label} • {selectedLiveEvent.venue_name}
            </p>

            {/* Ticket Tier Selector (Drafter vs Spectator) */}
            <div className="space-y-2.5 mb-5">
              {(() => {
                const dCap = Number(selectedLiveEvent.drafter_capacity || 0);
                const dSold = Number(selectedLiveEvent.drafter_sold || 0);
                const dRem = dCap > 0 ? Math.max(0, dCap - dSold) : 999;
                const dSoldOut = dCap > 0 && dRem === 0;

                return (
                  <button
                    type="button"
                    disabled={dSoldOut || processingLiveCheckout}
                    onClick={() => {
                      setLiveTicketType('drafter');
                      setLiveTicketQty(1);
                    }}
                    className={`w-full p-4 rounded-2xl border flex items-center justify-between text-left transition-all ${
                      liveTicketType === 'drafter' && !dSoldOut
                        ? 'bg-[#1b75bb]/15 border-[#1b75bb] shadow-md'
                        : 'bg-[#111] border-gray-800 hover:border-gray-600'
                    } ${dSoldOut ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <div>
                      <span className="block text-sm font-black uppercase tracking-wide text-white">
                        Live Drafter Ticket
                      </span>
                      <span className="block text-[11px] text-gray-400">
                        {dSoldOut
                          ? 'Sold Out'
                          : dCap > 0
                            ? `${dRem} spot${dRem !== 1 ? 's' : ''} remaining`
                            : 'Includes live draft seat & giveaways'}
                      </span>
                    </div>
                    <span className="text-lg font-black text-[#f5a623]">
                      ${Number(selectedLiveEvent.drafter_price || 35).toFixed(2)}
                    </span>
                  </button>
                );
              })()}

              {selectedLiveEvent.spectator_enabled &&
                (() => {
                  const sCap = Number(selectedLiveEvent.spectator_capacity || 0);
                  const sSold = Number(selectedLiveEvent.spectator_sold || 0);
                  const sRem = sCap > 0 ? Math.max(0, sCap - sSold) : 999;
                  const sSoldOut = sCap > 0 && sRem === 0;

                  return (
                    <button
                      type="button"
                      disabled={sSoldOut || processingLiveCheckout}
                      onClick={() => {
                        setLiveTicketType('spectator');
                        setLiveTicketQty(1);
                      }}
                      className={`w-full p-4 rounded-2xl border flex items-center justify-between text-left transition-all ${
                        liveTicketType === 'spectator' && !sSoldOut
                          ? 'bg-purple-900/20 border-purple-500 shadow-md'
                          : 'bg-[#111] border-gray-800 hover:border-gray-600'
                      } ${sSoldOut ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                      <div>
                        <span className="block text-sm font-black uppercase tracking-wide text-white">
                          Spectator Party Pass
                        </span>
                        <span className="block text-[11px] text-gray-400">
                          {sSoldOut
                            ? 'Sold Out'
                            : 'Join the hangout, raffles & giveaways (no draft team)'}
                        </span>
                      </div>
                      <span className="text-lg font-black text-purple-300">
                        ${Number(selectedLiveEvent.spectator_price || 20).toFixed(2)}
                      </span>
                    </button>
                  );
                })()}
            </div>

            {/* Attendee Name & Quantity */}
            <div className="bg-[#111] border border-gray-800 rounded-2xl p-4 space-y-4 mb-5">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                  Attendee Name (For Door Check-In)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={liveAttendeeName}
                  onChange={(e) => setLiveAttendeeName(e.target.value)}
                  disabled={processingLiveCheckout}
                  placeholder="Enter your full name..."
                  className="w-full bg-[#181818] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-[#1b75bb]"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-gray-800">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Quantity:
                </span>
                <div className="flex items-center gap-3 bg-[#181818] border border-gray-700 rounded-xl px-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => setLiveTicketQty(Math.max(1, liveTicketQty - 1))}
                    disabled={processingLiveCheckout}
                    className="text-gray-400 hover:text-white p-1"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="font-black text-white text-base min-w-[20px] text-center">
                    {liveTicketQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLiveTicketQty(Math.min(10, liveTicketQty + 1))}
                    disabled={processingLiveCheckout}
                    className="text-gray-400 hover:text-white p-1"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>

            {(() => {
              const unitPrice =
                liveTicketType === 'spectator'
                  ? Number(selectedLiveEvent.spectator_price || 20)
                  : Number(selectedLiveEvent.drafter_price || 35);
              const totalDue = unitPrice * liveTicketQty;
              return (
                <button
                  type="button"
                  onClick={executeLiveEventCheckout}
                  disabled={processingLiveCheckout}
                  className="w-full relative group p-[2px] rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] shadow-lg transition-transform hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <div className="bg-[#151515] group-hover:bg-transparent transition-colors rounded-[10px] px-4 py-3.5 flex items-center justify-center w-full text-white font-black uppercase tracking-widest text-xs">
                    {processingLiveCheckout ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      `Continue to Checkout ($${totalDue.toFixed(2)})`
                    )}
                  </div>
                </button>
              );
            })()}
          </div>
        </div>
      )}

      {/* Online vs Live Toggle */}
      <div className="flex justify-center mb-8">
        <div className="bg-[#111] p-1.5 rounded-2xl border border-gray-800 flex shadow-inner w-full sm:w-auto">
          <button
            onClick={() => setDraftView('online')}
            className={`flex-1 sm:flex-none justify-center px-4 sm:px-6 py-2.5 rounded-xl text-[11px] sm:text-sm font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              draftView === 'online'
                ? 'bg-[#1b75bb] text-white shadow-md'
                : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <MonitorSmartphone size={16} /> Online Divisions
          </button>
          <button
            onClick={() => setDraftView('live')}
            className={`flex-1 sm:flex-none justify-center px-4 sm:px-6 py-2.5 rounded-xl text-[11px] sm:text-sm font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              draftView === 'live'
                ? 'bg-[#1b75bb] text-white shadow-md'
                : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <MapPin size={16} /> Live Events
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* ONLINE DIVISIONS VIEW                                        */}
      {/* ============================================================ */}
      {draftView === 'online' && (
        <div className="animate-in fade-in duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6 bg-[#111] p-3 rounded-xl border border-gray-800 shadow-inner">
            <div className="flex items-center gap-2 shrink-0 ml-1">
              <SlidersHorizontal size={16} className="text-[#f5a623]" />
              <span className="text-xs font-black uppercase tracking-widest mr-2 text-white">
                Filters
              </span>
            </div>

            <CustomDropdown
              value={statusFilter}
              onChange={setStatusFilter}
              minWidth="sm:w-40"
              options={[
                { label: 'Status: All', value: 'all' },
                { label: 'Status: Open', value: 'open' },
                { label: 'Status: Filled', value: 'filled' },
              ]}
            />

            <CustomDropdown
              value={styleFilter}
              onChange={setStyleFilter}
              minWidth="sm:w-44"
              options={[
                { label: 'Style: All', value: 'all' },
                { label: 'Style: Live / Fast', value: 'fast' },
                { label: 'Style: Slow Draft', value: 'slow' },
              ]}
            />

            <Link
              href={isCleanHost ? '/dashboard?tab=my-leagues' : '/dno/dashboard?tab=my-leagues'}
              className="px-5 py-2.5 rounded-lg border text-xs font-bold shrink-0 transition-colors w-full sm:w-auto bg-[#1a1a1a] border-gray-700 text-gray-300 hover:border-[#1b75bb] hover:text-white flex items-center justify-center gap-2"
            >
              <Trophy size={14} className="text-[#1b75bb]" /> My Leagues
            </Link>
          </div>

          {isProPlus ? (
            <div className="mb-8 p-[2px] rounded-2xl bg-[conic-gradient(from_225deg_at_50%_50%,#1b75bb_0%,#c30b16_25%,#c30b16_50%,#f5a623_75%,#1b75bb_100%)] shadow-[0_0_20px_rgba(27,117,187,0.15)] relative z-10">
              <div className="flex flex-col sm:flex-row items-center justify-between bg-[#151515] p-5 px-6 rounded-[14px] gap-4 w-full h-full">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-[#1b75bb]/20 flex items-center justify-center shrink-0 border border-[#1b75bb]/30">
                    <Ticket size={20} className="text-[#1b75bb]" />
                  </div>
                  <h3 className="text-white text-lg md:text-xl font-black uppercase tracking-wide italic text-center sm:text-left">
                    You have <span className="text-[#f5a623]">{ticketsAvailable}</span> online draft
                    ticket{ticketsAvailable !== 1 ? 's' : ''} available
                  </h3>
                </div>
                <button
                  onClick={handlePurchaseExtraEntry}
                  className="shrink-0 w-full sm:w-auto bg-teal-600 hover:bg-teal-500 transition-colors text-white text-xs font-black uppercase tracking-widest px-6 py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-lg hover:-translate-y-0.5"
                >
                  <Ticket size={16} /> Buy More Online Tickets
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-gradient-to-r from-[#1b75bb]/20 via-[#151515] to-[#f5a623]/20 border border-[#1b75bb]/40 rounded-3xl p-6 md:p-8 mb-8 text-center md:text-left flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl relative overflow-hidden">
              <div className="relative z-10">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f5a623]/10 border border-[#f5a623]/30 text-[#f5a623] text-[10px] font-black uppercase tracking-widest mb-3">
                  ✨ Included Free With Every Entry ($18 Value)
                </div>
                <h3 className="text-2xl md:text-3xl font-black text-white uppercase italic tracking-tighter mb-2">
                  Ready to Join a Division?
                </h3>
                <p className="text-gray-300 text-xs md:text-sm max-w-xl leading-relaxed">
                  Register or log in to secure your DNO draft spot. Every ticket comes with{' '}
                  <strong className="text-white">1 Free Month of FSAN Pro+ ($7.99 value)</strong> and
                  the <strong className="text-white">Rookie Draft Guide ($9.99 value)</strong>!
                </p>
              </div>
              <button
                onClick={handlePurchaseExtraEntry}
                className="relative z-10 shrink-0 w-full md:w-auto px-8 py-4 bg-gradient-to-r from-teal-400 to-[#1b75bb] hover:from-teal-300 hover:to-blue-600 text-white font-black uppercase tracking-widest text-xs rounded-xl shadow-[0_0_20px_rgba(27,117,187,0.4)] transition-transform hover:-translate-y-0.5"
              >
                Get Started & Claim Perks
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="mb-6 bg-red-900/20 border border-red-500/30 rounded-xl p-4 flex items-center gap-3 text-red-400 text-xs font-bold uppercase tracking-wider shadow-md relative z-10">
              <AlertCircle size={16} /> {errorMessage}
            </div>
          )}

          <div className="relative w-full min-h-[300px] z-0">
            {loadingLeagues ? (
              <div className="w-full flex flex-col items-center justify-center py-20 text-gray-500 gap-3">
                <Loader2 size={32} className="animate-spin text-[#1b75bb]" />
                <span className="text-xs font-bold uppercase tracking-widest">
                  Querying Sleeper API Matrix...
                </span>
              </div>
            ) : leagues.length === 0 ? (
              <div className="w-full bg-[#151515] rounded-2xl p-12 text-center border border-gray-800 text-gray-500 text-sm font-bold uppercase tracking-widest">
                No active divisions found in database. Check back soon!
              </div>
            ) : filteredLeagues.length === 0 ? (
              <div className="w-full bg-[#151515] rounded-2xl p-12 text-center border border-gray-800 text-gray-500 text-sm font-bold uppercase tracking-widest">
                No leagues match your current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 relative z-0">
                {filteredLeagues.map((league) => {
                  const openSpots = Math.max(0, league.total_spots - league.filled_spots);
                  const isFull = openSpots === 0;
                  const hasNoEntriesLeft = ticketsAvailable === 0;

                  const safeJoined = recentlyJoinedLeagues ? recentlyJoinedLeagues.map(String) : [];
                  const isJoined =
                    mySleeperLeagueIds.has(String(league.id)) ||
                    mySleeperLeagueIds.has(String(league.sleeper_id)) ||
                    safeJoined.includes(String(league.id)) ||
                    safeJoined.includes(String(league.sleeper_id));

                  const isSlow = league.draft_style === 'slow';

                  const formattedDate = league.draft_date
                    ? new Date(`${league.draft_date}T12:00:00`).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })
                    : 'TBD';

                  let formattedTime = '';
                  if (league.draft_hour && league.draft_hour !== '') {
                    formattedTime = `${league.draft_hour}:${league.draft_minute || '00'} ${
                      league.draft_ampm || 'PM'
                    } ET`;
                  } else if (league.draft_time) {
                    formattedTime = league.draft_time;
                  }

                  const styleLabel = isSlow ? 'Slow Draft' : 'Live / Fast';
                  const styleIcon = isSlow ? '🐢' : '⚡️';

                  const apiData = liveDraftStatuses[league.id] || {};
                  const activeDraftId = apiData.draft_id || league.draft_id;
                  const apiStatus = apiData.status;

                  const statusStr = String(
                    apiStatus || league.status || league.sleeper_status || league.draft_status || ''
                  ).toLowerCase();

                  const isCompleted = [
                    'in_season',
                    'post_season',
                    'complete',
                    'completed',
                    'drafted',
                    'post_draft',
                  ].includes(statusStr);
                  const isDrafting =
                    !isCompleted && (statusStr === 'drafting' || statusStr === 'paused');

                  let timeDisplay;
                  if (isCompleted) {
                    timeDisplay = (
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-950/40 px-2 py-1 rounded border border-emerald-900/50 shadow-inner">
                        <Trophy size={12} className="text-emerald-500" />
                        <span>Draft Completed</span>
                      </div>
                    );
                  } else if (isDrafting) {
                    timeDisplay = (
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-red-400 uppercase tracking-widest bg-red-950/40 px-2 py-1 rounded border border-red-900/50 shadow-inner animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                        <span>Drafting Live</span>
                      </div>
                    );
                  } else if (isSlow) {
                    if (isFull) {
                      timeDisplay = (
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-400 uppercase tracking-widest bg-amber-950/40 px-2 py-1 rounded border border-amber-900/50 shadow-inner">
                          <Hourglass size={12} className="text-amber-500" />
                          <span>Starting Soon</span>
                        </div>
                      );
                    } else {
                      timeDisplay = (
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest bg-[#111] px-2 py-1 rounded border border-gray-800 shadow-inner">
                          <Hourglass size={12} className="text-[#f5a623]" />
                          <span>Starts when filled</span>
                        </div>
                      );
                    }
                  } else {
                    timeDisplay = (
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest bg-[#111] px-2 py-1 rounded border border-gray-800 shadow-inner">
                        <Calendar size={12} className="text-[#1b75bb]" />
                        <span>
                          {formattedDate}
                          {formattedTime ? ` @ ${formattedTime}` : ''}
                        </span>
                      </div>
                    );
                  }

                  const rawInviteCandidate =
                    league.invite_link ||
                    league.inviteLink ||
                    league.sleeper_invite_link ||
                    league.invite;
                  const safeInviteLink = sanitizeExternalHref(rawInviteCandidate);

                  return (
                    <div
                      key={league.id}
                      className="bg-[#1a1a1a] border border-gray-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md relative overflow-hidden group"
                    >
                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <h4 className="text-lg font-black text-white uppercase tracking-wide italic mb-2 line-clamp-1">
                          {league.name}
                        </h4>

                        <div className="flex flex-wrap items-center gap-2 mb-3">
                          {timeDisplay}
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest bg-[#111] px-2 py-1 rounded border border-gray-800 shadow-inner">
                            <span className="text-[12px] leading-none">{styleIcon}</span>
                            <span>{styleLabel}</span>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-black uppercase tracking-wider ${
                            isFull && !isJoined ? 'text-gray-500' : 'text-green-500'
                          }`}
                        >
                          {league.filled_spots} / {league.total_spots} Teams Filled
                        </span>
                      </div>
                      <div className="shrink-0 w-full sm:w-auto mt-2 sm:mt-0">
                        {isJoined ? (
                          <a
                            href={
                              safeInviteLink ||
                              `https://sleeper.com/leagues/${encodeURIComponent(league.id)}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full sm:w-auto px-6 bg-transparent hover:bg-gray-800 text-green-500 font-black uppercase tracking-widest text-xs py-3 rounded-xl border border-green-900/50 transition-colors flex items-center justify-center gap-2"
                          >
                            <ExternalLink size={14} /> Go to League
                          </a>
                        ) : isFull && activeDraftId ? (
                          <a
                            href={`https://sleeper.com/draft/nfl/${encodeURIComponent(activeDraftId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`w-full sm:w-auto px-6 bg-transparent hover:bg-gray-800 font-black uppercase tracking-widest text-xs py-3 rounded-xl border transition-colors flex items-center justify-center gap-2 ${
                              isCompleted
                                ? 'text-emerald-500 border-emerald-900/50'
                                : 'text-red-500 border-red-900/50'
                            }`}
                          >
                            <Eye size={14} /> {isCompleted ? 'View Draftboard' : 'Watch Draft'}
                          </a>
                        ) : isFull ? (
                          <button
                            disabled
                            className="w-full sm:w-auto px-6 bg-gray-800 text-gray-500 font-black uppercase tracking-widest text-xs py-3 rounded-xl border border-gray-700 cursor-not-allowed"
                          >
                            League Full
                          </button>
                        ) : hasNoEntriesLeft && isProPlus ? (
                          <button
                            onClick={handlePurchaseExtraEntry}
                            className="w-full sm:w-auto relative group p-[2px] rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] shadow-lg transition-transform hover:-translate-y-0.5"
                          >
                            <div className="bg-[#1a1a1a] group-hover:bg-[#222] transition-colors rounded-[10px] px-6 py-3 flex items-center justify-center gap-2 w-full h-full text-white font-black uppercase tracking-widest text-xs">
                              <Coins size={14} className="text-teal-400" /> Buy Ticket
                            </div>
                          </button>
                        ) : (
                          <button
                            onClick={() => setConfirmingLeague(league)}
                            className="w-full sm:w-auto relative group p-[2px] rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] shadow-md transition-transform hover:-translate-y-0.5"
                          >
                            <div className="bg-[#1a1a1a] group-hover:bg-[#222] transition-colors rounded-[10px] px-6 py-3 flex items-center justify-center gap-2 w-full h-full text-white font-black uppercase tracking-widest text-xs">
                              Join Division
                            </div>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* LIVE EVENTS VIEW (DYNAMIC FROM CMS)                          */}
      {/* ============================================================ */}
      {draftView === 'live' && (
        <div className="animate-in fade-in duration-300">
          {liveEvents.length === 0 ? (
            <div className="w-full bg-[#151515] rounded-2xl p-12 text-center border border-gray-800 text-gray-500 text-sm font-bold uppercase tracking-widest">
              No live events announced right now. Check back soon!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {liveEvents.map((ev) => {
                const isConcluded = ev.status === 'concluded';
                const isSoldOut = ev.status === 'sold_out';
                const isComingSoon = ev.status === 'coming_soon';
                const isOpen = ev.status === 'open';

                const dCap = Number(ev.drafter_capacity || 0);
                const dSold = Number(ev.drafter_sold || 0);
                const dRem = dCap > 0 ? Math.max(0, dCap - dSold) : null;
                const safeExternalUrl = sanitizeExternalHref(ev.external_url);

                return (
                  <div
                    key={ev.id}
                    className={`bg-[#1a1a1a] rounded-3xl border border-gray-800 p-6 flex flex-col relative overflow-hidden group shadow-lg ${
                      isConcluded ? 'opacity-80' : 'hover:border-[#1b75bb]/50 transition-colors'
                    }`}
                  >
                    <div
                      className={`absolute top-0 right-0 w-32 h-32 ${
                        isOpen ? 'bg-[#1b75bb]/15' : 'bg-gray-800/20'
                      } rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none`}
                    ></div>

                    {/* Status Badge */}
                    <div
                      className={`absolute top-4 right-4 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest backdrop-blur-sm z-20 border ${
                        isOpen
                          ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-400'
                          : isComingSoon
                            ? 'bg-amber-950/80 border-amber-500/40 text-[#f5a623]'
                            : isSoldOut
                              ? 'bg-red-950/80 border-red-500/40 text-red-400'
                              : 'bg-gray-800/80 border-gray-600 text-gray-400'
                      }`}
                    >
                      {isOpen
                        ? 'Registration Open'
                        : isComingSoon
                          ? 'Coming Soon'
                          : isSoldOut
                            ? 'Sold Out'
                            : 'Event Concluded'}
                    </div>

                    <div className="flex items-center gap-4 w-full mb-6 relative z-10 pr-24">
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-lg ${
                          isConcluded
                            ? 'bg-gradient-to-br from-gray-700 to-gray-900 text-gray-400'
                            : 'bg-gradient-to-br from-[#1b75bb] to-teal-500 text-white'
                        }`}
                      >
                        <MapPin size={28} />
                      </div>
                      <div>
                        <h3
                          className={`text-2xl font-black uppercase tracking-wide leading-tight italic ${
                            isConcluded ? 'text-gray-300' : 'text-white'
                          }`}
                        >
                          {ev.city}
                        </h3>
                        {ev.subtitle && (
                          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">
                            {ev.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <p
                      className={`text-sm leading-relaxed mb-6 relative z-10 ${
                        isConcluded ? 'text-gray-500' : 'text-gray-300'
                      }`}
                    >
                      {ev.description}
                    </p>

                    <div
                      className={`bg-[#111] rounded-2xl border border-gray-800 p-4 mb-6 grid grid-cols-2 gap-4 relative z-10 ${
                        isConcluded ? 'opacity-70' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Calendar
                            size={14}
                            className={isConcluded ? 'text-gray-600' : 'text-[#1b75bb]'}
                          />
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                            Date
                          </span>
                        </div>
                        <p
                          className={`text-xs font-bold ${
                            isConcluded ? 'text-gray-400 line-through' : 'text-white'
                          }`}
                        >
                          {ev.date_label}
                        </p>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Clock
                            size={14}
                            className={isConcluded ? 'text-gray-600' : 'text-[#f5a623]'}
                          />
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                            Time
                          </span>
                        </div>
                        <p
                          className={`text-xs font-bold ${
                            isConcluded ? 'text-gray-400 line-through' : 'text-white'
                          }`}
                        >
                          {ev.time_label}
                        </p>
                      </div>
                      <div className="col-span-2 border-t border-gray-800 pt-3 mt-1">
                        <div className="flex items-center gap-2 mb-1">
                          <MapPin
                            size={14}
                            className={isConcluded ? 'text-gray-600' : 'text-teal-400'}
                          />
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                            Where
                          </span>
                        </div>
                        <p
                          className={`text-[11px] leading-snug ${
                            isConcluded ? 'text-gray-400' : 'text-gray-300'
                          }`}
                        >
                          <strong className={isConcluded ? 'text-gray-400' : 'text-white'}>
                            {ev.venue_name}
                          </strong>
                          {ev.venue_address && (
                            <>
                              <br />
                              {ev.venue_address}
                            </>
                          )}
                        </p>
                      </div>

                      {/* Pricing & Spots Footer for Open DNO Events */}
                      {isOpen && ev.ticket_source === 'dno' && (
                        <div className="col-span-2 border-t border-gray-800 pt-3 flex items-center justify-between text-[11px]">
                          <span className="text-gray-400 font-bold">
                            Drafter:{' '}
                            <strong className="text-white">
                              ${Number(ev.drafter_price || 35).toFixed(0)}
                            </strong>
                            {ev.spectator_enabled && (
                              <>
                                {' '}
                                • Spectator:{' '}
                                <strong className="text-purple-300">
                                  ${Number(ev.spectator_price || 20).toFixed(0)}
                                </strong>
                              </>
                            )}
                          </span>
                          {dRem !== null && (
                            <span className="text-emerald-400 font-black flex items-center gap-1">
                              <Users size={12} /> {dRem} left
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Button */}
                    <div className="mt-auto relative z-10">
                      {isOpen && ev.ticket_source === 'dno' ? (
                        <button
                          type="button"
                          onClick={() => openLiveTicketModal(ev)}
                          className="w-full relative group p-[2px] rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] shadow-lg transition-transform hover:-translate-y-0.5"
                        >
                          <div className="bg-[#151515] group-hover:bg-transparent transition-colors rounded-[10px] px-6 py-3.5 flex items-center justify-center gap-2 w-full text-white font-black uppercase tracking-widest text-xs">
                            <Ticket size={15} /> Get Event Tickets
                          </div>
                        </button>
                      ) : isOpen && ev.ticket_source === 'external' && safeExternalUrl ? (
                        <a
                          href={safeExternalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full relative group p-[2px] rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] shadow-lg transition-transform hover:-translate-y-0.5 block"
                        >
                          <div className="bg-[#151515] group-hover:bg-transparent transition-colors rounded-[10px] px-6 py-3.5 flex items-center justify-center gap-2 w-full text-white font-black uppercase tracking-widest text-xs">
                            {ev.external_button_label || 'Get Tickets'} <ExternalLink size={14} />
                          </div>
                        </a>
                      ) : (
                        <button
                          disabled
                          className="w-full inline-block relative p-[2px] rounded-xl bg-gray-800 cursor-not-allowed"
                        >
                          <div className="bg-[#1a1a1a] rounded-[10px] px-6 py-3.5 flex items-center justify-center gap-2 w-full h-full text-gray-500 font-black uppercase tracking-widest text-xs">
                            {isComingSoon
                              ? 'Registration Opening Soon'
                              : isSoldOut
                                ? 'Event Sold Out'
                                : 'Registration Closed'}
                          </div>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-8 bg-gray-900/30 border border-gray-800/50 rounded-xl p-4 flex items-start gap-3">
            <Ticket size={20} className="text-gray-600 shrink-0 mt-0.5" />
            <div>
              <h5 className="text-xs font-black text-gray-500 uppercase tracking-widest mb-1">
                Live Event Note
              </h5>
              <p className="text-sm text-gray-500 leading-relaxed">
                These are private events featuring exclusive raffles and giveaways! Keep an eye out
                for our next live drafting location announcement.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}