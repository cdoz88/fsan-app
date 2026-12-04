'use client';

import { useState } from 'react';
import { Upload } from 'lucide-react';

function formatCountdownMini(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function VenueCurtainTab({
  activeLocation,
  activeBoard,
  brandSettings,
  nowMs,
  uploadingKey,
  onUpdateLocation,
  onUploadLogo,
}) {
  const [customRevealDateTime, setCustomRevealDateTime] = useState('');

  const remainingSeconds = activeLocation?.revealAt
    ? Math.max(0, Math.ceil((activeLocation.revealAt - nowMs) / 1000))
    : 0;

  const handleScheduleExactTime = () => {
    if (!customRevealDateTime) return;
    const ts = new Date(customRevealDateTime).getTime();
    if (isNaN(ts)) return;
    onUpdateLocation(activeLocation.id, {
      countdownEnabled: true,
      holdBeforeCountdown: false,
      revealAt: ts,
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <section className="xl:col-span-7 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-black uppercase tracking-wide text-white">
            Pre-Draft Welcome & Countdown Settings
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Displayed across all TVs in {activeLocation.name} whenever Hold
            Welcome or a Countdown is active.
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">
            Welcome Headline
          </label>
          <input
            type="text"
            value={activeLocation.welcomeHeadline || ''}
            onChange={(e) =>
              onUpdateLocation(activeLocation.id, {
                welcomeHeadline: e.target.value,
              })
            }
            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">
            Welcome Subheadline
          </label>
          <input
            type="text"
            value={activeLocation.welcomeSubheadline || ''}
            onChange={(e) =>
              onUpdateLocation(activeLocation.id, {
                welcomeSubheadline: e.target.value,
              })
            }
            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">
            Venue-Wide Countdown Sponsor Logo (Optional)
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={activeLocation.locationSponsorLogoUrl || ''}
              onChange={(e) =>
                onUpdateLocation(activeLocation.id, {
                  locationSponsorLogoUrl: e.target.value,
                })
              }
              placeholder="Leave blank to auto-display each TV's assigned board sponsor logo"
              className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              {uploadingKey === 'loc-sponsor'
                ? 'Uploading...'
                : 'Upload Sponsor'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  onUploadLogo(e.target.files?.[0], 'loc-sponsor', (url) =>
                    onUpdateLocation(activeLocation.id, {
                      locationSponsorLogoUrl: url,
                    })
                  )
                }
              />
            </label>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 space-y-2">
          <label className="block text-xs font-bold text-slate-300">
            Schedule Exact Reveal Date & Time
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="datetime-local"
              value={customRevealDateTime}
              onChange={(e) => setCustomRevealDateTime(e.target.value)}
              style={{ colorScheme: 'dark' }}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleScheduleExactTime}
              className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider"
            >
              Schedule Auto-Reveal
            </button>
          </div>
        </div>
      </section>

      {/* Live 16:9 Curtain Miniature Preview */}
      <section className="xl:col-span-5 space-y-2">
        <div className="text-xs font-black uppercase tracking-wider text-slate-400">
          Live 16:9 Curtain Preview
        </div>
        <div
          className="aspect-video w-full rounded-2xl border border-slate-700 bg-[#060911] p-6 flex flex-col items-center justify-center text-center relative overflow-hidden shadow-2xl"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(245, 158, 11, 0.2), rgba(6, 9, 17, 1) 75%)',
          }}
        >
          <div className="flex items-center justify-center gap-5 mb-4">
            <img
              src={
                brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp'
              }
              alt="DNO"
              className="h-10 object-contain"
            />
            {(activeLocation.locationSponsorLogoUrl ||
              activeBoard?.sponsorLogoUrl) && (
              <>
                <div className="h-8 w-px bg-slate-700" />
                <img
                  src={
                    activeLocation.locationSponsorLogoUrl ||
                    activeBoard?.sponsorLogoUrl
                  }
                  alt="Sponsor"
                  className="h-9 max-w-[110px] object-contain"
                />
              </>
            )}
          </div>

          <div className="text-sm font-black uppercase text-white tracking-tight">
            {activeLocation.welcomeHeadline || 'Welcome to Draft Night Out'}
          </div>
          <div className="text-[10px] text-slate-300 mt-1 max-w-xs line-clamp-2">
            {activeLocation.welcomeSubheadline}
          </div>

          <div className="mt-4 px-5 py-2.5 rounded-xl bg-slate-900/90 border border-amber-400/50 font-mono text-2xl font-black text-amber-300">
            {activeLocation.holdBeforeCountdown
              ? 'UNLOCKING SOON'
              : remainingSeconds > 0
              ? formatCountdownMini(remainingSeconds)
              : '05:00'}
          </div>
        </div>
      </section>
    </div>
  );
}