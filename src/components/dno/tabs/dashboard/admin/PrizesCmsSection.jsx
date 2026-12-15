"use client";
import React from 'react';
import {
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_PRIZES_CONTENT, getSafeImagePreviewUrl } from './adminDefaults';

export default function PrizesCmsSection({
  prizesForm,
  setPrizesForm,
  isSaving,
  setIsSaving,
  showToast,
  clearStatusBanner,
}) {
  const handleAddPrizeCard = () => {
    const nextIndex = prizesForm.cards.length + 1;
    const newCard = {
      id: `prize-${Date.now()}`,
      anchor_id: '',
      title: `New Prize Tier #${nextIndex}`,
      description: 'Describe how managers win this prize and what they take home.',
      image_url: '/images/dno/mini-belt.png',
      badge_text: '1 Winner',
      theme: 'blue',
      icon: 'trophy',
      badge_icon: 'star',
      layout: nextIndex % 2 === 0 ? 'image-right' : 'image-left',
    };
    setPrizesForm((prev) => ({
      ...prev,
      cards: [...prev.cards, newCard],
    }));
  };

  const handleUpdateCard = (index, field, value) => {
    setPrizesForm((prev) => {
      const nextCards = [...prev.cards];
      nextCards[index] = { ...nextCards[index], [field]: value };
      return { ...prev, cards: nextCards };
    });
  };

  const handleMoveCard = (index, direction) => {
    setPrizesForm((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.cards.length) return prev;
      const nextCards = [...prev.cards];
      const temp = nextCards[index];
      nextCards[index] = nextCards[targetIndex];
      nextCards[targetIndex] = temp;
      return { ...prev, cards: nextCards };
    });
  };

  const handleRemoveCard = (index) => {
    if (prizesForm.cards.length <= 1) {
      alert('At least one prize card is required on the Prizes tab.');
      return;
    }
    setPrizesForm((prev) => ({
      ...prev,
      cards: prev.cards.filter((_, i) => i !== index),
    }));
  };

  const handleUpdatePill = (pillIdx, field, value) => {
    setPrizesForm((prev) => {
      const nextPills = [...(prev.perks_banner.pills || [])];
      nextPills[pillIdx] = { ...nextPills[pillIdx], [field]: value };
      return {
        ...prev,
        perks_banner: { ...prev.perks_banner, pills: nextPills },
      };
    });
  };

  const handleAddPill = () => {
    setPrizesForm((prev) => ({
      ...prev,
      perks_banner: {
        ...prev.perks_banner,
        pills: [
          ...(prev.perks_banner.pills || []),
          { label: '🎁 Bonus Perk', value: '($10.00)', accent: 'cyan' },
        ],
      },
    }));
  };

  const handleRemovePill = (pillIdx) => {
    setPrizesForm((prev) => ({
      ...prev,
      perks_banner: {
        ...prev.perks_banner,
        pills: (prev.perks_banner.pills || []).filter((_, i) => i !== pillIdx),
      },
    }));
  };

  const handleSavePrizes = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    clearStatusBanner();

    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_save_site_content',
          section: 'prizes',
          prizes: prizesForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || json?.message || 'Failed to save prizes.');
      }
      showToast('success', 'Prizes Tab updated live!');
    } catch (err) {
      showToast('error', err.message || 'Unable to save prizes settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSavePrizes} className="space-y-6">
      <div className="bg-[#111] border border-gray-800 rounded-3xl p-6 md:p-8 space-y-5 shadow-inner">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-800 pb-4">
          <div>
            <h4 className="text-lg font-black text-white uppercase italic tracking-wide flex items-center gap-2">
              <Sparkles size={18} className="text-[#f5a623]" /> Instant Perks Top Banner
            </h4>
            <p className="text-xs text-gray-500">
              Controls the bonus value banner at the top of the Prizes Tab.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer bg-[#181818] px-4 py-2 rounded-xl border border-gray-800">
            <input
              type="checkbox"
              checked={Boolean(prizesForm.perks_banner.enabled)}
              onChange={(e) =>
                setPrizesForm((prev) => ({
                  ...prev,
                  perks_banner: { ...prev.perks_banner, enabled: e.target.checked },
                }))
              }
              className="rounded border-gray-700 bg-[#111] text-[#1b75bb]"
            />
            <span className="text-xs font-black uppercase tracking-wider text-white">
              Show Banner
            </span>
          </label>
        </div>

        {prizesForm.perks_banner.enabled && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                  Small Gold Badge Text
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={prizesForm.perks_banner.badge_text}
                  onChange={(e) =>
                    setPrizesForm((prev) => ({
                      ...prev,
                      perks_banner: { ...prev.perks_banner, badge_text: e.target.value },
                    }))
                  }
                  className="w-full bg-[#151515] border border-gray-800 rounded-xl px-4 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-[#1b75bb]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                  Banner Headline
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={prizesForm.perks_banner.title}
                  onChange={(e) =>
                    setPrizesForm((prev) => ({
                      ...prev,
                      perks_banner: { ...prev.perks_banner, title: e.target.value },
                    }))
                  }
                  className="w-full bg-[#151515] border border-gray-800 rounded-xl px-4 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#1b75bb]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                Banner Description
              </label>
              <textarea
                rows={2}
                maxLength={450}
                value={prizesForm.perks_banner.description}
                onChange={(e) =>
                  setPrizesForm((prev) => ({
                    ...prev,
                    perks_banner: { ...prev.perks_banner, description: e.target.value },
                  }))
                }
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#1b75bb]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400">
                  Right-Side Value Pills
                </label>
                <button
                  type="button"
                  onClick={handleAddPill}
                  className="text-[10px] font-black uppercase tracking-widest text-[#27d7ff] hover:text-white flex items-center gap-1"
                >
                  <Plus size={12} /> Add Pill
                </button>
              </div>
              {(prizesForm.perks_banner.pills || []).map((pill, pIdx) => (
                <div key={pIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    maxLength={60}
                    value={pill.label}
                    onChange={(e) => handleUpdatePill(pIdx, 'label', e.target.value)}
                    placeholder="⚡ 1 Mo. Pro+ Access"
                    className="sm:col-span-6 bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  />
                  <input
                    type="text"
                    maxLength={30}
                    value={pill.value}
                    onChange={(e) => handleUpdatePill(pIdx, 'value', e.target.value)}
                    placeholder="($7.99)"
                    className="sm:col-span-3 bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  />
                  <select
                    value={pill.accent || 'cyan'}
                    onChange={(e) => handleUpdatePill(pIdx, 'accent', e.target.value)}
                    className="sm:col-span-2 bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  >
                    <option value="cyan">Cyan</option>
                    <option value="red">Red</option>
                    <option value="gold">Gold</option>
                    <option value="emerald">Green</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRemovePill(pIdx)}
                    className="sm:col-span-1 p-2 text-red-400 hover:text-red-300 flex justify-center"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-lg font-black text-white uppercase italic tracking-wide">
            Prize Showcase Cards ({prizesForm.cards.length})
          </h4>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Reset prize cards back to the default 2026 DNO prizes? (Click Save afterwards to publish.)'
                  )
                ) {
                  setPrizesForm(DEFAULT_PRIZES_CONTENT);
                }
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-gray-400 hover:text-white px-3 py-2.5 rounded-xl bg-[#111] border border-gray-800"
            >
              <RotateCcw size={13} /> Reset Defaults
            </button>
            <button
              type="button"
              onClick={handleAddPrizeCard}
              className="px-4 py-2.5 rounded-xl bg-[#1b75bb] hover:bg-blue-600 text-white text-xs font-black uppercase tracking-widest flex items-center gap-1.5 shadow-md"
            >
              <Plus size={15} /> Add Prize Card
            </button>
          </div>
        </div>

        {prizesForm.cards.map((card, index) => {
          const safePrizePreview = getSafeImagePreviewUrl(card.image_url);
          return (
            <div
              key={card.id || index}
              className="bg-[#111] border border-gray-800 rounded-3xl p-6 space-y-5 shadow-inner"
            >
              <div className="flex items-center justify-between border-b border-gray-800 pb-3">
                <span className="text-xs font-black uppercase tracking-widest text-[#1b75bb]">
                  Prize Card #{index + 1} — {card.title || 'Untitled'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMoveCard(index, -1)}
                    className="p-2 rounded-lg bg-[#181818] border border-gray-800 text-gray-400 hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={index === prizesForm.cards.length - 1}
                    onClick={() => handleMoveCard(index, 1)}
                    className="p-2 rounded-lg bg-[#181818] border border-gray-800 text-gray-400 hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveCard(index)}
                    className="p-2 rounded-lg bg-red-950/30 border border-red-900/40 text-red-400 hover:text-red-300 ml-2"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
                <div className="md:col-span-2 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                        Prize Title
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={card.title}
                        onChange={(e) => handleUpdateCard(index, 'title', e.target.value)}
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                        Winner Pill Text
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={card.badge_text}
                        onChange={(e) => handleUpdateCard(index, 'badge_text', e.target.value)}
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                      Prize Description
                    </label>
                    <textarea
                      rows={3}
                      required
                      maxLength={600}
                      value={card.description}
                      onChange={(e) => handleUpdateCard(index, 'description', e.target.value)}
                      className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-gray-200"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                      Image URL (WordPress Media URL or /images/dno/...)
                    </label>
                    <input
                      type="text"
                      required
                      value={card.image_url}
                      onChange={(e) => handleUpdateCard(index, 'image_url', e.target.value)}
                      className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                        Color Theme
                      </label>
                      <select
                        value={card.theme || 'blue'}
                        onChange={(e) => handleUpdateCard(index, 'theme', e.target.value)}
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                      >
                        <option value="blue">Blue</option>
                        <option value="gold">Championship Gold</option>
                        <option value="purple">Grand Prize Purple</option>
                        <option value="emerald">Emerald Green</option>
                        <option value="red">Crimson Red</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                        Image Alignment
                      </label>
                      <select
                        value={card.layout || 'image-left'}
                        onChange={(e) => handleUpdateCard(index, 'layout', e.target.value)}
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                      >
                        <option value="image-left">Image Left</option>
                        <option value="image-right">Image Right</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                        Card Icon
                      </label>
                      <select
                        value={card.icon || 'medal'}
                        onChange={(e) => handleUpdateCard(index, 'icon', e.target.value)}
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                      >
                        <option value="medal">Medal</option>
                        <option value="crown">Crown</option>
                        <option value="gift">Gift Box</option>
                        <option value="trophy">Trophy</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                        Scroll Anchor ID
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={card.anchor_id || ''}
                        onChange={(e) => handleUpdateCard(index, 'anchor_id', e.target.value)}
                        placeholder="e.g. grand-prize"
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4 flex flex-col items-center justify-center min-h-[180px]">
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-3">
                    Prize Preview
                  </span>
                  {safePrizePreview ? (
                    <img
                      src={safePrizePreview}
                      alt={card.title}
                      className="max-h-36 w-auto object-contain drop-shadow-xl"
                    />
                  ) : (
                    <span className="text-xs text-gray-600">No valid image URL</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-2 flex items-center justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="px-8 py-4 rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] text-white font-black uppercase tracking-widest text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
        >
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Save &amp; Publish Prizes Tab
        </button>
      </div>
    </form>
  );
}