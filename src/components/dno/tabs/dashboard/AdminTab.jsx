"use client";
import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  HeartHandshake,
  Trophy,
  MapPin,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Users,
  Ticket,
} from 'lucide-react';

import {
  DEFAULT_CHARITY_CONTENT,
  DEFAULT_PRIZES_CONTENT,
  DEFAULT_RAFFLE_BUNDLES,
} from './admin/adminDefaults';
import CharityCmsSection from './admin/CharityCmsSection';
import PrizesCmsSection from './admin/PrizesCmsSection';
import LiveEventsCheckInSection from './admin/LiveEventsCheckInSection';
import LiveEventLocationsSection from './admin/LiveEventLocationsSection';
import RaffleBundlesSection from './admin/RaffleBundlesSection';

const SAFE_EVENT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;

export default function AdminTab() {
  const [section, setSection] = useState('charity'); // 'charity' | 'prizes' | 'events'
  const [eventsSubTab, setEventsSubTab] = useState('checkin'); // 'checkin' | 'locations' | 'raffle'
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null);

  // Charity CMS state
  const [charityForm, setCharityForm] = useState(DEFAULT_CHARITY_CONTENT);
  const [bioTextJoined, setBioTextJoined] = useState(
    DEFAULT_CHARITY_CONTENT.bio_paragraphs.join('\n\n')
  );

  // Prizes CMS state
  const [prizesForm, setPrizesForm] = useState(DEFAULT_PRIZES_CONTENT);

  // Live Events & Raffle Bundles state
  const [liveEventsForm, setLiveEventsForm] = useState([]);
  const [raffleBundlesForm, setRaffleBundlesForm] = useState(DEFAULT_RAFFLE_BUNDLES);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedBundleId, setSelectedBundleId] = useState('');

  const showToast = useCallback((type, text) => {
    setStatusBanner({ type, text });
    setTimeout(() => {
      setStatusBanner((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  }, []);

  const clearStatusBanner = useCallback(() => {
    setStatusBanner(null);
  }, []);

  // Detect return from Stripe Door Raffle POS checkout
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const checkoutResult = params.get('checkout');
    const rawSavedEvent = params.get('posEvent');
    const savedEvent =
      rawSavedEvent && SAFE_EVENT_ID_PATTERN.test(rawSavedEvent) ? rawSavedEvent : null;

    if (savedEvent) {
      setSection('events');
      setEventsSubTab('checkin');
      setSelectedEventId(savedEvent);
    }

    if (checkoutResult === 'success' && savedEvent) {
      showToast('success', 'Raffle ticket payment succeeded! Attendee raffle count updated.');
      params.delete('checkout');
      params.delete('posEvent');
      const qs = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    } else if (checkoutResult === 'canceled' && savedEvent) {
      showToast('error', 'Raffle ticket checkout was canceled.');
      params.delete('checkout');
      params.delete('posEvent');
      const qs = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }
  }, [showToast]);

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

        if (Array.isArray(json.data.live_events)) {
          setLiveEventsForm(json.data.live_events);
          setSelectedEventId((prev) => {
            if (prev && json.data.live_events.some((e) => e.id === prev)) return prev;
            const openEv = json.data.live_events.find((e) => e.status === 'open');
            return openEv?.id || json.data.live_events[0]?.id || '';
          });
        }

        if (Array.isArray(json.data.raffle_bundles) && json.data.raffle_bundles.length > 0) {
          setRaffleBundlesForm(json.data.raffle_bundles);
          setSelectedBundleId(
            (prev) =>
              prev || json.data.raffle_bundles[1]?.id || json.data.raffle_bundles[0]?.id || ''
          );
        }
      }
    } catch (err) {
      console.error('Failed loading DNO site content:', err);
      showToast('error', 'Could not load saved content from WordPress.');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadSiteContent();
  }, [loadSiteContent]);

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
                Manage Charity details, Prizes, Live Event locations, Check-In rosters, and Raffle
                POS.
              </p>
            </div>
          </div>

          {/* Primary Admin Section Switcher */}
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

        {/* SECTION 1: CHARITY CMS */}
        {section === 'charity' && (
          <CharityCmsSection
            charityForm={charityForm}
            setCharityForm={setCharityForm}
            bioTextJoined={bioTextJoined}
            setBioTextJoined={setBioTextJoined}
            isSaving={isSaving}
            setIsSaving={setIsSaving}
            showToast={showToast}
            clearStatusBanner={clearStatusBanner}
          />
        )}

        {/* SECTION 2: PRIZES CMS */}
        {section === 'prizes' && (
          <PrizesCmsSection
            prizesForm={prizesForm}
            setPrizesForm={setPrizesForm}
            isSaving={isSaving}
            setIsSaving={setIsSaving}
            showToast={showToast}
            clearStatusBanner={clearStatusBanner}
          />
        )}

        {/* SECTION 3: LIVE EVENTS, CHECK-IN & RAFFLE POS */}
        {section === 'events' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2 bg-[#111] p-2 rounded-2xl border border-gray-800">
              <button
                type="button"
                onClick={() => setEventsSubTab('checkin')}
                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors ${
                  eventsSubTab === 'checkin'
                    ? 'bg-emerald-600 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Users size={14} /> Event Check-In &amp; Door POS
              </button>
              <button
                type="button"
                onClick={() => setEventsSubTab('locations')}
                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors ${
                  eventsSubTab === 'locations'
                    ? 'bg-[#1b75bb] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <MapPin size={14} /> Manage Event Locations ({liveEventsForm.length})
              </button>
              <button
                type="button"
                onClick={() => setEventsSubTab('raffle')}
                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors ${
                  eventsSubTab === 'raffle'
                    ? 'bg-amber-600 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Ticket size={14} /> Raffle Bundles ({raffleBundlesForm.length})
              </button>
            </div>

            {eventsSubTab === 'checkin' && (
              <LiveEventsCheckInSection
                liveEventsForm={liveEventsForm}
                raffleBundlesForm={raffleBundlesForm}
                selectedEventId={selectedEventId}
                setSelectedEventId={setSelectedEventId}
                selectedBundleId={selectedBundleId}
                setSelectedBundleId={setSelectedBundleId}
                showToast={showToast}
              />
            )}

            {eventsSubTab === 'locations' && (
              <LiveEventLocationsSection
                liveEventsForm={liveEventsForm}
                setLiveEventsForm={setLiveEventsForm}
                selectedEventId={selectedEventId}
                setSelectedEventId={setSelectedEventId}
                isSaving={isSaving}
                setIsSaving={setIsSaving}
                showToast={showToast}
                clearStatusBanner={clearStatusBanner}
              />
            )}

            {eventsSubTab === 'raffle' && (
              <RaffleBundlesSection
                raffleBundlesForm={raffleBundlesForm}
                setRaffleBundlesForm={setRaffleBundlesForm}
                setSelectedBundleId={setSelectedBundleId}
                isSaving={isSaving}
                setIsSaving={setIsSaving}
                showToast={showToast}
                clearStatusBanner={clearStatusBanner}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}