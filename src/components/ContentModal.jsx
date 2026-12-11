"use client";
import React, { useState, useEffect, useRef } from 'react';
import { X, ArrowLeft, PlayCircle, Link as LinkIcon, Check, ChevronRight, Lock, Loader2 } from 'lucide-react';
import { Facebook, XIcon, Reddit } from './Icons.jsx';
import { themes } from '../utils/theme.js';
import { useSession } from 'next-auth/react';
import AuthModal from './AuthModal';
import MeteredArticle from './MeteredArticle';
import sanitizeHtml from 'sanitize-html';

const sanitize = (dirty) => sanitizeHtml(dirty, { allowedTags: [], allowedAttributes: {} });

const sanitizeDescription = (dirty) => sanitizeHtml(dirty, {
    allowedTags: sanitizeHtml.defaults.allowedTags,
    allowedAttributes: {
        ...sanitizeHtml.defaults.allowedAttributes,
        a: ['href', 'name', 'target', 'rel', 'style']
    }
});

// Hardened rich-text sanitizer: blocks all <script> tags (preventing XSS) while preserving
// safe markup for YouTube iframes, Getty Images placeholders, and X/Twitter blockquote embeds.
const sanitizeRichText = (dirty) => sanitizeHtml(dirty, { 
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([ 'iframe', 'img', 'figure', 'figcaption' ]),
    allowedAttributes: {
        ...sanitizeHtml.defaults.allowedAttributes,
        a: ['href', 'name', 'target', 'rel', 'class', 'id', 'style'],
        blockquote: ['class', 'cite', 'data-theme', 'data-lang', 'data-dnt', 'data-conversation', 'data-cards'],
        div: ['class', 'id', 'style'],
        figure: ['class'],
        figcaption: ['class'],
        iframe: ['src', 'width', 'height', 'frameborder', 'allow', 'allowfullscreen', 'style', 'title'],
        img: ['src', 'alt', 'width', 'height', 'class', 'loading']
    },
    allowedIframeHostnames: [
        'www.youtube.com',
        'youtube.com',
        'www.youtube-nocookie.com',
        'youtu.be',
        'embed.gettyimages.com',
        'embed-cdn.gettyimages.com',
        'platform.twitter.com',
        'embed.acast.com',
        'widget.spreaker.com',
        'player.vimeo.com',
        'open.spotify.com'
    ]
});

// Safely extracts Getty Images widget parameters as pure data (no <script> execution or eval).
// Every extracted value is validated against a strict allowlist regex before passing to Getty's loader.
function extractGettyConfigs(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return [];

  const configs = [];
  const loadRegex = /gie\.widgets\.load\s*\(\s*\{([\s\S]*?)\}\s*\)/gi;
  let match;

  const extractStringField = (body, key, pattern) => {
    const fieldRegex = new RegExp(`(?:['"]?${key}['"]?)\\s*:\\s*['"]([^'"]+)['"]`, 'i');
    const m = body.match(fieldRegex);
    if (!m) return null;
    const val = m[1].replace(/\\\//g, '/').trim();
    return pattern.test(val) ? val : null;
  };

  const extractItemsField = (body) => {
    const strVal = extractStringField(body, 'items', /^\d+(?:,\d+)*$/);
    if (strVal) return strVal;
    const numMatch = body.match(/(?:['"]?items['"]?)\s*:\s*(\d+)/i);
    return numMatch ? numMatch[1] : null;
  };

  const extractDimensionField = (body, key) => {
    const strVal = extractStringField(body, key, /^\d+(?:px|%)?$/i);
    if (strVal) return strVal;
    const numMatch = body.match(new RegExp(`(?:['"]?${key}['"]?)\\s*:\\s*(\\d+)`, 'i'));
    return numMatch ? `${numMatch[1]}px` : null;
  };

  const extractBooleanField = (body, key, fallback = false) => {
    const boolRegex = new RegExp(`(?:['"]?${key}['"]?)\\s*:\\s*['"]?(true|false)['"]?`, 'i');
    const m = body.match(boolRegex);
    if (!m) return fallback;
    return m[1].toLowerCase() === 'true';
  };

  while ((match = loadRegex.exec(rawHtml)) !== null) {
    const body = match[1];
    const id = extractStringField(body, 'id', /^[A-Za-z0-9_.:-]{3,80}$/);
    const sig = extractStringField(body, 'sig', /^[A-Za-z0-9+/=_-]{8,120}$/);
    const items = extractItemsField(body);

    if (!id || !sig || !items) continue;

    const w = extractDimensionField(body, 'w') || '594px';
    const h = extractDimensionField(body, 'h') || '396px';
    const tld = extractStringField(body, 'tld', /^[a-z]{2,3}(?:\.[a-z]{2})?$/i) || 'com';
    const caption = extractBooleanField(body, 'caption', true);
    const is360 = extractBooleanField(body, 'is360', false);

    configs.push({ id, sig, w, h, items, caption, tld, is360 });
  }

  return configs;
}

// 🚀 BULLETPROOF FALLBACK: Direct DOM Mutation Quality Ladder
const SafeImage = ({ src, className, alt = "", loading }) => {
  return (
    <img 
      src={src} 
      className={className} 
      alt={alt} 
      loading={loading}
      onError={(e) => {
        const target = e.currentTarget;
        if (target.src.includes('maxresdefault')) {
          target.src = target.src.replace('maxresdefault', 'hqdefault');
        } else if (target.src.includes('hqdefault')) {
          target.src = target.src.replace('hqdefault', 'mqdefault');
        } else if (target.src.includes('mqdefault')) {
          target.src = target.src.replace('mqdefault', 'default');
        } else {
          target.onerror = null;
          target.style.display = 'none';
        }
      }}
    />
  );
};

const ShareButtons = ({ handleShare, handleCopy, copied, btnSize = "w-8 h-8", iconSize = 14 }) => (
  <div className="flex gap-2">
    <button onClick={() => handleShare('facebook')} className={`${btnSize} rounded-full bg-[#4267B2]/10 text-[#4267B2] flex items-center justify-center hover:bg-[#4267B2] hover:text-white transition-colors`} title="Share on Facebook"><Facebook size={iconSize} /></button>
    <button onClick={() => handleShare('x')} className={`${btnSize} rounded-full bg-[#1DA1F2]/10 text-[#1DA1F2] flex items-center justify-center hover:bg-[#1DA1F2] hover:text-white transition-colors`} title="Share on X"><XIcon size={iconSize} /></button>
    <button onClick={() => handleShare('reddit')} className={`${btnSize} rounded-full bg-[#FF4500]/10 text-[#FF4500] flex items-center justify-center hover:bg-[#FF4500] hover:text-white transition-colors`} title="Share on Reddit"><Reddit size={iconSize} /></button>
    <button onClick={handleCopy} className={`${btnSize} rounded-full ${copied ? 'bg-green-500/20 text-green-500' : 'bg-gray-700/50 text-gray-400 hover:bg-gray-600 hover:text-white'} flex items-center justify-center transition-colors`} title="Copy Link">
      {copied ? <Check size={iconSize} /> : <LinkIcon size={iconSize} />}
    </button>
  </div>
);

const DynamicAd = ({ ad, variant = "inline" }) => {
  if (!ad) return null;

  let patternOverlay = '';
  if (ad.pattern === 'dots') patternOverlay = "url('data:image/svg+xml,%3Csvg width=\\'20\\' height=\\'20\\' viewBox=\\'0 0 20\\' xmlns=\\'http://www.w3.org/2000%2Fsvg\\'%3E%3Cg fill=\\'%23ffffff\\' fill-opacity=\\'0.4\\' fill-rule=\\'evenodd\\'%3E%3Ccircle cx=\\'3\\' cy=\\'3\\' r=\\'3\\'/%3E%3Ccircle cx=\\'13\\' cy=\\'13\\' r=\\'3\\'/%3E%3C/g%3E%3C/svg%3E')";
  else if (ad.pattern === 'lines') patternOverlay = "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(255,255,255,0.05) 10px, rgba(255,255,255,0.05) 20px)";
  else if (ad.pattern === 'grid') patternOverlay = "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)";
  else if (ad.pattern === 'crosshatch') patternOverlay = "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(255,255,255,0.05) 10px, rgba(255,255,255,0.05) 11px), repeating-linear-gradient(-45deg, transparent, transparent 10px, rgba(255,255,255,0.05) 10px, rgba(255,255,255,0.05) 11px)";

  const bgStyles = { borderColor: ad.borderColor || ad.bgColor };
  if (ad.bgGradientType === 'solid') bgStyles.backgroundColor = ad.bgColor;
  else if (ad.bgGradientType === 'linear') bgStyles.backgroundImage = `linear-gradient(to right, ${ad.bgColor}, ${ad.bgColor2 || '#000000'})`;
  else if (ad.bgGradientType === 'radial') bgStyles.backgroundImage = `radial-gradient(ellipse at top, ${ad.bgColor}80, ${ad.bgColor2 || '#111'}, #000000)`;

  const isHeader = variant === 'header';
  const isSidebar = variant === 'sidebar'; 

  const renderButton = (extraClass) => (
    <div className={`px-3 py-2 ${isHeader ? '@md:px-4 @md:py-2.5' : '@2xl:px-5 @2xl:py-2.5'} rounded-lg font-black text-[10px] uppercase tracking-wider shadow-lg flex items-center justify-center gap-1 ${isHeader ? '@md:gap-1.5' : '@2xl:gap-2'} shrink-0 whitespace-nowrap ${extraClass}`} style={{ backgroundColor: ad.btnColor, color: ad.btnTextColor || '#ffffff' }}>
      {ad.buttonText} <ChevronRight size={14} className={isHeader ? 'hidden @sm:block' : 'hidden @md:block'} />
    </div>
  );

  let wrapperClasses = `@container w-full h-full rounded-2xl flex relative overflow-hidden shadow-2xl group transition-all border-2 no-underline block hover:scale-[1.01] `;
  
  if (isHeader) {
    wrapperClasses += `p-3 @md:p-4 min-h-[80px] flex-row items-center justify-between gap-3 @2xl:gap-6`;
  } else if (isSidebar && ad.fgImage) {
    wrapperClasses += `p-4 @2xl:p-6 min-h-[200px] flex-col items-center justify-center text-center gap-4`;
  } else {
    wrapperClasses += `p-4 @2xl:p-6 min-h-[120px] gap-3 @2xl:gap-6 ${ad.fgImage ? 'flex-row items-center justify-between' : 'flex-col @4xl:flex-row items-center justify-center @4xl:justify-between'}`;
  }

  return (
    <a href={ad.buttonLink || '#'} target="_blank" rel="noopener noreferrer" className={wrapperClasses} style={bgStyles}>
       {ad.bgImage && <img loading="lazy" src={ad.bgImage} className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-overlay group-hover:scale-105 transition-transform duration-700" alt="" />}
       {ad.pattern !== 'none' && <div className="absolute inset-0" style={{ backgroundImage: patternOverlay, mixBlendMode: 'overlay', backgroundSize: ad.pattern === 'grid' ? '20px 20px' : 'auto' }}></div>}
       
       {isHeader ? (
         <>
           <div className={`relative z-10 flex flex-col justify-center shrink min-w-0 pr-2 items-center text-center @xs:items-start @xs:text-left ${!ad.fgImage ? 'flex-1' : ''}`}>
             <h2 className={`text-base @xs:text-lg @md:text-xl font-black text-white italic tracking-tight mb-1 relative z-10 group-hover:scale-105 transition-transform line-clamp-1 leading-tight origin-center @xs:origin-left`}>{ad.headline}</h2>
             <p className={`text-gray-300 font-bold text-[9px] @md:text-[10px] uppercase tracking-widest relative z-10 line-clamp-1 mt-0.5`}>{ad.subtext}</p>
             {renderButton("mt-2 flex @sm:hidden w-max")}
           </div>
           {ad.fgImage && (
             <div className="relative z-10 flex justify-center items-center shrink-0 mx-auto px-2">
               <img loading="lazy" src={ad.fgImage} className="max-h-12 w-auto max-w-[80px] object-contain drop-shadow-2xl group-hover:scale-110 transition-transform duration-300" alt="" />
             </div>
           )}
           <div className={`relative z-10 hidden @sm:flex justify-end items-center shrink-0 min-w-0`}>
             {renderButton("")}
           </div>
         </>
       ) : isSidebar && ad.fgImage ? (
         <>
           <div className="relative z-10 flex flex-col justify-center shrink min-w-0 items-center text-center flex-1">
             <h2 className="text-lg @md:text-2xl @2xl:text-3xl font-black text-white italic tracking-tight mb-1 relative z-10 group-hover:scale-105 transition-transform line-clamp-2 leading-tight origin-center">{ad.headline}</h2>
             <p className="text-gray-300 font-bold text-[10px] @md:text-xs uppercase tracking-widest relative z-10 line-clamp-2 mt-1">{ad.subtext}</p>
           </div>
           <div className="relative z-10 flex items-center justify-center shrink-0">
             <img loading="lazy" src={ad.fgImage} className="max-h-24 @2xl:max-h-32 w-auto max-w-[100px] @2xl:max-w-[160px] object-contain drop-shadow-2xl group-hover:scale-110 transition-transform duration-300" alt="" />
           </div>
           {renderButton("")}
         </>
       ) : (
         <>
           <div className={`relative z-10 flex flex-col justify-center shrink min-w-0 pr-2 items-center text-center @4xl:items-start @4xl:text-left flex-1`}>
             <h2 className={`text-lg @md:text-2xl @2xl:text-3xl font-black text-white italic tracking-tight mb-1 relative z-10 group-hover:scale-105 transition-transform line-clamp-2 leading-tight origin-center @4xl:origin-left`}>{ad.headline}</h2>
             <p className="text-gray-300 font-bold text-[10px] @md:text-xs uppercase tracking-widest relative z-10 line-clamp-2 mt-1">{ad.subtext}</p>
             {renderButton("mt-4 flex @4xl:hidden w-max")}
           </div>
           
           {ad.fgImage && (
              <div className="relative z-10 flex justify-end @4xl:justify-center items-center shrink-0 pl-2 @4xl:pl-0 @4xl:flex-1 mx-auto">
                 <img loading="lazy" src={ad.fgImage} className="max-h-24 @2xl:max-h-32 w-auto max-w-[90px] @2xl:max-w-[160px] object-contain drop-shadow-2xl group-hover:scale-110 transition-transform duration-300" alt="" />
              </div>
           )}
           
           <div className={`relative z-10 hidden @4xl:flex justify-end items-center shrink-0 @5xl:flex-1 min-w-0`}>
              {renderButton("")}
           </div>
         </>
       )}
    </a>
  );
};

const ArticleContent = React.memo(function ArticleContent({ content, sportThemeHex }) {
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      const container = document.getElementById('article-content-container');
      if (!container) return;

      // 1. Safe on-demand loader for Getty Images embeds (validated pure data only, zero <script> execution)
      const gettyConfigs = extractGettyConfigs(content);
      if (gettyConfigs.length > 0) {
        const loadGettyWidgets = () => {
          if (!window.gie?.widgets?.load) return;
          gettyConfigs.forEach((cfg) => {
            const anchor = document.getElementById(cfg.id);
            if (anchor && !anchor.dataset.gieLoaded) {
              anchor.dataset.gieLoaded = 'true';
              try {
                window.gie.widgets.load(cfg);
              } catch (e) {}
            }
          });
        };

        if (window.gie?.widgets?.load) {
          loadGettyWidgets();
        } else {
          window.gie = window.gie || function (c) {
            (window.gie.q = window.gie.q || []).push(c);
          };
          window.gie(loadGettyWidgets);

          if (!document.getElementById('getty-widgets-script')) {
            const script = document.createElement('script');
            script.id = 'getty-widgets-script';
            script.src = 'https://embed-cdn.gettyimages.com/widgets.js';
            script.charset = 'utf-8';
            script.async = true;
            document.body.appendChild(script);
          }
        }
      }

      // 2. Safe on-demand loader for X / Twitter blockquote embeds
      const tweetEmbeds = container.querySelectorAll('.twitter-tweet, .twitter-video');
      if (tweetEmbeds.length > 0) {
        tweetEmbeds.forEach((el) => {
          if (!el.getAttribute('data-theme')) {
            el.setAttribute('data-theme', 'dark');
          }
        });

        if (window.twttr?.widgets?.load) {
          try { window.twttr.widgets.load(container); } catch (e) {}
        } else if (!document.getElementById('twitter-wjs')) {
          const script = document.createElement('script');
          script.id = 'twitter-wjs';
          script.src = 'https://platform.twitter.com/widgets.js';
          script.async = true;
          script.onload = () => {
            try { window.twttr?.widgets?.load(container); } catch (e) {}
          };
          document.body.appendChild(script);
        }
      }

      // 3. Player profile link conversion for reference.com links
      const seenPlayers = new Set();
      const links = container.querySelectorAll('a');
      
      links.forEach(link => {
        if (link.href.includes('reference.com')) {
          const playerName = link.textContent.trim();
          if (!playerName) return;

          const slug = playerName.toLowerCase().replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, '').replace(/['.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          
          if (!seenPlayers.has(slug)) {
            seenPlayers.add(slug);
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener noreferrer');
            link.style.setProperty('color', 'inherit', 'important');
            link.style.setProperty('text-decoration', 'none', 'important');
            link.style.setProperty('font-weight', 'inherit', 'important');
            link.style.setProperty('cursor', 'text', 'important'); 
          } else {
            link.href = `/player/${slug}`;
            link.removeAttribute('target'); 
            link.removeAttribute('rel');
            link.title = `View ${playerName}'s Player Profile`;
          }
        }
      });

    }, 100);

    return () => clearTimeout(timeoutId);
  }, [content]);

  return (
    <div 
      id="article-content-container" 
      style={{ '--theme-color': sportThemeHex }}
      className={`
        text-gray-300 text-lg leading-relaxed
        [&_p]:mb-6
        [&_h1]:text-4xl [&_h1]:font-black [&_h1]:text-white [&_h1]:mb-6 [&_h1]:mt-10
        [&_h2]:text-3xl [&_h2]:font-black [&_h2]:text-white [&_h2]:mb-5 [&_h2]:mt-8
        [&_h3]:text-2xl [&_h3]:font-bold [&_h3]:text-white [&_h3]:mb-4 [&_h3]:mt-6
        [&_h4]:text-xl [&_h4]:font-bold [&_h4]:text-white [&_h4]:mb-3 [&_h4]:mt-5
        [&_strong]:font-bold [&_strong]:text-gray-100
        [&_b]:font-bold [&_b]:text-gray-100
        [&_em]:italic 
        [&_i]:italic
        [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-6 [&_ul]:space-y-2
        [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-6 [&_ol]:space-y-2
        [&_blockquote]:border-l-4 [&_blockquote]:border-gray-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-gray-400 [&_blockquote]:my-6
        [&_a]:underline [&_a]:transition-colors [&_a]:text-[var(--theme-color)] hover:[&_a]:text-white
        [&_img]:rounded-xl [&_img]:shadow-xl [&_img]:my-8 [&_img]:w-full [&_img]:object-cover
      `} 
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(content) }} 
    />
  );
});

const YouTubePlayer = ({ videoId, className }) => {
  const containerRef = useRef(null);
  const playerRef = useRef(null);

  useEffect(() => {
    let timeTracker;

    const loadPlayer = () => {
      if (!containerRef.current) return;
      
      const savedTime = localStorage.getItem(`yt-time-${videoId}`);
      const startSeconds = savedTime ? Math.floor(Number(savedTime)) : 0;

      const playerDiv = document.createElement('div');
      containerRef.current.appendChild(playerDiv);

      playerRef.current = new window.YT.Player(playerDiv, {
        videoId: videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          start: startSeconds,
          playsinline: 1,
          rel: 0,
          modestbranding: 1
        },
        events: {
          onStateChange: (event) => {
            if (event.data === window.YT.PlayerState.PLAYING) {
              timeTracker = setInterval(() => {
                if (playerRef.current && playerRef.current.getCurrentTime) {
                  const time = playerRef.current.getCurrentTime();
                  const duration = playerRef.current.getDuration();
                  if (duration && duration - time < 2) {
                    localStorage.removeItem(`yt-time-${videoId}`);
                  } else {
                    localStorage.setItem(`yt-time-${videoId}`, time);
                  }
                }
              }, 1000);
            } else {
              clearInterval(timeTracker);
              if (event.data === window.YT.PlayerState.ENDED) {
                 localStorage.removeItem(`yt-time-${videoId}`);
              }
            }
          }
        }
      });
    };

    if (!window.YT) {
      window.YTReadyCallbacks = window.YTReadyCallbacks || [];
      window.YTReadyCallbacks.push(loadPlayer);

      if (!document.getElementById('yt-api-script')) {
        const tag = document.createElement('script');
        tag.id = 'yt-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

        window.onYouTubeIframeAPIReady = () => {
          window.YTReadyCallbacks.forEach(cb => cb());
        };
      }
    } else if (!window.YT.Player) {
      window.YTReadyCallbacks.push(loadPlayer);
    } else {
      loadPlayer();
    }

    return () => {
      clearInterval(timeTracker);
      if (playerRef.current && playerRef.current.destroy) {
         playerRef.current.destroy();
      }
      if (containerRef.current) {
         containerRef.current.innerHTML = '';
      }
    };
  }, [videoId]);

  return <div className={className} ref={containerRef}></div>;
};

const VideoGatingOverlay = ({ openAuth, onSkip }) => (
  <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center animate-in fade-in duration-300">
    <div className="p-[2px] rounded-[24px] bg-[conic-gradient(from_225deg_at_50%_50%,#1b75bb_0%,#c30b16_25%,#c30b16_50%,#f5a623_75%,#1b75bb_100%)] max-w-[320px] w-full shadow-2xl">
      <div className="bg-[#1a1a1a] p-6 rounded-[22px] text-center w-full h-full flex flex-col items-center">
        <div className="w-10 h-10 bg-red-900/20 rounded-full flex items-center justify-center mb-3">
          <Lock size={20} className="text-red-500" />
        </div>
        <h3 className="text-xl font-black text-white uppercase tracking-wider mb-2">Unlock Video</h3>
        <p className="text-gray-400 text-xs mb-5 leading-relaxed">Create a free account to watch this breakdown and remove interruptions.</p>
        <button 
          onClick={() => openAuth('subscribe')} 
          className="w-full bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-black uppercase tracking-widest py-3 rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.3)] transition-all transform hover:scale-[1.02] mb-3 text-xs"
        >
          Create Free Account
        </button>
        <button onClick={onSkip} className="text-[10px] text-gray-500 hover:text-white uppercase tracking-widest font-bold transition-colors">
          Skip for now
        </button>
      </div>
    </div>
  </div>
);

const VideoModalLayout = ({ selectedItem, videos, setSelectedItem, handleShare, handleCopy, copied, isAuthed, authStatus, openAuth, videoOverlayActive, setVideoOverlayActive }) => (
  <div className="flex flex-col lg:flex-row h-full min-h-0">
    <div className="flex-1 lg:w-3/4 flex flex-col bg-[#121212] overflow-y-auto lg:overflow-hidden min-h-0">
      <div className="w-full aspect-video bg-black flex items-center justify-center relative border-b border-gray-800 overflow-hidden shrink-0">
         
         {(!isAuthed && authStatus === 'unauthenticated' && videoOverlayActive) && (
           <VideoGatingOverlay openAuth={openAuth} onSkip={() => setVideoOverlayActive(false)} />
         )}

         {selectedItem.youtubeId ? (
           <YouTubePlayer key={selectedItem.youtubeId} videoId={selectedItem.youtubeId} className="absolute inset-0 w-full h-full" />
         ) : (
           <>
             {selectedItem.imageUrl && <SafeImage src={selectedItem.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-50 blur-sm" alt="" />}
             <PlayCircle size={64} className="text-white/80 z-10 hover:scale-110 transition-transform cursor-pointer" />
           </>
         )}
      </div>
      <div className="p-6 md:p-8 flex-1 lg:overflow-y-auto">
        <div className="flex lg:hidden flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-6 border-b border-gray-800">
          <div className="flex gap-2 items-center">
            <span className={`w-2 h-2 rounded-full ${themes[selectedItem.sport]?.bg || 'bg-gray-500'}`}></span>
            <span className="text-gray-400 font-bold text-xs uppercase tracking-wider">{selectedItem.date}</span>
          </div>
          <ShareButtons handleShare={handleShare} handleCopy={handleCopy} copied={copied} />
        </div>
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white mb-6 leading-tight drop-shadow-lg" dangerouslySetInnerHTML={{ __html: sanitize(selectedItem.title) }} />
        <div className="text-gray-300 text-sm whitespace-pre-wrap leading-relaxed" dangerouslySetInnerHTML={{ __html: sanitizeDescription(selectedItem.content) }} />
      </div>
    </div>
    
    <div className="lg:hidden bg-[#1a1a1a] border-t border-gray-800 shrink-0 flex flex-col">
      <div className="px-6 py-3 border-b border-gray-800 font-bold text-[10px] uppercase tracking-wider text-gray-500 flex justify-between items-center">
        <span>Up Next</span>
      </div>
      <div className="flex overflow-x-auto p-4 md:px-6 gap-4 scrollbar-hide">
        {videos.filter(v => v.type === 'video' && v.id !== selectedItem.id).slice(0, 10).map(v => (
          <div key={v.id} onClick={() => setSelectedItem(v)} className="w-48 sm:w-64 shrink-0 flex flex-col gap-3 group cursor-pointer">
            <div className="w-full aspect-video bg-[#111] rounded-xl relative flex items-center justify-center overflow-hidden border border-gray-800 group-hover:border-gray-500 transition-colors shadow-lg">
              {v.imageUrl && <SafeImage src={v.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:opacity-50 transition-opacity" alt="" />}
              <PlayCircle size={32} className="text-white/60 z-10 group-hover:text-white group-hover:scale-110 transition-all" />
              <div className="absolute top-2 left-2 flex items-center bg-black/60 px-1.5 py-0.5 rounded backdrop-blur-sm">
                <span className={`w-1.5 h-1.5 rounded-full ${themes[v.sport]?.bg || 'bg-gray-500'}`}></span>
              </div>
            </div>
            <div>
              <h4 className={`text-xs sm:text-sm font-bold leading-tight text-gray-300 group-hover:${themes[v.sport]?.text || 'text-white'} transition-colors line-clamp-2`} dangerouslySetInnerHTML={{ __html: sanitize(v.title) }} />
              <p className="text-[10px] text-gray-500 mt-1">{v.date}</p>
            </div>
          </div>
        ))}
      </div>
    </div>

    <div className="hidden lg:flex lg:w-1/4 bg-[#161616] border-l border-gray-800 flex-col min-h-0">
      <div className="p-4 border-b border-gray-800 font-bold text-sm uppercase tracking-wider shrink-0">Up Next</div>
      <div className="overflow-y-auto p-4 flex flex-col gap-4 flex-1">
        {videos.filter(v => v.type === 'video' && v.id !== selectedItem.id).slice(0, 10).map(v => (
          <div key={v.id} onClick={() => setSelectedItem(v)} className="flex gap-3 group cursor-pointer">
            <div className="w-24 h-16 bg-gray-800 rounded shrink-0 relative flex items-center justify-center overflow-hidden">
              {v.imageUrl && <SafeImage src={v.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-40" alt="" />}
              <PlayCircle size={16} className="text-white/50 z-10" />
            </div>
            <div className="flex flex-col justify-center">
              <h4 className={`text-xs font-bold leading-tight group-hover:${themes[v.sport]?.text || 'text-white'} line-clamp-2`} dangerouslySetInnerHTML={{ __html: sanitize(v.title) }} />
            </div>
          </div>
        ))}
      </div>
      <div className="p-4 border-t border-gray-800 bg-[#1a1a1a] shrink-0">
        <div className="flex gap-2 items-center mb-4">
          <span className={`w-2 h-2 rounded-full ${themes[selectedItem.sport]?.bg || 'bg-gray-500'}`}></span>
          <span className="text-gray-400 font-bold text-[10px] uppercase tracking-wider">{selectedItem.date}</span>
        </div>
        <ShareButtons handleShare={handleShare} handleCopy={handleCopy} copied={copied} />
      </div>
    </div>
  </div>
);

const ShortModalLayout = ({ selectedItem, videos, setSelectedItem, handleShare, handleCopy, copied, isAuthed, authStatus, openAuth, videoOverlayActive, setVideoOverlayActive }) => {
  const shorts = videos.filter(v => v.type === 'short' && v.id !== selectedItem.id);
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex flex-col lg:flex-row flex-1 overflow-hidden min-h-0">
        <div className="lg:w-[400px] xl:w-[450px] shrink-0 bg-black flex items-center justify-center border-b lg:border-b-0 lg:border-r border-gray-800 p-4 sm:p-6 relative min-h-0">
          <div className="w-full max-w-[260px] sm:max-w-[320px] lg:max-w-none lg:w-auto lg:h-full aspect-[9/16] bg-gray-900 rounded-2xl overflow-hidden shadow-2xl relative border border-gray-800 mx-auto">
             
             {(!isAuthed && authStatus === 'unauthenticated' && videoOverlayActive) && (
               <VideoGatingOverlay openAuth={openAuth} onSkip={() => setVideoOverlayActive(false)} />
             )}

             {selectedItem.youtubeId ? (
               <YouTubePlayer key={selectedItem.youtubeId} videoId={selectedItem.youtubeId} className="absolute inset-0 w-full h-full" />
             ) : (
               <>
                 {selectedItem.imageUrl && <SafeImage src={selectedItem.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-50 blur-sm" alt="" />}
                 <PlayCircle size={64} className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-white/80 z-10 hover:scale-110 transition-transform cursor-pointer" />
               </>
             )}
          </div>
        </div>
        <div className="flex-1 p-6 sm:p-10 bg-[#121212] flex flex-col overflow-y-auto">
          <div className="flex gap-2 items-center mb-4">
            <span className={`w-2 h-2 rounded-full ${themes[selectedItem.sport]?.bg || 'bg-gray-500'}`}></span>
            <span className="text-gray-400 font-bold text-[10px] uppercase tracking-wider">{selectedItem.date}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white mb-6 leading-tight drop-shadow-lg" dangerouslySetInnerHTML={{ __html: sanitize(selectedItem.title) }} />
          <div className="mb-6 pb-6 border-b border-gray-800">
            <ShareButtons handleShare={handleShare} handleCopy={handleCopy} copied={copied} btnSize="w-10 h-10" iconSize={16} />
          </div>
          <div className="text-gray-300 text-sm whitespace-pre-wrap leading-relaxed flex-1 [&_strong]:font-bold [&_strong]:text-gray-100 [&_h1]:text-white [&_h1]:font-black [&_h2]:text-white [&_h2]:font-black [&_a]:underline" dangerouslySetInnerHTML={{ __html: sanitizeDescription(selectedItem.content) }} />
        </div>
      </div>
      <div className="bg-[#1a1a1a] border-t border-gray-800 shrink-0 flex flex-col">
        <div className="px-4 py-3 border-b border-gray-800 font-bold text-[10px] uppercase tracking-wider text-gray-500 flex justify-between items-center">
          <span>More Shorts</span>
        </div>
        <div className="flex overflow-x-auto p-4 gap-4 scrollbar-hide">
          {shorts.slice(0, 10).map(v => (
            <div key={v.id} onClick={() => setSelectedItem(v)} className="w-20 md:w-24 shrink-0 flex flex-col gap-2 group cursor-pointer">
              <div className="w-full aspect-[9/16] bg-[#111] rounded-xl relative flex items-center justify-center overflow-hidden border border-gray-800 group-hover:border-gray-500 transition-colors shadow-lg">
                {v.imageUrl && <SafeImage src={v.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:opacity-50 transition-opacity" alt="" />}
                <PlayCircle size={24} className="text-white/60 z-10 group-hover:text-white group-hover:scale-110 transition-all" />
              </div>
              <div>
                <h4 className={`text-[10px] font-bold leading-tight text-gray-300 group-hover:${themes[v.sport]?.text || 'text-white'} transition-colors line-clamp-2`} dangerouslySetInnerHTML={{ __html: sanitize(v.title) }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// 🚀 RESTORED: Podcast Modal Layout logic
const PodcastModalLayout = ({ selectedItem, handleShare, handleCopy, copied }) => (
  <div className="flex flex-col lg:flex-row h-full min-h-0 overflow-y-auto lg:overflow-hidden">
    <div className="flex-none lg:flex-1 bg-[#0a0a0a] flex flex-col items-center justify-center lg:border-r border-gray-800 p-4 sm:p-6 relative min-h-0">
      <div className="w-full h-[380px] sm:h-[400px] lg:h-full lg:min-h-[400px] bg-[#111] rounded-2xl overflow-hidden shadow-2xl relative border border-gray-800 shrink-0">
        
        {selectedItem.acastId ? (
          <iframe 
            src={`https://embed.acast.com/${selectedItem.acastId}?theme=podcast&hidePrivacy=true`} 
            width="100%" 
            height="100%" 
            frameBorder="0" 
            allow="autoplay; picture-in-picture" 
            style={{ display: 'block', width: '100%', height: '100%' }}
          ></iframe>
        ) : selectedItem.isMasterShow && selectedItem.acastShowId ? (
          <iframe 
            src={`https://embed.acast.com/${selectedItem.acastShowId}?feed=true&theme=podcast&playlistType=full&hidePrivacy=true`} 
            width="100%" 
            height="100%" 
            frameBorder="0" 
            allow="autoplay; picture-in-picture" 
            style={{ display: 'block', width: '100%', height: '100%' }}
          ></iframe>
        ) : selectedItem.spreakerId ? (
          <iframe 
            src={`https://widget.spreaker.com/player?episode_id=${selectedItem.spreakerId}&theme=dark&playlist=false&playlist-continuous=false&chapters-image=true&episode_image_position=right&hide-logo=true&hide-likes=true&hide-comments=true&hide-sharing=false&hide-download=true`} 
            width="100%" 
            height="100%" 
            frameBorder="0" 
            allow="autoplay; picture-in-picture" 
            style={{ display: 'block', width: '100%', height: '100%' }}
          ></iframe>
        ) : selectedItem.isMasterShow && selectedItem.spreakerShowId ? (
          <iframe 
            src={`https://widget.spreaker.com/player?show_id=${selectedItem.spreakerShowId}&theme=dark&playlist=show&playlist-continuous=true&chapters-image=true&episode_image_position=right&hide-logo=true&hide-likes=true&hide-comments=true&hide-sharing=false&hide-download=true`} 
            width="100%" 
            height="100%" 
            frameBorder="0" 
            allow="autoplay; picture-in-picture" 
            style={{ display: 'block', width: '100%', height: '100%' }}
          ></iframe>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold uppercase tracking-widest text-xs">Audio Unavailable</div>
        )}

      </div>
    </div>
    <div className="flex-none lg:w-[400px] xl:w-[450px] shrink-0 p-6 sm:p-10 bg-[#121212] flex flex-col lg:overflow-y-auto border-t lg:border-t-0 border-gray-800">
      <div className="flex justify-between items-center mb-4">
        <div className="flex gap-2 items-center">
          <span className={`w-2 h-2 rounded-full ${themes[selectedItem.sport]?.bg || 'bg-gray-500'}`}></span>
          <span className="text-gray-400 font-bold text-[10px] uppercase tracking-wider">{selectedItem.date}</span>
        </div>
        <ShareButtons handleShare={handleShare} handleCopy={handleCopy} copied={copied} btnSize="w-8 h-8" iconSize={14} />
      </div>
      <h1 className="text-2xl sm:text-3xl font-black text-white mb-6 leading-tight drop-shadow-lg" dangerouslySetInnerHTML={{ __html: sanitize(selectedItem.title) }} />
      <div className="text-gray-300 text-sm whitespace-pre-wrap leading-relaxed flex-1 pb-4" dangerouslySetInnerHTML={{ __html: sanitizeDescription(selectedItem.content) }} />
    </div>
  </div>
);

const ArticleModalLayout = ({ selectedItem, handleShare, handleCopy, copied, isAuthed, authStatus, openAuth, session }) => {

  if (authStatus === 'loading') {
    return (
      <div className="flex flex-col h-full items-center justify-center min-h-[400px]">
        <Loader2 size={48} className="animate-spin text-gray-600" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="w-full h-64 md:h-96 bg-gray-800 relative overflow-hidden shrink-0">
        {selectedItem.imageUrl && <SafeImage loading="lazy" src={selectedItem.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover object-top opacity-60" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#121212] via-transparent to-transparent"></div>
      </div>
      <div className="p-6 md:p-10 -mt-24 relative z-10 max-w-4xl mx-auto w-full flex-1 flex flex-col">
        <div className="flex gap-2 items-center mb-3">
          <span className={`w-2 h-2 rounded-full ${themes[selectedItem.sport]?.bg || 'bg-gray-500'}`}></span>
          <span className="text-gray-400 font-bold text-xs uppercase tracking-wider">
            {selectedItem.date}
          </span>
        </div>
        <h1 className="text-3xl md:text-5xl font-black text-white mb-6 leading-tight drop-shadow-lg" dangerouslySetInnerHTML={{ __html: sanitize(selectedItem.title) }} />
        <div className="flex items-center gap-4 border-b border-gray-800 pb-6 mb-8 bg-[#121212]/80 p-4 rounded-xl backdrop-blur-sm">
          <div className="w-12 h-12 rounded-full bg-gray-700 border border-gray-600 flex items-center justify-center font-bold text-gray-400 overflow-hidden shrink-0">
            {selectedItem.author?.avatar ? (
              <img loading="lazy" src={selectedItem.author.avatar} alt={selectedItem.author.name} className="w-full h-full object-cover" />
            ) : (
              selectedItem.author?.name?.charAt(0) || "F"
            )}
          </div>
          <div><p className="font-bold text-sm">{selectedItem.author?.name || "FSAN Staff"}</p></div>
          <div className="ml-auto"><ShareButtons handleShare={handleShare} handleCopy={handleCopy} copied={copied} /></div>
        </div>
        
        <div className="relative flex-1" key={`article-auth-${isAuthed}`}>
          <MeteredArticle 
            articleId={selectedItem.id} 
            isUserLoggedIn={isAuthed} 
            userTier={session?.user?.tier || 'registered'}
            openAuth={openAuth}
          >
            <ArticleContent content={selectedItem.content} sportThemeHex={themes[selectedItem.sport]?.hex || '#ffffff'} />
          </MeteredArticle>
        </div>

      </div>
    </div>
  );
};

export default function ContentModal({ selectedItem, setSelectedItem, videos }) {
  const [copied, setCopied] = useState(false);
  const [globalAds, setGlobalAds] = useState([]);
  
  const { data: session, status } = useSession();
  const isAuthed = status === 'authenticated';
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authView, setAuthView] = useState('subscribe');
  
  const [videoOverlayActive, setVideoOverlayActive] = useState(true);

  const openAuth = (view) => {
    setAuthView(view);
    setIsAuthOpen(true);
  };

  useEffect(() => {
    if (selectedItem && !isAuthOpen) { 
      document.body.style.overflow = 'hidden'; 
    } else if (!selectedItem) { 
      document.body.style.overflow = 'unset'; 
    }
  }, [selectedItem, isAuthOpen]);

  useEffect(() => {
    setVideoOverlayActive(true);
  }, [selectedItem]);

  useEffect(() => {
    let interval;
    if (!isAuthed && status === 'unauthenticated' && !videoOverlayActive) {
      interval = setInterval(() => {
        setVideoOverlayActive(true);
      }, 180000); 
    }
    return () => clearInterval(interval);
  }, [isAuthed, status, videoOverlayActive]);

  // Fetch Global Ads via Cached Next.js API Route
  useEffect(() => {
    const fetchAds = async () => {
      try {
        const res = await fetch('/api/wp/ads');
        if (!res.ok) return;
        const json = await res.json();
        if (json?.globalAds) {
          setGlobalAds(json.globalAds);
        }
      } catch (e) {
        console.error("Failed to fetch ads", e);
      }
    };
    fetchAds();
  }, []);

  if (!selectedItem) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0); 
  
  const popupAds = globalAds.filter(ad => {
    if (!ad.placements || !ad.placements.includes('content-popup')) return false;
    if (!ad.sport || (!ad.sport.includes('All') && !ad.sport.includes(selectedItem.sport))) return false;
    if (ad.startDate) {
      const [year, month, day] = ad.startDate.split('-');
      const start = new Date(year, month - 1, day);
      if (today < start) return false;
    }
    if (ad.endDate) {
      const [year, month, day] = ad.endDate.split('-');
      const end = new Date(year, month - 1, day);
      if (today > end) return false;
    }
    return true; 
  });

  const handleShare = (platform) => {
    const url = window.location.href;
    const title = selectedItem.title;
    let shareUrl = '';
    if (platform === 'facebook') shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
    if (platform === 'x') shareUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`;
    if (platform === 'reddit') shareUrl = `https://reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`;
    window.open(shareUrl, '_blank', 'width=600,height=400,noopener,noreferrer');
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/95 backdrop-blur-sm flex justify-center items-center p-4 sm:p-6 overflow-hidden">
      <div className="fixed inset-0" onClick={() => setSelectedItem(null)}></div>
      <div className={`relative z-10 w-full animate-in fade-in zoom-in-95 duration-200 ${selectedItem.type === 'article' ? 'max-w-4xl' : 'max-w-6xl'} h-[95vh] flex flex-col`}>
        
        {popupAds.length > 0 && (
          <div className="w-full shrink-0 mb-3 sm:mb-4">
            <DynamicAd ad={popupAds[0]} variant="header" />
          </div>
        )}

        <div className="relative w-full flex-1 flex flex-col min-h-0">
          <button onClick={() => setSelectedItem(null)} className="absolute -top-3 -right-3 z-[150] p-2.5 bg-[#1a1a1a] border border-gray-600 hover:border-gray-500 rounded-full text-white transition-all shadow-2xl group">
            <X size={20} className="text-white opacity-80 group-hover:opacity-100" />
          </button>
          <div className="w-full flex-1 bg-[#121212] border border-gray-800 rounded-xl shadow-2xl overflow-hidden flex flex-col min-h-0">
            {selectedItem.type === 'video' && (
              <VideoModalLayout 
                selectedItem={selectedItem} 
                videos={videos} 
                setSelectedItem={setSelectedItem} 
                handleShare={handleShare} 
                handleCopy={handleCopy} 
                copied={copied} 
                isAuthed={isAuthed}
                authStatus={status}
                openAuth={openAuth}
                videoOverlayActive={videoOverlayActive}
                setVideoOverlayActive={setVideoOverlayActive}
              />
            )}
            
            {selectedItem.type === 'short' && (
              <ShortModalLayout 
                selectedItem={selectedItem} 
                videos={videos} 
                setSelectedItem={setSelectedItem} 
                handleShare={handleShare} 
                handleCopy={handleCopy} 
                copied={copied} 
                isAuthed={isAuthed}
                authStatus={status}
                openAuth={openAuth}
                videoOverlayActive={videoOverlayActive}
                setVideoOverlayActive={setVideoOverlayActive}
              />
            )}
            
            {/* 🚀 RESTORED: Podcast Layout Call */}
            {selectedItem.type === 'podcast' && (
              <PodcastModalLayout 
                selectedItem={selectedItem} 
                handleShare={handleShare} 
                handleCopy={handleCopy} 
                copied={copied} 
              />
            )}
            
            {selectedItem.type === 'article' && (
              <ArticleModalLayout 
                selectedItem={selectedItem} 
                handleShare={handleShare} 
                handleCopy={handleCopy} 
                copied={copied} 
                isAuthed={isAuthed}
                authStatus={status}
                openAuth={openAuth}
                session={session}
              />
            )}
          </div>
        </div>
      </div>

      <AuthModal 
        isOpen={isAuthOpen} 
        onClose={() => setIsAuthOpen(false)} 
        initialView={authView} 
      />
    </div>
  );
}