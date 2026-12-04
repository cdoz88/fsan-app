'use client';

import { useState } from 'react';
import { generateFourDigitPin } from '../draftUtils';
import {
  Trash2,
  RefreshCw,
  Check,
  Copy,
  Clock,
  Play,
  Layers,
  Tv,
  LayoutTemplate,
} from 'lucide-react';

function formatCountdownMini(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function VenueHeaderBar({
  activeLocation,
  locationsCount,
  venueBoardsCount,
  venueScreens,
  venueTab,
  nowMs,
  onSelectTab,
  onUpdateLocation,
  onDeleteLocation,
}) {
  const [copiedPin, setCopiedPin] = useState(false);

  const onlineVenueScreensCount = venueScreens.filter(
    (s) => nowMs - (s.lastSeenAt || 0) < 65000
  ).length;

  const isLocationCurtainLive =
    activeLocation?.countdownEnabled &&
    (activeLocation?.holdBeforeCountdown ||
      (activeLocation?.revealAt && nowMs < activeLocation.revealAt));

  const remainingSeconds = activeLocation?.revealAt
    ? Math.max(0, Math.ceil((activeLocation.revealAt - nowMs) / 1000))
    : 0;

  const startQuickCountdown = (seconds) => {
    onUpdateLocation(activeLocation.id, {
      countdownEnabled: true,
      holdBeforeCountdown: false,
      revealAt: Date.now() + seconds * 1000,
    });
  };

  const holdWelcomeCurtain = () => {
    onUpdateLocation(activeLocation.id, {
      countdownEnabled: true,
      holdBeforeCountdown: true,
      revealAt: 0,
    });
  };

  const revealAllImmediately = () => {
    onUpdateLocation(activeLocation.id, {
      countdownEnabled: false,
      holdBeforeCountdown: false,
      revealAt: 0,
    });
  };

  return (
    <>
      <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
        {/* Top Row: Venue Title + Prominent 4-Digit Venue TV Code */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[220px] flex-1">
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                value={activeLocation.name || ''}
                onChange={(e) =>
                  onUpdateLocation(activeLocation.id, { name: e.target.value })
                }
                className="text-xl md:text-2xl font-black text-white bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 outline-none"
              />
              {locationsCount > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteLocation(activeLocation.id)}
                  title="Delete Venue"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {venueBoardsCount} Draft Boards in TV Menu &bull;{' '}
              {onlineVenueScreensCount}/{venueScreens.length} TVs Online
            </p>
          </div>

          {/* Prominent 4-Digit Venue Code Card */}
          <div className="flex items-center gap-3 bg-slate-950 border-2 border-amber-400/50 rounded-2xl px-4 py-2 shadow-lg shadow-amber-500/5">
            <div>
              <div className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-400">
                4-Digit Venue TV Code
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <input
                  type="text"
                  maxLength={4}
                  value={activeLocation.locationPin || ''}
                  onChange={(e) => {
                    const digits = e.target.value
                      .replace(/\D/g, '')
                      .slice(0, 4);
                    onUpdateLocation(activeLocation.id, {
                      locationPin: digits,
                    });
                  }}
                  className="w-20 bg-transparent font-mono text-2xl font-black tracking-[0.18em] text-white focus:outline-none"
                />
                <button
                  type="button"
                  title="Generate random 4-digit code"
                  onClick={() =>
                    onUpdateLocation(activeLocation.id, {
                      locationPin: generateFourDigitPin(),
                    })
                  }
                  className="p-1 rounded text-slate-500 hover:text-amber-300"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const msg = `Draft Night Out TV Setup — ${activeLocation.name}\n1. Open the TV browser to: ${window.location.origin}\n2. Enter 4-Digit Venue Code: ${activeLocation.locationPin}\n3. Click the League Board for that TV! (Move remote anytime to click "← Switch League")`;
                navigator.clipboard.writeText(msg);
                setCopiedPin(true);
                setTimeout(() => setCopiedPin(false), 2200);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider transition"
            >
              {copiedPin ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Setup Text
                </>
              )}
            </button>
          </div>
        </div>

        {/* Slim Live Showtime Control Strip */}
        <div className="pt-3.5 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs font-bold text-slate-300">
              Venue Screen Mode:
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider border ${
                isLocationCurtainLive
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              }`}
            >
              {isLocationCurtainLive
                ? activeLocation.holdBeforeCountdown
                  ? 'Welcome Screen Held'
                  : `Counting Down (${formatCountdownMini(remainingSeconds)})`
                : 'Live Draft Boards Active'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={holdWelcomeCurtain}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white"
            >
              Hold Welcome
            </button>
            <button
              type="button"
              onClick={() => startQuickCountdown(600)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
            >
              10:00
            </button>
            <button
              type="button"
              onClick={() => startQuickCountdown(300)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
            >
              5:00
            </button>
            <button
              type="button"
              onClick={() => startQuickCountdown(60)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
            >
              1:00
            </button>
            <button
              type="button"
              onClick={() => startQuickCountdown(15)}
              className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-xs font-black text-purple-200"
            >
              15s Test
            </button>
            <button
              type="button"
              onClick={revealAllImmediately}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3" /> Reveal Now
            </button>
          </div>
        </div>
      </section>

      {/* Venue Sub-Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => onSelectTab('boards')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
            venueTab === 'boards'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          1. Venue Draft Boards ({venueBoardsCount})
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('tvs')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
            venueTab === 'tvs'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Tv className="w-4 h-4" />
          2. Connected TVs ({venueScreens.length})
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('curtain')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
            venueTab === 'curtain'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <LayoutTemplate className="w-4 h-4" />
          3. Pre-Draft Welcome & Schedule
        </button>
      </div>
    </>
  );
}