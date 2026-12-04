'use client';

import { useState } from 'react';
import {
  DEMO_PLAYERS_POOL,
  extractSleeperDraftId,
  slugify,
} from '../draftUtils';
import {
  Plus,
  Check,
  Copy,
  ExternalLink,
  Trash2,
  Upload,
} from 'lucide-react';

export default function VenueBoardsTab({
  activeLocation,
  locations,
  allBoardsCount,
  venueBoards,
  activeBoard,
  uploadingKey,
  onSelectBoard,
  onCreateBoard,
  onDuplicateBoard,
  onUpdateBoard,
  onDeleteBoard,
  onUploadLogo,
}) {
  const [copiedBoardId, setCopiedBoardId] = useState('');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left Column: Venue Board List */}
      <div className="xl:col-span-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-400">
            {activeLocation.name} Menu
          </span>
          <button
            type="button"
            onClick={onCreateBoard}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
          >
            <Plus className="w-3.5 h-3.5" /> New Board
          </button>
        </div>

        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
          {venueBoards.map((b) => {
            const isSel = b.id === activeBoard?.id;
            const isGlobal = !b.locationId;
            return (
              <div
                key={b.id}
                onClick={() => onSelectBoard(b.id)}
                className={`p-3.5 rounded-xl border cursor-pointer transition ${
                  isSel
                    ? 'bg-slate-800 border-amber-400/70'
                    : 'bg-[#0f172a] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-white truncate">
                    {b.title}
                  </span>
                  <span
                    className={`text-[9px] px-2 py-0.5 rounded font-black uppercase shrink-0 ${
                      b.sleeperDraftId
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {b.sleeperDraftId ? 'Sleeper' : 'Demo'}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="truncate">
                    {isGlobal
                      ? '🌎 Shared (All Venues)'
                      : b.sponsorName
                      ? `Sponsor: ${b.sponsorName}`
                      : `/${b.slug}`}
                  </span>
                  <button
                    type="button"
                    title="Duplicate this board (keeps sponsor logo)"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateBoard(b);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-slate-300 text-[10px] font-bold"
                  >
                    Duplicate
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Column: Active Board Editor */}
      {activeBoard && (
        <div className="xl:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-black text-white">
                {activeBoard.title}
              </h3>
              <p className="text-xs text-slate-400">
                Appears on the TV selection menu when staff enter code{' '}
                <strong className="text-amber-300 font-mono">
                  {activeLocation.locationPin}
                </strong>
                .
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${window.location.origin}/${activeBoard.slug}`
                  );
                  setCopiedBoardId(activeBoard.id);
                  setTimeout(() => setCopiedBoardId(''), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
              >
                {copiedBoardId === activeBoard.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Direct Link
                  </>
                )}
              </button>

              <a
                href={`/${activeBoard.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
              >
                Preview <ExternalLink className="w-3.5 h-3.5" />
              </a>

              {allBoardsCount > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteBoard(activeBoard.id)}
                  className="p-2 rounded-lg text-rose-400 hover:bg-rose-950/50"
                  title="Delete Board"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                League / Board Display Title
              </label>
              <input
                type="text"
                value={activeBoard.title || ''}
                onChange={(e) =>
                  onUpdateBoard(activeBoard.id, { title: e.target.value })
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Assigned Venue
              </label>
              <select
                value={activeBoard.locationId || ''}
                onChange={(e) =>
                  onUpdateBoard(activeBoard.id, { locationId: e.target.value })
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="">All Venues (Shared)</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.locationPin})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Direct Share Slug
              </label>
              <input
                type="text"
                value={activeBoard.slug || ''}
                onChange={(e) =>
                  onUpdateBoard(activeBoard.id, {
                    slug: slugify(e.target.value, 'board'),
                  })
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Sleeper Draft URL or Draft ID
            </label>
            <input
              type="text"
              value={activeBoard.sleeperUrl || ''}
              onChange={(e) =>
                onUpdateBoard(activeBoard.id, {
                  sleeperUrl: e.target.value,
                  sleeperDraftId: extractSleeperDraftId(e.target.value),
                })
              }
              placeholder="https://sleeper.com/draft/nfl/112485920184920..."
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              {activeBoard.sleeperDraftId
                ? `Connected to Sleeper Draft ID: ${activeBoard.sleeperDraftId}`
                : 'Leave blank before draft night to display sample preview picks.'}
            </p>
          </div>

          {/* Per-Board Sponsor Branding */}
          <div className="pt-4 border-t border-slate-800 space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
              League Sponsor Logo (Top-Right of This Board)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Sponsor Name
                </label>
                <input
                  type="text"
                  value={activeBoard.sponsorName || ''}
                  onChange={(e) =>
                    onUpdateBoard(activeBoard.id, {
                      sponsorName: e.target.value,
                    })
                  }
                  placeholder="e.g., JerZee's Sports Grille"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Tagline Above Logo
                </label>
                <input
                  type="text"
                  value={activeBoard.sponsorTagline || ''}
                  onChange={(e) =>
                    onUpdateBoard(activeBoard.id, {
                      sponsorTagline: e.target.value,
                    })
                  }
                  placeholder="Presented By"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <input
                type="text"
                value={activeBoard.sponsorLogoUrl || ''}
                onChange={(e) =>
                  onUpdateBoard(activeBoard.id, {
                    sponsorLogoUrl: e.target.value,
                  })
                }
                placeholder="Sponsor Logo URL or upload image..."
                className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
                <Upload className="w-4 h-4" />
                {uploadingKey === 'board-sponsor'
                  ? 'Uploading...'
                  : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    onUploadLogo(e.target.files?.[0], 'board-sponsor', (url) =>
                      onUpdateBoard(activeBoard.id, { sponsorLogoUrl: url })
                    )
                  }
                />
              </label>
            </div>
          </div>

          {/* Per-Board Countdown Bypass + Preview Simulator */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-white">
                  Bypass Venue Countdown Curtain for This League
                </div>
                <div className="text-[11px] text-slate-400">
                  Allows this specific league&apos;s TV to show its grid early
                  while the rest of the venue stays on the countdown screen.
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(activeBoard.bypassLocationCountdown)}
                onChange={(e) =>
                  onUpdateBoard(activeBoard.id, {
                    bypassLocationCountdown: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-amber-400"
              />
            </label>

            {!activeBoard.sleeperDraftId && (
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-300">
                    Demo Rounds:
                  </span>
                  <select
                    value={activeBoard.roundsCount || 10}
                    onChange={(e) =>
                      onUpdateBoard(activeBoard.id, {
                        roundsCount: Number(e.target.value),
                      })
                    }
                    className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white"
                  >
                    <option value={10}>10 Rounds</option>
                    <option value={12}>12 Rounds</option>
                    <option value={15}>15 Rounds</option>
                    <option value={16}>16 Rounds</option>
                  </select>
                  <span className="text-xs text-slate-400">
                    ({activeBoard.demoPickCount || 0} sample picks shown)
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBoard(activeBoard.id, {
                        demoPickCount: Math.min(
                          (activeBoard.demoPickCount || 0) + 1,
                          DEMO_PLAYERS_POOL.length
                        ),
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black"
                  >
                    + Simulate Pick
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBoard(activeBoard.id, { demoPickCount: 0 })
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}