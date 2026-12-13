"use client";
import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  RotateCcw,
  Sparkles,
  Users,
  Upload,
  UserPlus,
  Ticket,
  Search,
  Check,
  Calendar,
  Clock,
  X,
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

const DEFAULT_RAFFLE_BUNDLES = [
  { id: 'raffle-1', tickets: 1, price: 5, label: 'Single Ticket' },
  { id: 'raffle-5', tickets: 5, price: 20, label: '5-Ticket Bundle' },
  { id: 'raffle-10', tickets: 10, price: 35, label: '10-Ticket Bundle' },
  { id: 'raffle-15', tickets: 15, price: 50, label: '15-Ticket Bundle' },
  { id: 'raffle-20', tickets: 20, price: 60, label: '20-Ticket Value Pack' },
];

/**
 * Lightweight RFC-compliant CSV parser for attendee rosters.
 * Supports headers like Name / Full Name, First Name + Last Name, Email, Type / Ticket Type, Quantity / Tickets.
 */
function parseAttendeeCsv(csvText) {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '');

  if (lines.length < 2) return [];

  const splitCsvLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (candidates) => headers.findIndex((h) => candidates.includes(h));

  const nameIdx = findCol(['name', 'fullname', 'attendeename', 'attendee', 'customername', 'billingname']);
  const firstIdx = findCol(['firstname', 'billingfirstname', 'first']);
  const lastIdx = findCol(['lastname', 'billinglastname', 'last']);
  const emailIdx = findCol(['email', 'emailaddress', 'billingemail', 'customeremail']);
  const typeIdx = findCol(['type', 'tickettype', 'pass', 'passtype', 'ticket', 'itemname', 'product']);
  const qtyIdx = findCol(['quantity', 'qty', 'tickets', 'count']);

  const parsedRows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    let name = nameIdx >= 0 ? cols[nameIdx] || '' : '';
    if (!name && (firstIdx >= 0 || lastIdx >= 0)) {
      const f = firstIdx >= 0 ? cols[firstIdx] || '' : '';
      const l = lastIdx >= 0 ? cols[lastIdx] || '' : '';
      name = `${f} ${l}`.trim();
    }
    const email = emailIdx >= 0 ? cols[emailIdx] || '' : '';
    const rawType = typeIdx >= 0 ? cols[typeIdx] || 'drafter' : 'drafter';
    const qty = qtyIdx >= 0 ? Math.max(1, parseInt(cols[qtyIdx], 10) || 1) : 1;

    if (name || email) {
      parsedRows.push({
        name,
        email,
        ticket_type: rawType.toLowerCase().includes('spec') ? 'spectator' : 'drafter',
        quantity: qty,
      });
    }
  }

  return parsedRows;
}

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

  // Check-In & Door POS state
  const [selectedEventId, setSelectedEventId] = useState('');
  const [roster, setRoster] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all'); // 'all' | 'pending' | 'checked_in'
  const [togglingId, setTogglingId] = useState('');

  // Walk-up modal/inline state
  const [showWalkupForm, setShowWalkupForm] = useState(false);
  const [walkupName, setWalkupName] = useState('');
  const [walkupEmail, setWalkupEmail] = useState('');
  const [walkupType, setWalkupType] = useState('drafter');
  const [walkupQty, setWalkupQty] = useState(1);
  const [walkupCheckedIn, setWalkupCheckedIn] = useState(true);
  const [addingWalkup, setAddingWalkup] = useState(false);

  // CSV upload state
  const csvInputRef = useRef(null);
  const [importingCsv, setImportingCsv] = useState(false);

  // Door Raffle POS modal state
  const [raffleTargetAttendee, setRaffleTargetAttendee] = useState(null);
  const [selectedBundleId, setSelectedBundleId] = useState('');
  const [processingRaffleCheckout, setProcessingRaffleCheckout] = useState(false);

  const showToast = useCallback((type, text) => {
    setStatusBanner({ type, text });
    setTimeout(() => {
      setStatusBanner((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  }, []);

  // Detect return from Stripe Door Raffle POS checkout
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const checkoutResult = params.get('checkout');
    const savedEvent = params.get('posEvent');
    if (savedEvent) {
      setSection('events');
      setEventsSubTab('checkin');
      setSelectedEventId(savedEvent);
    }
    if (checkoutResult === 'success' && savedEvent) {
      showToast('success', 'Raffle ticket payment succeeded! Attendee raffle count updated.');
      params.delete('checkout');
      params.delete('posEvent');
      const clean = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', clean);
    } else if (checkoutResult === 'canceled' && savedEvent) {
      showToast('error', 'Raffle ticket checkout was canceled.');
      params.delete('checkout');
      params.delete('posEvent');
      const clean = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', clean);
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
            (prev) => prev || json.data.raffle_bundles[1]?.id || json.data.raffle_bundles[0]?.id || ''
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

  const loadEventRoster = useCallback(async (eventId) => {
    if (!eventId) {
      setRoster([]);
      return;
    }
    setLoadingRoster(true);
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'get_roster',
          event_id: eventId,
        }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      } else {
        setRoster([]);
      }
    } catch (err) {
      console.error('Failed loading event roster:', err);
      setRoster([]);
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'events' && selectedEventId) {
      loadEventRoster(selectedEventId);
    }
  }, [section, selectedEventId, loadEventRoster]);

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
      showToast('error', err.message || 'Unable to save prizes settings.');
    } finally {
      setIsSaving(false);
    }
  };

  // --- LIVE EVENTS LOCATIONS HANDLERS ---
  const handleAddLiveEvent = () => {
    const newEv = {
      id: `event-${Date.now()}`,
      city: 'New Live Event City',
      subtitle: 'Draft Night Out Live',
      description:
        'Join us in person for live fantasy drafts, drinks, giveaways, and raffles!',
      date_label: 'August 15, 2026',
      time_label: '6pm - 10pm ET',
      venue_name: 'Sports Bar & Grille',
      venue_address: '123 Main St, City, ST',
      status: 'open',
      ticket_source: 'dno',
      external_url: '',
      external_button_label: 'Get Tickets',
      drafter_price: 35,
      drafter_capacity: 48,
      spectator_enabled: true,
      spectator_price: 20,
      spectator_capacity: 30,
      drafter_sold: 0,
      spectator_sold: 0,
    };
    setLiveEventsForm((prev) => [newEv, ...prev]);
  };

  const handleUpdateEventField = (idx, field, value) => {
    setLiveEventsForm((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleRemoveLiveEvent = (idx) => {
    const target = liveEventsForm[idx];
    if (
      !window.confirm(
        `Remove "${target?.city || 'this event'}" from Live Events? (Existing attendee records remain stored safely in WordPress.)`
      )
    ) {
      return;
    }
    setLiveEventsForm((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveLiveEvents = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusBanner(null);

    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_save_site_content',
          section: 'live_events',
          live_events: liveEventsForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || json?.message || 'Failed to save live events.');
      }
      if (Array.isArray(json?.data?.live_events)) {
        setLiveEventsForm(json.data.live_events);
        if (!selectedEventId && json.data.live_events[0]?.id) {
          setSelectedEventId(json.data.live_events[0].id);
        }
      }
      showToast('success', 'Live Event locations & ticket pricing published!');
    } catch (err) {
      showToast('error', err.message || 'Unable to save live events.');
    } finally {
      setIsSaving(false);
    }
  };

  // --- RAFFLE BUNDLES HANDLERS ---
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
    setStatusBanner(null);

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
      }
      showToast('success', 'Raffle ticket bundles updated!');
    } catch (err) {
      showToast('error', err.message || 'Unable to save raffle bundles.');
    } finally {
      setIsSaving(false);
    }
  };

  // --- CHECK-IN, WALK-UP, CSV UPLOAD & RAFFLE POS HANDLERS ---
  const handleToggleCheckIn = async (attendeeId) => {
    if (!selectedEventId || togglingId) return;
    setTogglingId(attendeeId);
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'toggle_checkin',
          event_id: selectedEventId,
          attendee_id: attendeeId,
        }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      }
    } catch (err) {
      showToast('error', 'Failed to update check-in status.');
    } finally {
      setTogglingId('');
    }
  };

  const handleAddWalkupSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEventId || !walkupName.trim()) return;
    setAddingWalkup(true);
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'add_walkup',
          event_id: selectedEventId,
          name: walkupName.trim(),
          email: walkupEmail.trim(),
          ticket_type: walkupType,
          quantity: walkupQty,
          checked_in: walkupCheckedIn,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || 'Could not add attendee.');
      }
      if (Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      }
      setWalkupName('');
      setWalkupEmail('');
      setWalkupQty(1);
      setShowWalkupForm(false);
      showToast('success', json?.data?.message || 'Walk-up attendee added!');
    } catch (err) {
      showToast('error', err.message || 'Failed adding walk-up attendee.');
    } finally {
      setAddingWalkup(false);
    }
  };

  const handleCsvFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedEventId) return;

    setImportingCsv(true);
    try {
      const text = await file.text();
      const rows = parseAttendeeCsv(text);
      if (rows.length === 0) {
        throw new Error(
          'No valid rows found in CSV. Include columns like Name, Email, Type (Drafter/Spectator), Quantity.'
        );
      }

      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'import_csv',
          event_id: selectedEventId,
          skip_duplicates: true,
          rows,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || 'CSV import failed.');
      }
      if (Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      }
      showToast('success', json?.data?.message || `Imported ${rows.length} rows from CSV.`);
    } catch (err) {
      showToast('error', err.message || 'Could not import CSV file.');
    } finally {
      setImportingCsv(false);
      if (csvInputRef.current) {
        csvInputRef.current.value = '';
      }
    }
  };

  const handleRemoveAttendee = async (attendee) => {
    if (!window.confirm(`Remove ${attendee.name} from this event's check-in list?`)) return;
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'delete_attendee',
          event_id: selectedEventId,
          attendee_id: attendee.id,
        }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
        showToast('success', 'Attendee removed from roster.');
      }
    } catch (err) {
      showToast('error', 'Failed to remove attendee.');
    }
  };

  const executeRafflePosCheckout = async () => {
    if (!selectedEventId || !selectedBundleId) return;
    setProcessingRaffleCheckout(true);
    try {
      const returnUrlObj = new URL(window.location.href);
      returnUrlObj.searchParams.set('tab', 'admin');
      returnUrlObj.searchParams.set('posEvent', selectedEventId);

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'dno_raffle_bundle',
          eventId: selectedEventId,
          bundleId: selectedBundleId,
          attendeeId: raffleTargetAttendee?.id || '',
          attendeeName: raffleTargetAttendee?.name || 'Walk-Up Raffle Buyer',
          attendeeEmail: raffleTargetAttendee?.email || '',
          returnUrl: returnUrlObj.toString(),
        }),
      });

      const data = await res.json();
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data?.error || 'Unable to launch Stripe Checkout for raffle tickets.');
      }
    } catch (err) {
      showToast('error', err.message || 'Raffle checkout failed.');
      setProcessingRaffleCheckout(false);
    }
  };

  // Filtered roster & KPI metrics
  const filteredRoster = roster.filter((att) => {
    if (rosterFilter === 'checked_in' && !att.checked_in) return false;
    if (rosterFilter === 'pending' && att.checked_in) return false;
    if (rosterSearch.trim()) {
      const q = rosterSearch.toLowerCase();
      const matchName = String(att.name || '').toLowerCase().includes(q);
      const matchEmail = String(att.email || '').toLowerCase().includes(q);
      if (!matchName && !matchEmail) return false;
    }
    return true;
  });

  const totalHeadcount = roster.reduce((sum, a) => sum + Math.max(1, Number(a.quantity || 1)), 0);
  const checkedInCount = roster
    .filter((a) => a.checked_in)
    .reduce((sum, a) => sum + Math.max(1, Number(a.quantity || 1)), 0);
  const totalRaffleSold = roster.reduce((sum, a) => sum + Number(a.raffle_tickets || 0), 0);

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
      {/* Door Raffle Ticket POS Modal */}
      {raffleTargetAttendee && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-[#151515] border border-gray-800 rounded-3xl p-6 md:p-8 w-full max-w-md text-white shadow-2xl relative my-auto">
            <button
              type="button"
              onClick={() => setRaffleTargetAttendee(null)}
              disabled={processingRaffleCheckout}
              className="absolute top-4 right-4 text-gray-500 hover:text-white p-2"
            >
              <X size={20} />
            </button>

            <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-[#f5a623] mb-4">
              <Ticket size={24} />
            </div>

            <h3 className="text-2xl font-black uppercase italic tracking-tight text-center mb-1">
              Door Raffle Checkout
            </h3>
            <p className="text-xs text-gray-400 text-center mb-6">
              Attendee: <strong className="text-white">{raffleTargetAttendee.name}</strong>
              {raffleTargetAttendee.email ? ` (${raffleTargetAttendee.email})` : ''}
            </p>

            <div className="space-y-2.5 mb-6">
              {raffleBundlesForm.map((bundle) => {
                const isSelected = String(bundle.id) === String(selectedBundleId);
                return (
                  <button
                    key={bundle.id}
                    type="button"
                    onClick={() => setSelectedBundleId(bundle.id)}
                    disabled={processingRaffleCheckout}
                    className={`w-full p-4 rounded-2xl border flex items-center justify-between transition-all text-left ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#f5a623]/20 to-[#c30b16]/20 border-[#f5a623] shadow-lg'
                        : 'bg-[#111] border-gray-800 hover:border-gray-600'
                    }`}
                  >
                    <div>
                      <span className="block text-sm font-black uppercase tracking-wide text-white">
                        {bundle.label}
                      </span>
                      <span className="block text-[11px] font-bold text-gray-400">
                        {bundle.tickets} Raffle Ticket{Number(bundle.tickets) !== 1 ? 's' : ''} (
                        ${(Number(bundle.price) / Math.max(1, Number(bundle.tickets))).toFixed(2)}/ea)
                      </span>
                    </div>
                    <span className="text-lg font-black text-[#f5a623]">
                      ${Number(bundle.price).toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={executeRafflePosCheckout}
              disabled={processingRaffleCheckout || !selectedBundleId}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-[#f5a623] to-[#c30b16] text-white font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
            >
              {processingRaffleCheckout ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                'Open Stripe Card Checkout'
              )}
            </button>
            <p className="text-[10px] text-gray-500 text-center mt-3">
              Raffle proceeds are tracked separately from Charity totals and credit automatically to this attendee upon payment.
            </p>
          </div>
        </div>
      )}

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
                Manage Charity details, Prizes, Live Event locations, Check-In rosters, and Raffle POS.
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
        {/* SECTION 3: LIVE EVENTS, CHECK-IN & RAFFLE POS                */}
        {/* ============================================================ */}
        {section === 'events' && (
          <div className="space-y-6">
            {/* Sub-Tabs for Live Events */}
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

            {/* SUB-TAB A: CHECK-IN ROSTER & RAFFLE POS */}
            {eventsSubTab === 'checkin' && (
              <div className="bg-[#111] border border-gray-800 rounded-3xl p-6 md:p-8 space-y-6 shadow-inner">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-800 pb-5">
                  <div className="flex-1">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
                      Active Live Event Roster
                    </label>
                    <select
                      value={selectedEventId}
                      onChange={(e) => setSelectedEventId(e.target.value)}
                      className="w-full md:max-w-md bg-[#181818] border border-gray-700 rounded-xl px-4 py-3 text-sm font-black text-white focus:outline-none focus:border-[#1b75bb]"
                    >
                      {liveEventsForm.length === 0 ? (
                        <option value="">No live events created yet</option>
                      ) : (
                        liveEventsForm.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.city} — {ev.date_label} ({ev.status.toUpperCase()})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Quick Actions: Walk-Up & CSV Upload */}
                  {selectedEventId && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        ref={csvInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleCsvFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => csvInputRef.current?.click()}
                        disabled={importingCsv}
                        className="px-4 py-3 rounded-xl bg-[#181818] hover:bg-gray-800 border border-gray-700 text-gray-200 text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors"
                      >
                        {importingCsv ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Upload size={15} className="text-[#1b75bb]" />
                        )}
                        Upload CSV
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowWalkupForm((prev) => !prev)}
                        className="px-4 py-3 rounded-xl bg-[#1b75bb] hover:bg-blue-600 text-white text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors shadow-md"
                      >
                        <UserPlus size={15} /> Add Walk-Up
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Add Walk-Up Form */}
                {showWalkupForm && selectedEventId && (
                  <form
                    onSubmit={handleAddWalkupSubmit}
                    className="bg-[#181818] border border-[#1b75bb]/40 rounded-2xl p-5 space-y-4 animate-in fade-in"
                  >
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-black uppercase tracking-widest text-[#1b75bb]">
                        Add Door Walk-Up Attendee
                      </h5>
                      <button
                        type="button"
                        onClick={() => setShowWalkupForm(false)}
                        className="text-gray-500 hover:text-white"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        value={walkupName}
                        onChange={(e) => setWalkupName(e.target.value)}
                        placeholder="Full Name *"
                        className="lg:col-span-2 bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
                      />
                      <input
                        type="email"
                        value={walkupEmail}
                        onChange={(e) => setWalkupEmail(e.target.value)}
                        placeholder="Email (optional, for Link)"
                        className="bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs text-white"
                      />
                      <select
                        value={walkupType}
                        onChange={(e) => setWalkupType(e.target.value)}
                        className="bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
                      >
                        <option value="drafter">Drafter Ticket</option>
                        <option value="spectator">Spectator Pass</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={walkupQty}
                        onChange={(e) => setWalkupQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={walkupCheckedIn}
                          onChange={(e) => setWalkupCheckedIn(e.target.checked)}
                          className="rounded border-gray-700 bg-[#111] text-emerald-500"
                        />
                        Mark as Checked In immediately
                      </label>
                      <button
                        type="submit"
                        disabled={addingWalkup}
                        className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2"
                      >
                        {addingWalkup ? <Loader2 size={14} className="animate-spin" /> : 'Save Attendee'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Event KPI Summary Strip */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4">
                    <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
                      Checked In
                    </span>
                    <span className="text-2xl font-black text-emerald-400">
                      {checkedInCount}{' '}
                      <span className="text-sm text-gray-500 font-bold">/ {totalHeadcount}</span>
                    </span>
                  </div>
                  <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4">
                    <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
                      Roster Entries
                    </span>
                    <span className="text-2xl font-black text-white">{roster.length}</span>
                  </div>
                  <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4">
                    <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
                      Raffle Tickets Sold
                    </span>
                    <span className="text-2xl font-black text-[#f5a623]">{totalRaffleSold}</span>
                  </div>
                </div>

                {/* Search & Status Filter Bar */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500"
                    />
                    <input
                      type="text"
                      value={rosterSearch}
                      onChange={(e) => setRosterSearch(e.target.value)}
                      placeholder="Search attendee name or email..."
                      className="w-full bg-[#151515] border border-gray-800 rounded-xl pl-10 pr-4 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-[#1b75bb]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#151515] p-1 rounded-xl border border-gray-800">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'pending', label: 'Not Checked In' },
                      { id: 'checked_in', label: 'Checked In' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRosterFilter(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors ${
                          rosterFilter === f.id
                            ? 'bg-[#1b75bb] text-white'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Attendee Check-In List */}
                {loadingRoster ? (
                  <div className="py-12 flex justify-center">
                    <Loader2 className="w-7 h-7 animate-spin text-[#1b75bb]" />
                  </div>
                ) : filteredRoster.length === 0 ? (
                  <div className="bg-[#151515] border border-dashed border-gray-800 rounded-2xl p-10 text-center space-y-2">
                    <p className="text-xs font-black uppercase tracking-widest text-gray-400">
                      No attendees found for this filter
                    </p>
                    <p className="text-xs text-gray-500">
                      Tickets sold on DraftNightOut.com populate here automatically, or upload a CSV / add a walk-up above.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredRoster.map((att) => {
                      const isSpectator = att.ticket_type === 'spectator';
                      const isChecked = Boolean(att.checked_in);
                      return (
                        <div
                          key={att.id}
                          className={`bg-[#151515] border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                            isChecked ? 'border-emerald-500/40 bg-emerald-950/10' : 'border-gray-800'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span className="text-white font-black text-sm">{att.name}</span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                  isSpectator
                                    ? 'bg-purple-950/50 border-purple-500/30 text-purple-300'
                                    : 'bg-blue-950/50 border-blue-500/30 text-blue-300'
                                }`}
                              >
                                {isSpectator ? 'Spectator' : 'Drafter'} × {att.quantity || 1}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-gray-800 text-gray-400 text-[10px] font-bold uppercase">
                                {att.source || 'stripe'}
                              </span>
                              {Number(att.raffle_tickets || 0) > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[#f5a623] text-[10px] font-black uppercase">
                                  🎟 {att.raffle_tickets} Raffle
                                </span>
                              )}
                            </div>
                            {att.email && (
                              <p className="text-xs text-gray-500 truncate">{att.email}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {/* Buy Raffle Tickets POS Button */}
                            <button
                              type="button"
                              onClick={() => setRaffleTargetAttendee(att)}
                              className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[#f5a623] text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
                            >
                              <Ticket size={14} /> Buy Raffle Tickets
                            </button>

                            {/* One-Tap Check-In Toggle */}
                            <button
                              type="button"
                              disabled={togglingId === att.id}
                              onClick={() => handleToggleCheckIn(att.id)}
                              className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                                isChecked
                                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                                  : 'bg-[#1f1f1f] hover:bg-gray-700 border border-gray-700 text-gray-200'
                              }`}
                            >
                              {togglingId === att.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Check size={14} />
                              )}
                              {isChecked ? 'Checked In' : 'Check In'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemoveAttendee(att)}
                              className="p-2.5 rounded-xl text-gray-500 hover:text-red-400 hover:bg-red-950/20 transition-colors"
                              title="Remove from roster"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB B: MANAGE LIVE EVENT LOCATIONS */}
            {eventsSubTab === 'locations' && (
              <form onSubmit={handleSaveLiveEvents} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-lg font-black text-white uppercase italic tracking-wide">
                      Live Event Locations &amp; Ticket Pricing
                    </h4>
                    <p className="text-xs text-gray-500">
                      Configure city cards shown on the Drafts → Live Events tab and set Drafter/Spectator pricing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLiveEvent}
                    className="px-4 py-2.5 rounded-xl bg-[#1b75bb] hover:bg-blue-600 text-white text-xs font-black uppercase tracking-widest flex items-center gap-1.5 shadow-md shrink-0"
                  >
                    <Plus size={15} /> Add Live Event
                  </button>
                </div>

                {liveEventsForm.map((ev, idx) => (
                  <div
                    key={ev.id || idx}
                    className="bg-[#111] border border-gray-800 rounded-3xl p-6 space-y-5 shadow-inner"
                  >
                    <div className="flex items-center justify-between border-b border-gray-800 pb-3">
                      <span className="text-xs font-black uppercase tracking-widest text-[#f5a623]">
                        Event #{idx + 1} — {ev.city || 'Untitled Event'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveLiveEvent(idx)}
                        className="p-2 rounded-lg bg-red-950/30 border border-red-900/40 text-red-400 hover:text-red-300"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          City / Event Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={ev.city}
                          onChange={(e) => handleUpdateEventField(idx, 'city', e.target.value)}
                          placeholder="e.g. Canton, OH"
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          Subtitle / Host
                        </label>
                        <input
                          type="text"
                          value={ev.subtitle}
                          onChange={(e) => handleUpdateEventField(idx, 'subtitle', e.target.value)}
                          placeholder="e.g. Fantasy Football Expo"
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          Event Status
                        </label>
                        <select
                          value={ev.status || 'open'}
                          onChange={(e) => handleUpdateEventField(idx, 'status', e.target.value)}
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-black text-white"
                        >
                          <option value="open">Registration Open</option>
                          <option value="coming_soon">Coming Soon</option>
                          <option value="sold_out">Sold Out</option>
                          <option value="concluded">Event Concluded</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          <Calendar size={11} className="inline mr-1" /> Date Label
                        </label>
                        <input
                          type="text"
                          value={ev.date_label}
                          onChange={(e) => handleUpdateEventField(idx, 'date_label', e.target.value)}
                          placeholder="July 25, 2026"
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          <Clock size={11} className="inline mr-1" /> Time Label
                        </label>
                        <input
                          type="text"
                          value={ev.time_label}
                          onChange={(e) => handleUpdateEventField(idx, 'time_label', e.target.value)}
                          placeholder="12pm - 4pm ET"
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          Venue Name
                        </label>
                        <input
                          type="text"
                          value={ev.venue_name}
                          onChange={(e) => handleUpdateEventField(idx, 'venue_name', e.target.value)}
                          placeholder="Jerzee's Sports Grille"
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                          Venue Address
                        </label>
                        <input
                          type="text"
                          value={ev.venue_address}
                          onChange={(e) =>
                            handleUpdateEventField(idx, 'venue_address', e.target.value)
                          }
                          placeholder="5260 Dressler Rd NW, Canton, OH"
                          className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                        Event Description
                      </label>
                      <textarea
                        rows={2}
                        value={ev.description}
                        onChange={(e) => handleUpdateEventField(idx, 'description', e.target.value)}
                        className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-gray-200"
                      />
                    </div>

                    {/* Ticket Sales Mode & Pricing */}
                    <div className="pt-4 border-t border-gray-800 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                            Ticket Sales Mode
                          </label>
                          <select
                            value={ev.ticket_source || 'dno'}
                            onChange={(e) =>
                              handleUpdateEventField(idx, 'ticket_source', e.target.value)
                            }
                            className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-black text-white"
                          >
                            <option value="dno">
                              Sell Directly on DNO (Auto-populates Check-In Roster)
                            </option>
                            <option value="external">
                              External Ticket Site (Use CSV Upload for Check-In)
                            </option>
                          </select>
                        </div>

                        {ev.ticket_source === 'external' && (
                          <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                              External Ticket URL (Optional)
                            </label>
                            <input
                              type="url"
                              value={ev.external_url || ''}
                              onChange={(e) =>
                                handleUpdateEventField(idx, 'external_url', e.target.value)
                              }
                              placeholder="https://theffexpo.com/..."
                              className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
                            />
                          </div>
                        )}
                      </div>

                      {ev.ticket_source === 'dno' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#151515] p-4 rounded-2xl border border-gray-800">
                          <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-blue-400 mb-1">
                              Drafter Price ($)
                            </label>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={ev.drafter_price ?? 35}
                              onChange={(e) =>
                                handleUpdateEventField(idx, 'drafter_price', e.target.value)
                              }
                              className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-blue-400 mb-1">
                              Drafter Spots (0 = ∞)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={ev.drafter_capacity ?? 60}
                              onChange={(e) =>
                                handleUpdateEventField(idx, 'drafter_capacity', e.target.value)
                              }
                              className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                            />
                          </div>

                          <div className="flex items-center pt-4">
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-purple-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(ev.spectator_enabled)}
                                onChange={(e) =>
                                  handleUpdateEventField(idx, 'spectator_enabled', e.target.checked)
                                }
                                className="rounded border-gray-700 bg-[#111] text-purple-500"
                              />
                              Offer Spectator Pass
                            </label>
                          </div>

                          {ev.spectator_enabled && (
                            <>
                              <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-purple-400 mb-1">
                                  Spectator Price ($)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={ev.spectator_price ?? 20}
                                  onChange={(e) =>
                                    handleUpdateEventField(idx, 'spectator_price', e.target.value)
                                  }
                                  className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-purple-400 mb-1">
                                  Spectator Spots (0 = ∞)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  value={ev.spectator_capacity ?? 40}
                                  onChange={(e) =>
                                    handleUpdateEventField(
                                      idx,
                                      'spectator_capacity',
                                      e.target.value
                                    )
                                  }
                                  className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                                />
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-8 py-4 rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] text-white font-black uppercase tracking-widest text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
                  >
                    {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    Save &amp; Publish Live Events
                  </button>
                </div>
              </form>
            )}

            {/* SUB-TAB C: RAFFLE TICKET BUNDLE BUILDER */}
            {eventsSubTab === 'raffle' && (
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
                      Configure discounted raffle bundles shown when tapping &ldquo;Buy Raffle Tickets&rdquo; during check-in.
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}