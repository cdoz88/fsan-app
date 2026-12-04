'use client';

import { MapPin, Plus, Settings } from 'lucide-react';

export default function VenueSidebar({
  locations,
  screens,
  boards,
  activeLocationId,
  sidebarMode,
  nowMs,
  onSelectVenue,
  onCreateVenue,
  onSelectGlobalBrand,
}) {
  return (
    <aside className="lg:col-span-3 flex flex-col justify-between gap-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-black uppercase tracking-widest text-slate-400">
            Event Venues ({locations.length})
          </span>
          <button
            type="button"
            onClick={onCreateVenue}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Venue
          </button>
        </div>

        <div className="space-y-2">
          {locations.map((loc) => {
            const isSelected =
              sidebarMode === 'venue' && loc.id === activeLocationId;
            const tvCount = screens.filter(
              (s) => s.paired && s.locationId === loc.id
            ).length;
            const boardCount = boards.filter(
              (b) => !b.locationId || b.locationId === loc.id
            ).length;
            const curtainActive =
              loc.countdownEnabled &&
              (loc.holdBeforeCountdown ||
                (loc.revealAt && nowMs < loc.revealAt));

            return (
              <div
                key={loc.id}
                onClick={() => onSelectVenue(loc.id)}
                className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                  isSelected
                    ? 'bg-slate-800/95 border-amber-400 shadow-lg shadow-amber-500/5'
                    : 'bg-[#0f172a]/80 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-white truncate flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{loc.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {boardCount} Boards &bull; {tvCount} TVs
                    </div>
                  </div>

                  <div className="px-2 py-1 rounded-lg bg-slate-950 border border-amber-400/40 font-mono font-black text-xs text-amber-300 tracking-wider shrink-0">
                    {loc.locationPin || '----'}
                  </div>
                </div>

                {curtainActive && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                    {loc.holdBeforeCountdown
                      ? 'Welcome Screen Held'
                      : 'Countdown Running'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Global Brand Settings Switcher */}
      <div className="pt-4 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onSelectGlobalBrand}
          className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition ${
            sidebarMode === 'global-brand'
              ? 'bg-slate-800 border-sky-400 text-white'
              : 'bg-[#0f172a]/70 border-slate-800 hover:border-slate-700 text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-sky-400" />
            <div>
              <div className="text-xs font-black uppercase tracking-wider">
                Global Brand Defaults
              </div>
              <div className="text-[11px] text-slate-400">
                DNO corner logo, density & audio
              </div>
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
}