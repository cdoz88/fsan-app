"use client";
import React from 'react';
import { Save, Loader2, RotateCcw } from 'lucide-react';
import { DEFAULT_CHARITY_CONTENT, getSafeImagePreviewUrl } from './adminDefaults';

export default function CharityCmsSection({
  charityForm,
  setCharityForm,
  bioTextJoined,
  setBioTextJoined,
  isSaving,
  setIsSaving,
  showToast,
  clearStatusBanner,
}) {
  const handleSaveCharity = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    clearStatusBanner();

    const parsedParagraphs = bioTextJoined
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    const payloadCharity = {
      ...charityForm,
      goal_amount: Math.max(1, Number(charityForm.goal_amount) || 1000),
      bio_paragraphs:
        parsedParagraphs.length > 0 ? parsedParagraphs : DEFAULT_CHARITY_CONTENT.bio_paragraphs,
    };

    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_save_site_content',
          section: 'charity',
          charity: payloadCharity,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || json?.message || 'Failed to save charity settings.');
      }
      setCharityForm(payloadCharity);
      showToast('success', 'Charity Tab & Donation Modal updated live!');
    } catch (err) {
      showToast('error', err.message || 'Unable to save charity settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const safeLogoPreview = getSafeImagePreviewUrl(charityForm.logo_url);

  return (
    <form onSubmit={handleSaveCharity} className="space-y-6">
      <div className="bg-[#111] border border-gray-800 rounded-3xl p-6 md:p-8 space-y-6 shadow-inner">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-800 pb-4">
          <div>
            <h4 className="text-lg font-black text-white uppercase italic tracking-wide">
              Featured Charity &amp; Fundraiser Field
            </h4>
            <p className="text-xs text-gray-500">
              Controls the Charity Tab, Endzone Goal, Donation Modal, and Stripe receipt label.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Reset form fields back to the default Mission 22 template? (Click Save afterwards to publish.)'
                )
              ) {
                setCharityForm(DEFAULT_CHARITY_CONTENT);
                setBioTextJoined(DEFAULT_CHARITY_CONTENT.bio_paragraphs.join('\n\n'));
              }
            }}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-gray-400 hover:text-white px-3 py-2 rounded-xl bg-[#181818] border border-gray-800"
          >
            <RotateCcw size={13} /> Load Mission 22 Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Charity Organization Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={charityForm.org_name}
              onChange={(e) => {
                const nextName = e.target.value;
                setCharityForm((prev) => ({
                  ...prev,
                  org_name: nextName,
                  modal_heading: `Support ${nextName}`,
                }));
              }}
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Endzone Fundraising Goal ($)
            </label>
            <input
              type="number"
              required
              min={100}
              max={1000000}
              step={50}
              value={charityForm.goal_amount}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, goal_amount: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Fundraiser Card Heading
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={charityForm.fundraiser_title}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, fundraiser_title: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Fundraiser Card Subtitle
            </label>
            <input
              type="text"
              required
              maxLength={220}
              value={charityForm.fundraiser_subtitle}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, fundraiser_subtitle: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Top Intro Callout Label
            </label>
            <input
              type="text"
              maxLength={80}
              value={charityForm.banner_label}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, banner_label: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Wall of Fame Subtitle
            </label>
            <input
              type="text"
              maxLength={220}
              value={charityForm.wall_subtitle}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, wall_subtitle: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Top Intro Callout Description
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={charityForm.banner_text}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, banner_text: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-gray-800 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Donation Modal Title
            </label>
            <input
              type="text"
              required
              maxLength={90}
              value={charityForm.modal_heading}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, modal_heading: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Donation Modal Subtitle
            </label>
            <input
              type="text"
              required
              maxLength={240}
              value={charityForm.modal_description}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, modal_description: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-gray-800 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            <div className="md:col-span-2 space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
                  Charity Logo URL (Paste from WordPress Media Library)
                </label>
                <input
                  type="url"
                  required
                  value={charityForm.logo_url}
                  onChange={(e) =>
                    setCharityForm((prev) => ({ ...prev, logo_url: e.target.value }))
                  }
                  className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-xs font-mono text-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
                    Charity Website Link
                  </label>
                  <input
                    type="url"
                    required
                    value={charityForm.website_url}
                    onChange={(e) =>
                      setCharityForm((prev) => ({ ...prev, website_url: e.target.value }))
                    }
                    className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-xs font-mono text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
                    External Button Text
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={charityForm.button_label}
                    onChange={(e) =>
                      setCharityForm((prev) => ({ ...prev, button_label: e.target.value }))
                    }
                    className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4 flex flex-col items-center justify-center min-h-[140px]">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2">
                Logo Preview
              </span>
              {safeLogoPreview ? (
                <img
                  src={safeLogoPreview}
                  alt="Charity Logo Preview"
                  className="max-h-24 w-auto object-contain"
                />
              ) : (
                <span className="text-xs text-gray-600">No valid logo URL</span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Opening Bold Lead-In Sentence (Optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={charityForm.bio_lead_bold}
              onChange={(e) =>
                setCharityForm((prev) => ({ ...prev, bio_lead_bold: e.target.value }))
              }
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              About the Charity Paragraphs (Separate each paragraph with a blank line)
            </label>
            <textarea
              rows={10}
              required
              value={bioTextJoined}
              onChange={(e) => setBioTextJoined(e.target.value)}
              className="w-full bg-[#151515] border border-gray-800 focus:border-emerald-500 rounded-2xl px-4 py-3 text-sm text-gray-200 leading-relaxed focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-gray-800 flex items-center justify-end gap-4">
          <button
            type="submit"
            disabled={isSaving}
            className="px-8 py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black uppercase tracking-widest text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Save &amp; Publish Charity Tab
          </button>
        </div>
      </div>
    </form>
  );
}