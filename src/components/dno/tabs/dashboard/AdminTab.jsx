"use client";
import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  HeartHandshake,
  Trophy,
  MapPin,
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

const DEFAULT_CHARITY_CONTENT = {
  org_name: 'Mission 22',
  goal_amount: 1000,
  banner_label: 'Playing for a Purpose',
  banner_text:
    "Draft Night Out isn't just about winning a championship—it's about giving back. A portion of every draft entry will be directly donated to Mission 22 to support Veterans and their families.",
  fundraiser_title: 'Mission 22 Fundraiser',
  fundraiser_subtitle:
    'Help us march down the field to reach our $1,000 goal! Every dollar goes directly to supporting Veterans.',
  wall_subtitle:
    'A huge thank you to the managers and sponsors who went above and beyond with an extra donation to Mission 22!',
  modal_heading: 'Support Mission 22',
  modal_description:
    '100% of this donation goes directly to supporting Veterans and their families.',
  logo_url: 'https://admin.fsan.com/wp-content/uploads/2026/04/Mission-22-Logo.webp',
  website_url: 'https://mission22.com/',
  button_label: 'Visit Mission 22',
  bio_lead_bold: 'At Mission 22, our commitment could not be more personal.',
  bio_paragraphs: [
    'Mission 22 was founded by Veterans. Most of our staff are Veterans, spouses of Veterans, or have immediate family members who have served in the US military.',
    'We provide extensive, personalized support and resources to help Veterans and their families thrive. Mission 22’s programs for Veterans and military spouses offer everything from biometric monitoring of stress, sleep, and activity levels; to meditation and coaching; to exercise programs and a wellness supplement regimen; to books and learning resources to help Veterans put their experience in context.',
    'Mission 22 recognizes that a Veteran’s experience is a family’s experience – families live through all of the ups and downs that soldiers returning home do. We’ve developed a support program exclusively for spouses to take positive steps that renew their identities as individuals and the strengths they bring to their household.',
    'Our Ambassador program further supports Veterans and military families – a network of more than 3,500 Veterans and civilians in all 50 states and around the world. We work to advance society’s collective understanding of the issues faced by active service members, Veterans, and their families.',
    'At Mission 22, we know firsthand that Veterans and service members bring extensive skills and assets to any situation. Their leadership capabilities, experiences, and sense of teamwork and integrity are unmatched. Veterans know how to rise to a challenge.',
    'America’s Veterans make our society stronger. They deserve a community worthy of all they have given, and all they will yet achieve. We are proud to continue designing programs for Veterans and their families, and to welcome them into our community.',
  ],
};

const DEFAULT_PRIZES_CONTENT = {
  perks_banner: {
    enabled: true,
    badge_text: 'Instant Bonus ($18 Total Value)',
    title: 'Every Ticket Includes Instant Perks',
    description:
      "You don't even have to win your league to walk away with value. Every DNO entry instantly unlocks 1 Free Month of FSAN Pro+ ($7.99 value) and the FSAN Football Rookie Draft Guide ($9.99 value)!",
    pills: [
      { label: '⚡ 1 Mo. Pro+ Access', value: '($7.99)', accent: 'cyan' },
      { label: '📘 Rookie Draft Guide', value: '($9.99)', accent: 'red' },
    ],
  },
  cards: [
    {
      id: 'league-champion',
      anchor_id: '',
      title: 'League Champion',
      description:
        'Win your individual 12-team online division and take home the official Draft Night Out Mini Title Belt. It is the absolute perfect desk piece to constantly remind your coworkers exactly who dominates the gridiron.',
      image_url: '/images/dno/mini-belt.png',
      badge_text: '1 Winner Per Division',
      theme: 'blue',
      icon: 'medal',
      badge_icon: 'star',
      layout: 'image-left',
    },
    {
      id: 'season-champion',
      anchor_id: '',
      title: 'Overall Season Champion',
      description:
        'Outscore everyone. Beat the best of the best across the entire Draft Night Out platform, and you will be crowned the undisputed Season Champion. Your prize? A massive, heavy-duty, full-sized customized Championship Belt.',
      image_url: '/images/dno/championship-belt.png',
      badge_text: '1 Overall Winner',
      theme: 'gold',
      icon: 'crown',
      badge_icon: 'trophy',
      layout: 'image-right',
    },
    {
      id: 'grand-prize',
      anchor_id: 'grand-prize',
      title: 'The Ultimate Grand Prize',
      description:
        'Survive the gauntlet and win the Playoff Challenge to secure the ultimate gaming and fantasy package. You will walk away with a brand new PlayStation 5, the latest edition of Madden, and a stunning Championship Ring by TrophySmack!',
      image_url: '/images/dno/prize-bundle.png',
      badge_text: 'Playoff Challenge Winner',
      theme: 'purple',
      icon: 'gift',
      badge_icon: 'sparkles',
      layout: 'image-left',
    },
  ],
};

export default function AdminTab() {
  const [section, setSection] = useState('charity'); // 'charity' | 'prizes' | 'events'
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null); // { type: 'success' | 'error', text: string }

  const [charityForm, setCharityForm] = useState(DEFAULT_CHARITY_CONTENT);
  const [bioTextJoined, setBioTextJoined] = useState(
    DEFAULT_CHARITY_CONTENT.bio_paragraphs.join('\n\n')
  );

  const [prizesForm, setPrizesForm] = useState(DEFAULT_PRIZES_CONTENT);

  const loadSiteContent = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/scl?action=dno_get_site_content&t=${Date.now()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (json?.success && json?.data) {
        if (json.data.charity) {
          const mergedCharity = {
            ...DEFAULT_CHARITY_CONTENT,
            ...json.data.charity,
            bio_paragraphs:
              Array.isArray(json.data.charity.bio_paragraphs) &&
              json.data.charity.bio_paragraphs.length > 0
                ? json.data.charity.bio_paragraphs
                : DEFAULT_CHARITY_CONTENT.bio_paragraphs,
          };
          setCharityForm(mergedCharity);
          setBioTextJoined(mergedCharity.bio_paragraphs.join('\n\n'));
        }

        if (json.data.prizes) {
          setPrizesForm({
            perks_banner: {
              ...DEFAULT_PRIZES_CONTENT.perks_banner,
              ...(json.data.prizes.perks_banner || {}),
              pills: Array.isArray(json.data.prizes?.perks_banner?.pills)
                ? json.data.prizes.perks_banner.pills
                : DEFAULT_PRIZES_CONTENT.perks_banner.pills,
            },
            cards:
              Array.isArray(json.data.prizes.cards) && json.data.prizes.cards.length > 0
                ? json.data.prizes.cards
                : DEFAULT_PRIZES_CONTENT.cards,
          });
        }
      }
    } catch (err) {
      console.error('Failed loading DNO site content:', err);
      setStatusBanner({
        type: 'error',
        text: 'Could not load saved content from WordPress. Showing default configuration.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSiteContent();
  }, [loadSiteContent]);

  const showToast = (type, text) => {
    setStatusBanner({ type, text });
    setTimeout(() => {
      setStatusBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // --- CHARITY SAVE HANDLER ---
  const handleSaveCharity = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusBanner(null);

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
      console.error('Save Charity Error:', err);
      showToast('error', err.message || 'Unable to save charity settings.');
    } finally {
      setIsSaving(false);
    }
  };

  // --- PRIZES HANDLERS ---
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
    setStatusBanner(null);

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
      console.error('Save Prizes Error:', err);
      showToast('error', err.message || 'Unable to save prizes settings.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#1b75bb]" />
        <span className="text-xs font-black uppercase tracking-widest">
          Loading Admin Controls...
        </span>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 animate-in fade-in duration-300">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Admin Header Banner */}
        <div className="bg-gradient-to-r from-[#1b75bb]/15 via-[#111] to-amber-500/10 border border-[#1b75bb]/40 rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-inner">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#1b75bb]/20 border border-[#1b75bb]/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="text-[#f5a623]" size={24} />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#f5a623]">
                WordPress Administrator Mode
              </span>
              <h3 className="text-xl md:text-2xl font-black text-white uppercase italic tracking-tight">
                DNO Front-End Control Center
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Changes saved here publish immediately to DraftNightOut.com without editing code.
              </p>
            </div>
          </div>

          {/* Sub-Navigation Pills */}
          <div className="flex flex-wrap items-center gap-2 bg-[#0d0d0d] p-1.5 rounded-2xl border border-gray-800 shrink-0">
            <button
              type="button"
              onClick={() => setSection('charity')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-all ${
                section === 'charity'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <HeartHandshake size={14} /> Charity CMS
            </button>
            <button
              type="button"
              onClick={() => setSection('prizes')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-all ${
                section === 'prizes'
                  ? 'bg-[#1b75bb] text-white shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Trophy size={14} /> Prizes CMS
            </button>
            <button
              type="button"
              onClick={() => setSection('events')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-all ${
                section === 'events'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <MapPin size={14} /> Live Events &amp; Check-In
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusBanner && (
          <div
            className={`rounded-2xl p-4 border flex items-center gap-3 text-xs font-black uppercase tracking-wider animate-in fade-in ${
              statusBanner.type === 'success'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/50 border-red-500/40 text-red-300'
            }`}
          >
            {statusBanner.type === 'success' ? (
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle size={18} className="text-red-400 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {/* ============================================================ */}
        {/* SECTION 1: CHARITY CMS                                       */}
        {/* ============================================================ */}
        {section === 'charity' && (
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
                        'Reset form fields back to the default Mission 22 template? (You will still need to click Save to publish.)'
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
                    placeholder="e.g. Mission 22"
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
                    placeholder="1000"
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
                    placeholder="e.g. Mission 22 Fundraiser"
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

              {/* Donation Modal Settings */}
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

              {/* Organization Logo, Website & Bio */}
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
                        placeholder="https://admin.fsan.com/wp-content/uploads/..."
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
                          placeholder="https://..."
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
                          placeholder="Visit Mission 22"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Live Logo Preview */}
                  <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4 flex flex-col items-center justify-center min-h-[140px]">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2">
                      Logo Preview
                    </span>
                    {charityForm.logo_url ? (
                      <img
                        src={charityForm.logo_url}
                        alt="Charity Logo Preview"
                        className="max-h-24 w-auto object-contain"
                      />
                    ) : (
                      <span className="text-xs text-gray-600">No logo URL</span>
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
                    placeholder="At Mission 22, our commitment could not be more personal."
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
        )}

        {/* ============================================================ */}
        {/* SECTION 2: PRIZES CMS                                        */}
        {/* ============================================================ */}
        {section === 'prizes' && (
          <form onSubmit={handleSavePrizes} className="space-y-6">
            {/* Top Instant Perks Banner Editor */}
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

                  {/* Right-Side Perk Pills */}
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
                          title="Remove Pill"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Prize Cards List */}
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

              {prizesForm.cards.map((card, index) => (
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
                        title="Move Up"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={index === prizesForm.cards.length - 1}
                        onClick={() => handleMoveCard(index, 1)}
                        className="p-2 rounded-lg bg-[#181818] border border-gray-800 text-gray-400 hover:text-white disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCard(index)}
                        className="p-2 rounded-lg bg-red-950/30 border border-red-900/40 text-red-400 hover:text-red-300 ml-2"
                        title="Delete Prize Card"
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
                            placeholder="e.g. 1 Winner Per Division"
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
                          placeholder="https://admin.fsan.com/wp-content/uploads/..."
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

                    {/* Image Preview */}
                    <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4 flex flex-col items-center justify-center min-h-[180px]">
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-3">
                        Prize Preview
                      </span>
                      {card.image_url ? (
                        <img
                          src={card.image_url}
                          alt={card.title}
                          className="max-h-36 w-auto object-contain drop-shadow-xl"
                        />
                      ) : (
                        <span className="text-xs text-gray-600">No image URL</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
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
        )}

        {/* ============================================================ */}
        {/* SECTION 3: LIVE EVENTS & CHECK-IN (PHASE 2 PLACEHOLDER)      */}
        {/* ============================================================ */}
        {section === 'events' && (
          <div className="bg-[#111] border border-gray-800 rounded-3xl p-8 md:p-12 text-center space-y-4 shadow-inner">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <MapPin size={28} />
            </div>
            <h4 className="text-2xl font-black text-white uppercase italic tracking-tight">
              Live Events, Ticket Check-In &amp; Stripe Raffle POS
            </h4>
            <p className="text-sm text-gray-400 max-w-xl mx-auto leading-relaxed">
              Ready for Phase 2! Next up we will wire live event location cards on the Drafts tab,
              real-time attendee rosters populated directly from ticket sales, door check-in toggles,
              and on-the-spot Stripe Checkout for raffle tickets.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}