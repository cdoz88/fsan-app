'use client';

import { useEffect, useRef } from 'react';
import {
  POSITION_STYLES,
  getNflTeamLogoUrl,
  getSleeperHeadshotUrl,
  isRoundReversed,
  formatPickLabel,
} from './draftUtils';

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
}) {
  const numTeams = teamColumns.length || 12;
  const activeRoundRef = useRef(null);

  // Guarantee at least 10 full rounds fit inside 100dvh on any landscape screen
  // (or up to 15 full rounds if Admin chooses "Compact" density)
  const targetVisibleRounds =
    brandSettings?.cardDensity === 'compact'
      ? Math.max(10, Math.min(roundsCount, 15))
      : 10;

  // Smoothly keep the active round in view if a 12-16 round draft advances past Round 10
  useEffect(() => {
    if (onTheClock?.round > targetVisibleRounds && activeRoundRef.current) {
      activeRoundRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [onTheClock?.round, targetVisibleRounds]);

  const cornerClass =
    brandSettings?.cornerPosition === 'bottom-left'
      ? 'bottom-2 left-2'
      : brandSettings?.cornerPosition === 'top-left'
      ? 'top-14 left-2'
      : 'bottom-2 right-2';

  // Only display status badge on live Sleeper states (no purple "Preview Board" pill)
  const statusBadge =
    liveStatus === 'drafting'
      ? {
          text: 'LIVE DRAFT',
          cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          dot: 'bg-emerald-400 animate-ping',
        }
      : liveStatus === 'complete'
      ? {
          text: 'DRAFT COMPLETE',
          cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
          dot: 'bg-sky-400',
        }
      : liveStatus === 'pre_draft'
      ? {
          text: 'READY FOR 1.01',
          cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          dot: 'bg-amber-400 animate-pulse',
        }
      : null;

  const gridColumnsTemplate = `clamp(28px, 2.5vw, 40px) repeat(${numTeams}, minmax(0, 1fr))`;

  return (
    <div
      className="dno-board-viewport relative min-h-screen md:h-[100dvh] md:overflow-y-auto flex flex-col bg-[#080c14] text-slate-100 select-none"
      style={{
        '--hdr-h': 'clamp(36px, 4.6dvh, 48px)',
        '--col-hdr-h': 'clamp(26px, 3.6dvh, 36px)',
        '--grid-gap': 'clamp(2px, 0.42dvh, 5px)',
        '--visible-rounds': targetVisibleRounds,
        '--round-row-h':
          'calc((100dvh - var(--hdr-h) - var(--col-hdr-h) - 10px - ((var(--visible-rounds) - 1) * var(--grid-gap))) / var(--visible-rounds))',
      }}
    >
      <style>{`
        @media (min-width: 768px) and (orientation: landscape) {
          .dno-rounds-grid {
            grid-auto-rows: minmax(42px, var(--round-row-h));
          }
        }
        @media (max-width: 767px), (orientation: portrait) {
          .dno-rounds-grid {
            grid-auto-rows: 68px;
          }
        }
      `}</style>

      {/* Compact Single-Line Broadcast Header */}
      <header
        className="sticky top-0 z-30 bg-[#0b111e]/95 backdrop-blur-md border-b border-slate-800/90 px-4 flex items-center justify-between gap-3 shrink-0 shadow-lg"
        style={{ height: 'var(--hdr-h)' }}
      >
        {/* Left: League Name & Compact Format Subtext */}
        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="text-sm md:text-lg lg:text-xl font-black tracking-tight text-white uppercase truncate">
            {board?.title || 'Draft Night Out'}
          </h1>

          {statusBadge && (
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider border shrink-0 ${statusBadge.cls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
              {statusBadge.text}
            </span>
          )}

          {syncError ? (
            <span className="hidden lg:inline text-[11px] text-rose-400 font-semibold truncate">
              {syncError}
            </span>
          ) : (
            <span className="hidden lg:inline text-[10px] text-slate-400 font-bold tracking-wider uppercase shrink-0">
              {numTeams} Teams &bull; {roundsCount} Rounds &bull;{' '}
              {draftType === 'linear'
                ? 'Linear'
                : Number(reversalRound) === 3
                ? 'Snake (3RR)'
                : 'Snake'}
            </span>
          )}
        </div>

        {/* Center: On The Clock Broadcast Pill */}
        {onTheClock ? (
          <div className="flex items-center gap-2.5 bg-slate-900/95 border border-amber-500/40 rounded-lg px-3 py-1 shadow">
            <div className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400">
                On Clock
              </span>
            </div>
            <div className="h-3.5 w-px bg-slate-700" />
            <span className="text-xs font-black text-white font-mono">
              {onTheClock.pickLabel}
            </span>
            <span className="text-xs md:text-sm font-extrabold text-amber-200 truncate max-w-[170px]">
              {onTheClock.teamName}
            </span>

            {upcomingQueue.length > 0 && (
              <div className="hidden xl:flex items-center gap-1.5 pl-2 border-l border-slate-800 text-[11px] text-slate-400">
                <span className="uppercase text-[9px] font-bold text-slate-500">
                  Deck:
                </span>
                {upcomingQueue.slice(0, 2).map((item) => (
                  <span
                    key={item.overall}
                    className="px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 font-semibold truncate max-w-[110px]"
                  >
                    {item.teamName}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="px-3 py-0.5 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold uppercase tracking-widest">
            Draft Complete
          </div>
        )}

        {/* Right: Per-Board Presenting Sponsor */}
        {(board?.sponsorLogoUrl || board?.sponsorName) ? (
          <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-0.5 shrink-0">
            <div className="text-right leading-none">
              <div className="text-[8px] uppercase tracking-widest text-slate-400 font-bold">
                {board.sponsorTagline || 'Presented By'}
              </div>
              {!board.sponsorLogoUrl && (
                <div className="text-[11px] font-extrabold text-white tracking-tight mt-0.5">
                  {board.sponsorName}
                </div>
              )}
            </div>
            {board.sponsorLogoUrl && (
              <img
                src={board.sponsorLogoUrl}
                alt={board.sponsorName || 'Sponsor'}
                className="h-[clamp(18px,2.8dvh,28px)] max-w-[125px] object-contain"
              />
            )}
          </div>
        ) : (
          <div className="w-4 hidden sm:block" />
        )}
      </header>

      {/* Main Draft Matrix */}
      <main className="flex-1 flex flex-col px-2 py-[4px] overflow-x-auto md:overflow-x-hidden">
        <div className="min-w-[860px] md:min-w-0 w-full flex flex-col">
          {/* Sticky Team Column Header Strip */}
          <div
            className="sticky z-20 grid bg-[#080c14] pb-[3px]"
            style={{
              top: 'var(--hdr-h)',
              height: 'var(--col-hdr-h)',
              gridTemplateColumns: gridColumnsTemplate,
              gap: 'var(--grid-gap)',
            }}
          >
            <div className="bg-[#0d1424] border border-slate-800 rounded-md flex items-center justify-center text-[9px] font-black uppercase text-slate-500">
              RND
            </div>

            {teamColumns.map((team) => {
              const isClockCol = onTheClock?.col === team.slot;
              return (
                <div
                  key={team.slot}
                  className={`rounded-md px-1.5 border flex flex-col items-center justify-center text-center leading-none overflow-hidden transition ${
                    isClockCol
                      ? 'bg-amber-500/15 border-amber-400/70 shadow-sm shadow-amber-500/10'
                      : 'bg-[#0f172a]/95 border-slate-800'
                  }`}
                >
                  <span className="text-[clamp(7px,0.85dvh,9px)] font-bold uppercase tracking-wider text-slate-400">
                    #{team.slot}
                  </span>
                  <span className="w-full text-[clamp(9px,1.2dvh,12px)] font-extrabold text-white truncate mt-[1px]">
                    {team.name}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Dynamic 10-Round-Minimum Rows Grid */}
          <div
            className="dno-rounds-grid grid"
            style={{
              gridTemplateColumns: gridColumnsTemplate,
              gap: 'var(--grid-gap)',
            }}
          >
            {Array.from({ length: roundsCount }, (_, rIdx) => {
              const round = rIdx + 1;
              const reversed = isRoundReversed(round, draftType, reversalRound);
              const isCurrentClockRound = onTheClock?.round === round;

              return [
                /* Round Marker */
                <div
                  key={`rnd-${round}`}
                  ref={isCurrentClockRound ? activeRoundRef : null}
                  className="bg-[#0d1424]/90 border border-slate-800/80 rounded-md flex flex-col items-center justify-center text-slate-400 font-black leading-none"
                >
                  <span className="text-[clamp(9px,1.15dvh,12px)]">R{round}</span>
                  <span className="text-[clamp(8px,0.95dvh,10px)] text-slate-500 mt-0.5">
                    {reversed ? '←' : '→'}
                  </span>
                </div>,

                /* Draft Slots in Round */
                ...Array.from({ length: numTeams }, (__, cIdx) => {
                  const col = cIdx + 1;
                  const pickInRound = reversed ? numTeams - col + 1 : col;
                  const overallPick = (round - 1) * numTeams + pickInRound;
                  const pickLabel = formatPickLabel(round, pickInRound);
                  const cellKey = `${round}-${col}`;
                  const pick = picksByCellKey[cellKey];
                  const isClockCell = onTheClock?.overall === overallPick;
                  const isLatestPick = latestPickOverall === overallPick;

                  /* Empty / Upcoming Slot */
                  if (!pick) {
                    return (
                      <div
                        key={cellKey}
                        className={`relative rounded-md border px-1.5 py-1 flex flex-col justify-between transition ${
                          isClockCell
                            ? 'bg-amber-500/10 border-amber-400 ring-1 ring-amber-400/50 animate-pulse'
                            : 'bg-slate-900/45 border-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[clamp(8px,1.0dvh,10px)] font-mono leading-none">
                          <span
                            className={
                              isClockCell
                                ? 'text-amber-300 font-bold'
                                : 'text-slate-600'
                            }
                          >
                            {pickLabel}
                          </span>
                          <span className="text-slate-700">
                            {reversed ? '←' : '→'}
                          </span>
                        </div>
                        {isClockCell && (
                          <div className="text-[clamp(8px,1.0dvh,10px)] font-black uppercase tracking-wider text-amber-300 text-center leading-none">
                            On Clock
                          </div>
                        )}
                      </div>
                    );
                  }

                  /* Drafted Player Card */
                  const posStyle =
                    POSITION_STYLES[pick.position] || POSITION_STYLES.DEFAULT;
                  const teamLogoUrl = getNflTeamLogoUrl(pick.team);
                  const headshotUrl = getSleeperHeadshotUrl(
                    pick.playerId,
                    pick.position,
                    false
                  );
                  const isDefense = pick.position === 'DEF';

                  return (
                    <div
                      key={cellKey}
                      className={`relative overflow-hidden rounded-md border transition ${posStyle.cardBg} ${
                        isLatestPick
                          ? `ring-2 ring-white shadow-lg ${posStyle.glow}`
                          : ''
                      }`}
                    >
                      {/* Subtle NFL Team Watermark Behind Right Side */}
                      {teamLogoUrl && (
                        <img
                          src={teamLogoUrl}
                          alt=""
                          aria-hidden="true"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="pointer-events-none select-none absolute -right-2 -bottom-2 h-[82%] aspect-square object-contain opacity-20 saturate-125"
                        />
                      )}

                      {/* LEFT ZONE: Pick Number Above Head + Frameless Floating Cutout */}
                      <div className="pointer-events-none select-none absolute inset-y-0 left-0 w-[41%]">
                        <div className="pt-[2px] text-center font-mono font-black text-[clamp(8px,1.05dvh,11px)] leading-none text-white/90 drop-shadow">
                          {pickLabel}
                        </div>

                        {headshotUrl && (
                          <img
                            src={headshotUrl}
                            alt=""
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className={`absolute left-1/2 -translate-x-1/2 object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)] ${
                              isDefense
                                ? 'bottom-[4%] h-[68%] w-[82%]'
                                : 'bottom-0 h-[79%] w-[98%] object-bottom'
                            }`}
                          />
                        )}
                      </div>

                      {/* RIGHT ZONE: Player Name + Position & Team */}
                      <div className="relative z-10 ml-[41%] h-full pr-1.5 flex flex-col justify-center min-w-0 leading-none">
                        <div className="text-[clamp(8px,1.02dvh,11px)] font-semibold text-white/85 truncate">
                          {pick.firstName}
                        </div>
                        <div className="text-[clamp(10px,1.38dvh,14.5px)] font-black text-white tracking-tight truncate mt-[1px]">
                          {pick.lastName}
                        </div>
                        <div className="mt-[2px] text-[clamp(7.5px,0.95dvh,10.5px)] font-extrabold uppercase tracking-wide text-white/80 truncate">
                          {pick.position || 'PLY'}
                          {pick.team ? ` • ${pick.team}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                }),
              ];
            })}
          </div>
        </div>
      </main>

      {/* Sleek Fixed Global Brand Corner Logo */}
      {(brandSettings?.brandLogoUrl || brandSettings?.brandName) && (
        <div
          className={`fixed ${cornerClass} z-30 pointer-events-none flex items-center gap-2 bg-[#090d16]/85 backdrop-blur-md border border-slate-700/80 rounded-xl px-2.5 py-1.5 shadow-2xl`}
        >
          {brandSettings.brandLogoUrl ? (
            <img
              src={brandSettings.brandLogoUrl}
              alt={brandSettings.brandName || 'Host Brand'}
              className="h-[clamp(20px,2.8dvh,32px)] max-w-[130px] object-contain"
            />
          ) : (
            <span className="text-[10px] font-black uppercase tracking-widest text-white">
              {brandSettings.brandName}
            </span>
          )}
        </div>
      )}
    </div>
  );
}