'use client';

import { Tv, Eye, RefreshCw, Trash2 } from 'lucide-react';

export default function VenueScreensTab({
  activeLocation,
  venueScreens,
  venueBoards,
  nowMs,
  onUpdateScreen,
  onDisconnectScreen,
}) {
  const handleSendAllTvsToMenu = async () => {
    await Promise.all(
      venueScreens.map((s) => onUpdateScreen(s.id, { pickerOpen: true }))
    );
  };

  const handleReloadAllTvs = async () => {
    await Promise.all(
      venueScreens.map((s) =>
        onUpdateScreen(s.id, { reloadNonce: (s.reloadNonce || 0) + 1 })
      )
    );
  };

  return (
    <section className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider text-white">
            Smart TVs Connected to {activeLocation.name} ({venueScreens.length})
          </h3>
          <p className="text-xs text-slate-400">
            TVs appear here automatically as venue staff enter code{' '}
            <strong className="font-mono text-amber-300">
              {activeLocation.locationPin}
            </strong>
            .
          </p>
        </div>

        {venueScreens.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendAllTvsToMenu}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-300"
            >
              Send All TVs to League Menu
            </button>
            <button
              type="button"
              onClick={handleReloadAllTvs}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
            >
              Reload All TVs
            </button>
          </div>
        )}
      </div>

      {venueScreens.length === 0 ? (
        <div className="p-12 text-center space-y-2">
          <Tv className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-200">
            No TVs Connected to {activeLocation.name} Yet
          </div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Have the venue open{' '}
            <strong className="text-slate-200 font-mono">
              board.draftnightout.com
            </strong>{' '}
            on each Smart TV, punch in{' '}
            <strong className="text-amber-300 font-mono">
              {activeLocation.locationPin}
            </strong>
            , and click a league board.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-800">
          {venueScreens.map((scr) => {
            const isOnline = nowMs - (scr.lastSeenAt || 0) < 65000;
            return (
              <div
                key={scr.id}
                className="p-4 px-6 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-[200px]">
                  <span
                    title={isOnline ? 'Online' : 'Offline'}
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                  <div>
                    <input
                      type="text"
                      value={scr.name || ''}
                      onChange={(e) =>
                        onUpdateScreen(scr.id, {
                          name: e.target.value,
                          autoNamed: false,
                        })
                      }
                      className="font-bold text-sm text-white bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 outline-none"
                    />
                    <div className="text-[11px] text-slate-400">
                      {isOnline ? 'Online' : 'Offline'}
                      {scr.pickerOpen ? ' • Viewing League Selection Menu' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={scr.boardId || ''}
                    onChange={(e) =>
                      onUpdateScreen(scr.id, {
                        boardId: e.target.value,
                        pickerOpen: false,
                      })
                    }
                    className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <option value="">-- Venue Standby --</option>
                    {venueBoards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScreen(scr.id, { pickerOpen: true })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-300"
                  >
                    League Menu
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScreen(scr.id, {
                        identifyUntil: Date.now() + 6000,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
                  >
                    <Eye className="w-3.5 h-3.5" /> Identify
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScreen(scr.id, {
                        reloadNonce: (scr.reloadNonce || 0) + 1,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reload
                  </button>

                  <button
                    type="button"
                    onClick={() => onDisconnectScreen(scr.id)}
                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50"
                    title="Disconnect TV"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}