"use client";
import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Gift, Star, Crown, Sparkles } from 'lucide-react';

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

const THEME_STYLES = {
  blue: {
    cardBg: 'bg-gradient-to-br from-[#151515] to-[#0a0a0a] border-gray-800 hover:border-blue-900/50',
    hoverOverlay: 'bg-gradient-to-r from-blue-900/10 to-transparent',
    glow: 'bg-blue-500/20 group-hover:bg-blue-500/40',
    iconBox: 'bg-blue-900/30 text-blue-400 border-blue-500/30',
    badgeBox: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
  },
  gold: {
    cardBg: 'bg-gradient-to-bl from-[#1a1500] to-[#0a0a0a] border-yellow-900/30 hover:border-yellow-600/50',
    hoverOverlay: 'bg-gradient-to-l from-yellow-900/10 to-transparent',
    glow: 'bg-yellow-500/20 group-hover:bg-yellow-400/30',
    iconBox: 'bg-yellow-900/30 text-yellow-400 border-yellow-500/30',
    badgeBox: 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400',
  },
  purple: {
    cardBg: 'bg-gradient-to-br from-[#150a1a] to-[#0a0a0a] border-purple-900/30 hover:border-purple-600/50',
    hoverOverlay: 'bg-gradient-to-r from-purple-900/10 to-transparent',
    glow: 'bg-purple-600/20 group-hover:bg-purple-500/30',
    iconBox: 'bg-purple-900/30 text-purple-400 border-purple-500/30',
    badgeBox: 'bg-purple-500/10 border-purple-500/20 text-purple-400',
  },
  emerald: {
    cardBg: 'bg-gradient-to-br from-[#071912] to-[#0a0a0a] border-emerald-900/30 hover:border-emerald-600/50',
    hoverOverlay: 'bg-gradient-to-r from-emerald-900/10 to-transparent',
    glow: 'bg-emerald-500/20 group-hover:bg-emerald-400/30',
    iconBox: 'bg-emerald-900/30 text-emerald-400 border-emerald-500/30',
    badgeBox: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
  },
  red: {
    cardBg: 'bg-gradient-to-br from-[#1a0a0c] to-[#0a0a0a] border-red-900/30 hover:border-red-600/50',
    hoverOverlay: 'bg-gradient-to-r from-red-900/10 to-transparent',
    glow: 'bg-red-600/20 group-hover:bg-red-500/30',
    iconBox: 'bg-red-900/30 text-red-400 border-red-500/30',
    badgeBox: 'bg-red-500/10 border-red-500/20 text-red-400',
  },
};

const PILL_ACCENTS = {
  cyan: 'text-[#27d7ff]',
  red: 'text-red-400',
  gold: 'text-[#f5a623]',
  emerald: 'text-emerald-400',
};

function renderMainIcon(iconName) {
  switch (iconName) {
    case 'crown':
      return <Crown size={28} />;
    case 'gift':
      return <Gift size={28} />;
    case 'trophy':
      return <Trophy size={28} />;
    case 'medal':
    default:
      return <Medal size={28} />;
  }
}

function renderBadgeIcon(iconName) {
  switch (iconName) {
    case 'trophy':
      return <Trophy size={16} />;
    case 'sparkles':
      return <Sparkles size={16} />;
    case 'star':
    default:
      return <Star size={16} />;
  }
}

export default function PrizesTab() {
  const [prizesData, setPrizesData] = useState(DEFAULT_PRIZES_CONTENT);

  useEffect(() => {
    fetch(`/api/scl?action=dno_get_site_content&t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && json?.data?.prizes) {
          const incoming = json.data.prizes;
          setPrizesData({
            perks_banner: {
              ...DEFAULT_PRIZES_CONTENT.perks_banner,
              ...(incoming.perks_banner || {}),
              pills: Array.isArray(incoming?.perks_banner?.pills)
                ? incoming.perks_banner.pills
                : DEFAULT_PRIZES_CONTENT.perks_banner.pills,
            },
            cards:
              Array.isArray(incoming.cards) && incoming.cards.length > 0
                ? incoming.cards
                : DEFAULT_PRIZES_CONTENT.cards,
          });
        }
      })
      .catch((err) => console.warn('Using default prizes configuration:', err));
  }, []);

  const banner = prizesData.perks_banner;
  const cards = prizesData.cards;

  return (
    <div className="space-y-12 md:space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-700 mb-16 relative z-10">
      {/* Header */}
      <div className="flex items-center gap-6 mb-8">
        <h2 className="text-3xl md:text-4xl font-black italic text-white uppercase tracking-tighter">
          The Prizes
        </h2>
        <div className="flex-1 h-px bg-gradient-to-r from-gray-800 to-transparent"></div>
      </div>

      {/* Instant Perks Banner */}
      {banner?.enabled && (
        <div className="bg-gradient-to-r from-[#1b75bb]/20 via-[#111] to-[#c30b16]/20 border border-[#1b75bb]/40 rounded-3xl p-6 md:p-8 relative overflow-hidden shadow-2xl">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-5 text-center md:text-left">
              <div className="w-16 h-16 bg-gradient-to-br from-[#1b75bb] to-[#c30b16] rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg">
                <Gift size={32} />
              </div>
              <div>
                {banner.badge_text && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f5a623]/10 border border-[#f5a623]/30 text-[#f5a623] text-[10px] font-black uppercase tracking-widest mb-2">
                    <Sparkles size={12} /> {banner.badge_text}
                  </div>
                )}
                <h3 className="text-2xl md:text-3xl font-black text-white uppercase italic tracking-tighter">
                  {banner.title}
                </h3>
                <p className="text-xs md:text-sm text-gray-300 mt-1 max-w-xl leading-relaxed">
                  {banner.description}
                </p>
              </div>
            </div>

            {Array.isArray(banner.pills) && banner.pills.length > 0 && (
              <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0 w-full md:w-auto">
                {banner.pills.map((pill, idx) => (
                  <span
                    key={idx}
                    className="bg-[#111] border border-gray-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl text-center shadow-inner"
                  >
                    {pill.label}{' '}
                    {pill.value && (
                      <span className={PILL_ACCENTS[pill.accent] || 'text-[#27d7ff]'}>
                        {pill.value}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dynamic Prize Cards */}
      {cards.map((card, index) => {
        const theme = THEME_STYLES[card.theme] || THEME_STYLES.blue;
        const isImageRight = card.layout === 'image-right';

        return (
          <div
            key={card.id || index}
            id={card.anchor_id || undefined}
            className={`relative flex flex-col ${
              isImageRight ? 'md:flex-row-reverse' : 'md:flex-row'
            } items-center gap-8 md:gap-12 ${
              theme.cardBg
            } border rounded-3xl p-8 md:p-12 shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden group transition-colors duration-500`}
          >
            <div
              className={`absolute inset-0 ${theme.hoverOverlay} opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none`}
            ></div>

            <div className="w-full md:w-1/2 relative flex justify-center items-center py-10 md:py-0">
              <div
                className={`absolute w-[270px] h-[270px] ${theme.glow} blur-[90px] rounded-full group-hover:scale-125 transition-all duration-700 pointer-events-none`}
              ></div>
              {card.image_url && (
                <img
                  src={card.image_url}
                  alt={card.title}
                  className={`relative z-10 w-full max-w-[360px] object-contain ${
                    isImageRight
                      ? 'rotate-3 group-hover:-rotate-2'
                      : '-rotate-3 group-hover:rotate-2'
                  } group-hover:scale-110 transition-transform duration-500 ease-out drop-shadow-[0_20px_35px_rgba(0,0,0,0.75)]`}
                />
              )}
            </div>

            <div className="w-full md:w-1/2 relative z-10 text-center md:text-left">
              <div
                className={`inline-flex items-center justify-center w-14 h-14 ${theme.iconBox} border rounded-2xl mb-6 shadow-inner`}
              >
                {renderMainIcon(card.icon)}
              </div>
              <h3 className="text-3xl md:text-4xl font-black text-white uppercase italic tracking-tighter mb-4 drop-shadow-md">
                {card.title}
              </h3>
              <p className="text-gray-300 leading-relaxed mb-8 text-sm md:text-base">
                {card.description}
              </p>
              {card.badge_text && (
                <div
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ${theme.badgeBox} border text-xs font-black uppercase tracking-widest shadow-inner`}
                >
                  {renderBadgeIcon(card.badge_icon)} {card.badge_text}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}