'use client';

import {
  POSITION_STYLES,
  getNflTeamLogoUrl,
  isRoundReversed,
  formatPickLabel,
} from './draftUtils';
import {
  GearIcon,
  VolumeOnIcon,
  VolumeOffIcon,
  ExpandIcon,
} from './DraftIcons';

const DENSITY_MAP = {
  compact: 'min-h-[58px] p-1.5',
  comfortable: 'min-h-[74px] p-2',
  spacious: 'min-h-[92px] p-2.5',
};

export default function BoardGrid({
  board,
  brandSettings,
  teamColumns,
  roundsCount,
  draftType,
  reversalRound,
  picksByCellKey,
  latestPickOverall,
  onTheClock,
  upcomingQueue,
  liveStatus,
  syncError,
  onOpenSettings,
  onToggleSound,
  onToggleFullscreen,
}) {
  const numTeams = teamColumns.length || 12;
  const densityClass =
    DENSITY_MAP[brandSettings?.cardDensity] || DENSITY_MAP.comfortable;

  const cornerClass =
    brandSettings?.cornerPosition === 'bottom-left'
      ? 'bottom-4 left-4'
      : brandSettings?.cornerPosition === 'top-left'
      ? 'top-20 left-4'
      : 'bottom-4 right-4';

  const statusBadge =
    liveStatus === 'drafting'
      ? { text: 'LIVE SLEEPER SYNC', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400 animate-ping' }
      : liveStatus === 'complete'
      ? { text: 'DRAFT COMPLETE', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40', dot: 'bg-sky-400' }
      : liveStatus === 'pre_draft'
      ? { text: 'WAITING FOR PICK 1.01', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-400 animate-pulse' }
      : { text: 'DEMO PREVIEW MODE', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40', dot: 'bg-purple-400' };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#080c14] text-slate-100 select-none">
      {/* Broadcast Top Header */}
      <header className="sticky top-0 z-30 bg-[#0b111e]/95 backdrop-blur-md border-b border-slate-800/90 px-4 py-2.5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Left: League Title + Status */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg md:text-2xl font-black tracking-tight text-white uppercase truncate">
                  {board?.title || 'Draft Night Out'}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider border ${statusBadge.cls}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                  {statusBadge.text}
                </span>
              </div>
              {syncError ? (
                <p className="text-xs text-rose-400 font-medium mt-0.5">{syncError}</p>
              ) : (
                <p className="text-[11px] text-slate-400 font-medium tracking-wide uppercase">
                  {numTeams} Teams &bull; {roundsCount} Rounds &bull;{' '}
                  {draftType === 'linear'
                    ? 'Linear'
                    : Number(reversalRound) === 3
                    ? 'Snake (3RR)'
                    : 'Snake'}
                </p>
              )}
            </div>
          </div>

          {/* Center: On The Clock Broadcast Ticker */}
          {onTheClock ? (
            <div className="flex items-center gap-3 bg-slate-900/95 border border-amber-500/40 rounded-xl px-3.5 py-1.5 shadow-lg shadow-amber-500/5">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-400">
                  On The Clock
                </span>
              </div>
              <div className="h-5 w-px bg-slate-700" />
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-black text-white font-mono">
                  {onTheClock.pickLabel}
                </span>
                <span className="text-sm md:text-base font-extrabold text-amber-200 truncate max-w-[180px]">
                  {onTheClock.teamName}
                </span>
              </div>
              {upcomingQueue.length > 0 && (
                <div className="hidden xl:flex items-center gap-2 pl-2 border-l border-slate-800 text-xs text-slate-400">
                  <span className="uppercase text-[10px] font-bold text-slate-500">On Deck:</span>
                  {upcomingQueue.map((item) => (
                    <span
                      key={item.overall}
                      className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 font-medium truncate max-w-[120px]"
                    >
                      {item.teamName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="px-4 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs font-bold uppercase tracking-widest">
              All {numTeams * roundsCount} Selections Complete
            </div>
          )}

          {/* Right: Per-Board Sponsor Showcase + Subtle Utility Controls */}
          <div className="flex items-center gap-3">
            {(board?.sponsorLogoUrl || board?.sponsorName) && (
              <div className="flex items-center gap-2.5 bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-1.5">
                <div className="text-right">
                  <div className="text-[9px] uppercase tracking-widest text-slate-400 font-bold leading-none">
                    {board.sponsorTagline || 'Presented By'}
                  </div>
                  {!board.sponsorLogoUrl && (
                    <div className="text-xs font-extrabold text-white tracking-tight mt-0.5">
                      {board.sponsorName}
                    </div>
                  )}
                </div>
                {board.sponsorLogoUrl && (
                  <img
                    src={board.sponsorLogoUrl}
                    alt={board.sponsorName || 'Sponsor'}
                    className="h-8 max-w-[140px] object-contain"
                  />
                )}
              </div>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleSound}
                title={brandSettings?.soundEnabled ? 'Mute pick chime' : 'Enable pick chime'}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition"
              >
                {brandSettings?.soundEnabled ? (
                  <VolumeOnIcon className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeOffIcon className="w-4 h-4 text-slate-500" />
                )}
              </button>
              <button
                type="button"
                onClick={onToggleFullscreen}
                title="Toggle Fullscreen TV View"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition hidden sm:inline-flex"
              >
                <ExpandIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                title="Open Draft Board Studio & Settings"
                className="p-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
              >
                <GearIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Draft Grid */}
      <main className="flex-1 overflow-x-auto px-3 pt-2 pb-20">
        <div
          className="grid gap-1.5 min-w-[1100px]"
          style={{
            gridTemplateColumns: `44px repeat(${numTeams}, minmax(0, 1fr))`,
          }}
        >
          {/* Top-Left Corner Cell */}
          <div className="sticky top-[61px] z-20 bg-[#0d1424] border border-slate-800 rounded-lg flex items-center justify-center text-[10px] font-black uppercase text-slate-500 py-2">
            RND
          </div>

          {/* Team Column Headers */}
          {teamColumns.map((team) => {
            const isClockCol = onTheClock?.col === team.slot;
            return (
              <div
                key={team.slot}
                className={`sticky top-[61px] z-20 rounded-lg px-2 py-2 border text-center transition ${
                  isClockCol
                    ? 'bg-amber-500/15 border-amber-400/70 shadow-md shadow-amber-500/10'
                    : 'bg-[#0f172a]/95 border-slate-800'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Slot {team.slot}
                </div>
                <div className="text-xs font-extrabold text-white truncate mt-0.5">
                  {team.name}
                </div>
              </div>
            );
          })}

          {/* Round Rows */}
          {Array.from({ length: roundsCount }, (_, rIdx) => {
            const round = rIdx + 1;
            const reversed = isRoundReversed(round, draftType, reversalRound);

            return [
              /* Round Number Marker */
              <div
                key={`rnd-${round}`}
                className="bg-[#0d1424]/90 border border-slate-800/80 rounded-lg flex flex-col items-center justify-center text-slate-400 font-black text-xs"
              >
                <span>R{round}</span>
                <span className="text-[10px] text-slate-500 leading-none mt-0.5">
                  {reversed ? '←' : '→'}
                </span>
              </div>,

              /* Slots in Round */
              ...Array.from({ length: numTeams }, (__, cIdx) => {
                const col = cIdx + 1;
                const pickInRound = reversed ? numTeams - col + 1 : col;
                const overallPick = (round - 1) * numTeams + pickInRound;
                const pickLabel = formatPickLabel(round, pickInRound);
                const cellKey = `${round}-${col}`;
                const pick = picksByCellKey[cellKey];
                const isClockCell = onTheClock?.overall === overallPick;
                const isLatestPick = latestPickOverall === overallPick;

                if (!pick) {
                  return (
                    <div
                      key={cellKey}
                      className={`${densityClass} relative rounded-lg border flex flex-col justify-between transition ${
                        isClockCell
                          ? 'bg-amber-500/10 border-amber-400 ring-2 ring-amber-400/40 animate-pulse'
                          : 'bg-slate-900/45 border-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className={isClockCell ? 'text-amber-300 font-bold' : 'text-slate-600'}>
                          {pickLabel}
                        </span>
                        <span className="text-slate-700">{reversed ? '←' : '→'}</span>
                      </div>
                      {isClockCell && (
                        <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 text-center">
                          On Clock
                        </div>
                      )}
                    </div>
                  );
                }

                const posStyle =
                  POSITION_STYLES[pick.position] || POSITION_STYLES.DEFAULT;
                const teamLogoUrl = getNflTeamLogoUrl(pick.team);

                return (
                  <div
                    key={cellKey}
                    className={`${densityClass} relative overflow-hidden rounded-lg border flex flex-col justify-between transition ${posStyle.cardBg} ${
                      isLatestPick
                        ? `ring-2 ring-white shadow-lg ${posStyle.glow} scale-[1.01]`
                        : ''
                    }`}
                  >
                    {/* Semi-Transparent NFL Team Logo Background Watermark */}
                    {teamLogoUrl && (
                      <img
                        src={teamLogoUrl}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="pointer-events-none select-none absolute -right-3 -bottom-3 w-16 h-16 md:w-20 md:h-20 object-contain opacity-25 saturate-125"
                      />
                    )}

                    {/* Top Row: Pick Number + Position Pill */}
                    <div className="relative z-10 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-bold text-white/80">
                        {pickLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider ${posStyle.badge}`}
                      >
                        {pick.position || 'PLY'}
                        {pick.team ? ` • ${pick.team}` : ''}
                      </span>
                    </div>

                    {/* Bottom Row: Player Name */}
                    <div className="relative z-10 mt-1 leading-tight">
                      <div className="text-[10px] font-semibold text-slate-200/90 truncate">
                        {pick.firstName}
                      </div>
                      <div className="text-xs md:text-[13px] font-black text-white truncate tracking-tight">
                        {pick.lastName}
                      </div>
                    </div>
                  </div>
                );
              }),
            ];
          })}
        </div>
      </main>

      {/* Fixed Global Brand Corner Watermark */}
      {(brandSettings?.brandLogoUrl || brandSettings?.brandName) && (
        <div
          className={`fixed ${cornerClass} z-30 pointer-events-none flex items-center gap-2.5 bg-[#090d16]/90 backdrop-blur-md border border-slate-700/80 rounded-2xl px-3.5 py-2 shadow-2xl`}
        >
          {brandSettings.brandLogoUrl ? (
            <img
              src={brandSettings.brandLogoUrl}
              alt={brandSettings.brandName || 'Host Brand'}
              className="h-9 max-w-[150px] object-contain"
            />
          ) : (
            <span className="text-xs font-black uppercase tracking-widest text-white">
              {brandSettings.brandName}
            </span>
          )}
        </div>
      )}
    </div>
  );
}