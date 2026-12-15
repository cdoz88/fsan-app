"use client";
import React from 'react';
import { Save, Plus, Trash2, Loader2 } from 'lucide-react';

export default function RaffleBundlesSection({
  raffleBundlesForm,
  setRaffleBundlesForm,
  setSelectedBundleId,
  isSaving,
  setIsSaving,
  showToast,
  clearStatusBanner,
}) {
  const handleAddRaffleBundle = () => {
    setRaffleBundlesForm((prev) => [
      ...prev,
      {
        id: `raffle-${Date.now()}`,
        tickets: 25,
        price: 75,
        label: '25-Ticket VIP Bundle',
      },
    ]);
  };

  const handleUpdateRaffleBundle = (idx, field, value) => {
    setRaffleBundlesForm((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleRemoveRaffleBundle = (idx) => {
    if (raffleBundlesForm.length <= 1) {
      alert('Keep at least one raffle bundle tier.');
      return;
    }
    setRaffleBundlesForm((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveRaffleBundles = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    clearStatusBanner();

    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_save_site_content',
          section: 'raffle_bundles',
          raffle_bundles: raffleBundlesForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || json?.message || 'Failed to save raffle bundles.');
      }
      if (Array.isArray(json?.data?.raffle_bundles)) {
        setRaffleBundlesForm(json.data.raffle_bundles);
        setSelectedBundleId((prev) =>
          json.data.raffle_bundles.some((b) => String(b.id) === String(prev))
            ? prev
            : json.data.raffle_bundles[0]?.id || ''
        );
      }
      showToast('success', 'Raffle ticket bundles updated!');
    } catch (err) {
      showToast('error', err.message || 'Unable to save raffle bundles.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveRaffleBundles}
      className="bg-[#111] border border-gray-800 rounded-3xl p-6 md:p-8 space-y-5 shadow-inner"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800 pb-4">
        <div>
          <h4 className="text-lg font-black text-white uppercase italic tracking-wide">
            Door Raffle Ticket Bundles
          </h4>
          <p className="text-xs text-gray-500">
            Configure discounted raffle bundles shown when tapping &ldquo;Buy Raffle Tickets&rdquo;
            during check-in.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAddRaffleBundle}
          className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black uppercase tracking-widest flex items-center gap-1.5"
        >
          <Plus size={14} /> Add Bundle Tier
        </button>
      </div>

      <div className="space-y-3">
        {raffleBundlesForm.map((b, idx) => (
          <div
            key={b.id || idx}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-[#151515] border border-gray-800 p-4 rounded-2xl"
          >
            <div className="sm:col-span-5">
              <label className="block text-[9px] font-black uppercase tracking-widest text-gray-500 mb-1">
                Bundle Name
              </label>
              <input
                type="text"
                required
                value={b.label}
                onChange={(e) => handleUpdateRaffleBundle(idx, 'label', e.target.value)}
                className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[9px] font-black uppercase tracking-widest text-gray-500 mb-1">
                Ticket Count
              </label>
              <input
                type="number"
                required
                min={1}
                max={1000}
                value={b.tickets}
                onChange={(e) =>
                  handleUpdateRaffleBundle(
                    idx,
                    'tickets',
                    Math.max(1, parseInt(e.target.value, 10) || 1)
                  )
                }
                className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[9px] font-black uppercase tracking-widest text-gray-500 mb-1">
                Bundle Price ($)
              </label>
              <input
                type="number"
                required
                min={1}
                step={0.5}
                value={b.price}
                onChange={(e) => handleUpdateRaffleBundle(idx, 'price', e.target.value)}
                className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-[#f5a623]"
              />
            </div>
            <div className="sm:col-span-1 flex justify-end pt-4 sm:pt-0">
              <button
                type="button"
                onClick={() => handleRemoveRaffleBundle(idx)}
                className="p-2 text-red-400 hover:text-red-300"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="pt-3 border-t border-gray-800 flex justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="px-8 py-4 rounded-xl bg-gradient-to-r from-[#f5a623] to-[#c30b16] text-white font-black uppercase tracking-widest text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
        >
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Save Raffle Bundles
        </button>
      </div>
    </form>
  );
}