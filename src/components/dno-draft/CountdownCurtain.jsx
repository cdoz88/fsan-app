'use client';

function formatRemainingMs(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CountdownCurtain({
  location,
  board,
  brandSettings,
  nowMs,
}) {
  const dnoLogo =
    brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp';

  // Prefer Location sponsor logo if set; otherwise automatically show the assigned Board's sponsor logo
  const sponsorLogo =
    location?.locationSponsorLogoUrl || board?.sponsorLogoUrl || '';
  const sponsorName =
    location?.locationSponsorName || board?.sponsorName || '';

  const remainingMs = Math.max(0, (location?.revealAt || 0) - nowMs);
  const isFinalTenSeconds =
    !location?.holdBeforeCountdown && remainingMs > 0 && remainingMs <= 10000;

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center bg-[#060911] text-white overflow-hidden p-8 select-none cursor-none">
      {/* Stadium Radial Glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(245, 158, 11, 0.22), rgba(14, 165, 233, 0.08) 45%, rgba(6, 9, 17, 1) 80%)',
        }}
      />

      <div className="relative z-10 max-w-5xl w-full flex flex-col items-center text-center space-y-10">
        {/* Dual Logo Lockup: DNO + Sponsor */}
        <div className="flex flex-wrap items-center justify-center gap-8 md:gap-12">
          {dnoLogo && (
            <img
              src={dnoLogo}
              alt={brandSettings?.brandName || 'Draft Night Out'}
              className="h-20 md:h-28 max-w-[280px] object-contain drop-shadow-2xl"
            />
          )}

          {(sponsorLogo || sponsorName) && (
            <>
              <div className="h-16 w-px bg-slate-700/80 hidden sm:block" />
              <div className="flex flex-col items-center">
                <span className="text-[11px] font-black uppercase tracking-[0.25em] text-amber-400 mb-2">
                  {board?.sponsorTagline || 'Presented By'}
                </span>
                {sponsorLogo ? (
                  <img
                    src={sponsorLogo}
                    alt={sponsorName || 'Sponsor'}
                    className="h-16 md:h-24 max-w-[280px] object-contain drop-shadow-2xl"
                  />
                ) : (
                  <span className="text-2xl md:text-3xl font-black tracking-tight text-white">
                    {sponsorName}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Welcome Headline */}
        <div className="space-y-3 max-w-3xl">
          <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight text-white">
            {location?.welcomeHeadline || 'Welcome to Draft Night Out'}
          </h1>
          {location?.welcomeSubheadline && (
            <p className="text-base md:text-xl text-slate-300 font-medium">
              {location.welcomeSubheadline}
            </p>
          )}
        </div>

        {/* Countdown Display or Pre-Timer Hold Badge */}
        {location?.holdBeforeCountdown ? (
          <div className="px-10 py-6 rounded-3xl bg-slate-900/90 border-2 border-amber-400/50 shadow-2xl">
            <div className="flex items-center justify-center gap-3 text-amber-400 font-black uppercase tracking-[0.25em] text-lg md:text-2xl">
              <span className="w-3 h-3 rounded-full bg-amber-400 animate-ping" />
              Draft Boards Unlocking Soon
            </div>
          </div>
        ) : (
          <div
            className={`px-12 py-8 rounded-3xl border-2 shadow-2xl transition-transform duration-300 ${
              isFinalTenSeconds
                ? 'bg-amber-500/15 border-amber-400 scale-105 shadow-amber-500/25'
                : 'bg-slate-900/85 border-slate-700/80'
            }`}
          >
            <div className="text-xs md:text-sm font-black uppercase tracking-[0.3em] text-slate-400 mb-2">
              Draft Boards Reveal In
            </div>
            <div
              className={`font-mono font-black tracking-wider leading-none ${
                isFinalTenSeconds
                  ? 'text-7xl md:text-9xl text-amber-300 animate-pulse'
                  : 'text-6xl md:text-8xl text-white'
              }`}
            >
              {formatRemainingMs(remainingMs)}
            </div>
          </div>
        )}

        {/* Assigned League Footer Pill */}
        {board?.title && (
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-slate-900/90 border border-slate-800 text-xs md:text-sm text-slate-300 font-bold uppercase tracking-widest">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Assigned War Room: <span className="text-white">{board.title}</span>
          </div>
        )}
      </div>
    </div>
  );
}