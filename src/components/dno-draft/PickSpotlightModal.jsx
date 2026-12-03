'use client';

import {
  POSITION_STYLES,
  getNflTeamLogoUrl,
  getSleeperHeadshotUrl,
} from './draftUtils';

export default function PickSpotlightModal({ spotlight, onDismiss }) {
  if (!spotlight) return null;

  const posStyle =
    POSITION_STYLES[spotlight.position] || POSITION_STYLES.DEFAULT;
  const teamLogo = getNflTeamLogoUrl(spotlight.team);
  const headshot = getSleeperHeadshotUrl(spotlight.playerId, spotlight.position);

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 cursor-pointer animate-fadeIn"
    >
      <div
        className={`relative overflow-hidden w-full max-w-xl rounded-3xl border-2 p-6 md:p-8 shadow-2xl ${posStyle.cardBg}`}
      >
        {/* Giant NFL Team Watermark */}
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

        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-black uppercase tracking-widest">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              The Pick Is In!
            </span>
            <span className="text-lg font-mono font-black text-white/90">
              Pick {spotlight.pickLabel} (#{spotlight.overall})
            </span>
          </div>

          <div className="mt-6 flex items-center gap-5">
            {headshot && (
              <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl bg-slate-950/70 border border-white/20 overflow-hidden shrink-0 flex items-center justify-center">
                <img
                  src={headshot}
                  alt={`${spotlight.firstName} ${spotlight.lastName}`}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className={`px-2.5 py-0.5 rounded-md text-xs font-black uppercase ${posStyle.badge}`}
                >
                  {spotlight.position}
                </span>
                {spotlight.team && (
                  <span className="text-sm font-extrabold text-white/85 tracking-wide">
                    {spotlight.team}
                  </span>
                )}
              </div>
              <div className="text-xl md:text-2xl font-bold text-slate-200 leading-tight">
                {spotlight.firstName}
              </div>
              <div className="text-3xl md:text-5xl font-black text-white uppercase tracking-tight truncate">
                {spotlight.lastName}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 flex items-center justify-between text-xs md:text-sm text-slate-200">
            <span>
              Drafted by <strong className="text-white">{spotlight.teamName}</strong>
            </span>
            <span className="text-white/60 text-xs">Click anywhere to dismiss</span>
          </div>
        </div>
      </div>
    </div>
  );
}