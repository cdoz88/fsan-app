'use client';

import { Upload } from 'lucide-react';

export default function GlobalBrandPanel({
  brandSettings,
  uploadingKey,
  onSaveBrand,
  onUploadLogo,
}) {
  return (
    <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-lg font-black uppercase tracking-wide text-white">
          Global Host Brand & TV Display Defaults
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Shared across every venue, countdown curtain, and draft board.
        </p>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-300 mb-1.5">
          Global Corner Brand Logo URL
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={brandSettings.brandLogoUrl || ''}
            onChange={(e) => onSaveBrand({ brandLogoUrl: e.target.value })}
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-sm text-white"
          />
          <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
            <Upload className="w-4 h-4" />
            {uploadingKey === 'global-brand' ? 'Uploading...' : 'Upload Logo'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) =>
                onUploadLogo(e.target.files?.[0], 'global-brand', (url) =>
                  onSaveBrand({ brandLogoUrl: url })
                )
              }
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">
            Corner Logo Position
          </label>
          <select
            value={brandSettings.cornerPosition || 'bottom-right'}
            onChange={(e) => onSaveBrand({ cornerPosition: e.target.value })}
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            <option value="bottom-right">Bottom Right Corner</option>
            <option value="bottom-left">Bottom Left Corner</option>
            <option value="top-left">Top Left (Under Header)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">
            Landscape Vertical Fit Target
          </label>
          <select
            value={brandSettings.cardDensity || 'comfortable'}
            onChange={(e) => onSaveBrand({ cardDensity: e.target.value })}
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            <option value="comfortable">
              10 Rounds Always Visible on Screen (Event Standard)
            </option>
            <option value="compact">
              Up to 15 Rounds Visible on Screen (Compact)
            </option>
          </select>
        </div>
      </div>

      <label className="flex items-center justify-between p-4 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
        <div>
          <div className="text-sm font-bold text-white">
            Play Broadcast Chime on New Picks
          </div>
          <div className="text-xs text-slate-400">
            Plays a 3-note chime when &ldquo;The Pick Is In!&rdquo; spotlight
            appears.
          </div>
        </div>
        <input
          type="checkbox"
          checked={Boolean(brandSettings.soundEnabled)}
          onChange={(e) => onSaveBrand({ soundEnabled: e.target.checked })}
          className="w-5 h-5 accent-amber-400"
        />
      </label>
    </section>
  );
}