'use client';

import {
  POSITION_STYLES,
  getNflTeamLogoUrl,
  getSleeperHeadshotUrl,
} from './draftUtils';

export default function PickSpotlightModal({ spotlight }) {
  if (!spotlight) return null;

  const posStyle =
    POSITION_STYLES[spotlight.position] || POSITION_STYLES.DEFAULT;
  const teamLogo = getNflTeamLogoUrl(spotlight.team);
  const headshot = getSleeperHeadshotUrl(
    spotlight.playerId,
    spotlight.position,
    true
  );
  const isDefense = spotlight.position === 'DEF';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 pointer-events-none">
      <div
        className={`relative overflow-hidden w-full max-w-2xl rounded-3xl border-2 shadow-2xl ${posStyle.cardBg}`}
      >
        {/* Giant Subtle NFL Team Watermark Behind Right Side */}
        {teamLogo && (
          <img
            src={teamLogo}
            alt=""
            aria-hidden="true"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="pointer-events-none absolute -right-10 -bottom-10 w-64 h-64 object-contain opacity-20"
          />
        )}

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 items-stretch min-h-[260px]">
          {/* Left Column: Frameless Floating High-Res Player Cutout */}
          <div className="sm:col-span-5 relative flex flex-col justify-between pt-5 px-4">
            <div className="text-center sm:text-left pl-1 font-mono font-black text-xl md:text-2xl text-white/90 drop-shadow">
              {spotlight.pickLabel}
            </div>

            {headshot && (
              <img
                src={headshot}
                alt=""
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className={`mx-auto w-full object-contain drop-shadow-[0_16px_28px_rgba(0,0,0,0.75)] ${
                  isDefense
                    ? 'h-40 my-auto p-2'
                    : 'h-52 md:h-60 object-bottom mt-auto'
                }`}
              />
            )}
          </div>

          {/* Right Column: Pick Details */}
          <div className="sm:col-span-7 p-6 md:p-8 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-black uppercase tracking-widest">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                The Pick Is In!
              </span>
              <span className="text-xs font-mono font-bold text-white/75">
                Overall #{spotlight.overall}
              </span>
            </div>

            <div className="my-5">
              <div className="text-xl md:text-2xl font-bold text-slate-200 leading-tight">
                {spotlight.firstName}
              </div>
              <div className="text-3xl md:text-5xl font-black text-white uppercase tracking-tight truncate leading-none mt-0.5">
                {spotlight.lastName}
              </div>

              <div className="flex items-center gap-2.5 mt-3">
                <span
                  className={`px-2.5 py-0.5 rounded-md text-xs font-black uppercase ${posStyle.badge}`}
                >
                  {spotlight.position}
                </span>
                {spotlight.team && (
                  <span className="text-sm font-extrabold text-white/85 tracking-wider">
                    {spotlight.team}
                  </span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-white/15 text-xs md:text-sm text-slate-200">
              Selected by <strong className="text-white">{spotlight.teamName}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}