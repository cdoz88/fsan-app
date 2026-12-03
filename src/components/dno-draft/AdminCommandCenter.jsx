'use client';

import { useState, useEffect } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../lib/firebase';
import {
  COLLECTIONS,
  DEFAULT_BRAND_SETTINGS,
  DEMO_PLAYERS_POOL,
  createStarterLocation,
  createStarterBoard,
  generateFourDigitPin,
  extractSleeperDraftId,
  slugify,
  compressImageToDataUrl,
} from './draftUtils';
import {
  Loader2,
  ShieldAlert,
  MapPin,
  Tv,
  Layers,
  Clock,
  Play,
  Eye,
  RefreshCw,
  Plus,
  Trash2,
  LogOut,
  Upload,
  Check,
  Copy,
  ExternalLink,
  Settings,
  LayoutTemplate,
} from 'lucide-react';

export default function AdminCommandCenter() {
  const { data: session, status } = useSession();

  // WordPress Administrator Auth State
  const [isAdmin, setIsAdmin] = useState(false);
  const [isVerifyingRole, setIsVerifyingRole] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Real-Time Firestore State
  const [locations, setLocations] = useState([]);
  const [screens, setScreens] = useState([]);
  const [boards, setBoards] = useState([]);
  const [brandSettings, setBrandSettings] = useState(DEFAULT_BRAND_SETTINGS);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Workspace Navigation State
  const [sidebarMode, setSidebarMode] = useState('venue'); // 'venue' | 'global-brand'
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [venueTab, setVenueTab] = useState('boards'); // 'boards' | 'tvs' | 'curtain'
  const [selectedBoardId, setSelectedBoardId] = useState('');

  // UI Helpers
  const [uploadingKey, setUploadingKey] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [customRevealDateTime, setCustomRevealDateTime] = useState('');

  // Verify WordPress Administrator Role via GraphQL (admin.fsan.com)
  useEffect(() => {
    async function verifyWpAdministrator() {
      if (status !== 'authenticated') {
        setIsAdmin(false);
        return;
      }

      const tokenRoles = (session?.user?.roles || []).map((r) =>
        String(r).toLowerCase()
      );

      if (!session?.user?.token) {
        setIsAdmin(tokenRoles.includes('administrator'));
        return;
      }

      setIsVerifyingRole(true);
      try {
        const roleQuery = `query GetViewerRole { viewer { roles { nodes { name } } } }`;
        const res = await fetch('https://admin.fsan.com/graphql', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.user.token}`,
          },
          body: JSON.stringify({ query: roleQuery }),
        });
        const json = await res.json();
        const liveRoles =
          json?.data?.viewer?.roles?.nodes?.map((r) => r.name.toLowerCase()) ||
          tokenRoles;

        setIsAdmin(liveRoles.includes('administrator'));
      } catch {
        setIsAdmin(tokenRoles.includes('administrator'));
      } finally {
        setIsVerifyingRole(false);
      }
    }

    verifyWpAdministrator();
  }, [status, session]);

  // 1-second clock for live countdown status & TV online indicators
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Subscribe to Firestore collections once verified as Admin
  useEffect(() => {
    if (!isAdmin) return;

    const unsubLocs = onSnapshot(
      collection(db, COLLECTIONS.LOCATIONS),
      async (snap) => {
        if (snap.empty) {
          const starter = createStarterLocation();
          await setDoc(doc(db, COLLECTIONS.LOCATIONS, starter.id), starter);
          return;
        }

        const list = [];
        for (const d of snap.docs) {
          const data = { id: d.id, ...d.data() };
          // Automatically backfill a 4-digit PIN on any existing locations
          if (!data.locationPin) {
            const pin = generateFourDigitPin();
            data.locationPin = pin;
            setDoc(
              doc(db, COLLECTIONS.LOCATIONS, d.id),
              { locationPin: pin },
              { merge: true }
            );
          }
          list.push(data);
        }

        list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setLocations(list);
        setSelectedLocationId((prev) =>
          prev && list.some((l) => l.id === prev) ? prev : list[0]?.id || ''
        );
      }
    );

    const unsubScreens = onSnapshot(
      collection(db, COLLECTIONS.SCREENS),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setScreens(list);
      }
    );

    const unsubBoards = onSnapshot(
      collection(db, COLLECTIONS.BOARDS),
      async (snap) => {
        if (snap.empty) {
          const starter = createStarterBoard();
          await setDoc(doc(db, COLLECTIONS.BOARDS, starter.id), starter);
          return;
        }
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
        setBoards(list);
      }
    );

    const unsubBrand = onSnapshot(
      doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
      (snap) => {
        if (snap.exists()) {
          setBrandSettings((prev) => ({ ...prev, ...snap.data() }));
        }
      }
    );

    return () => {
      unsubLocs();
      unsubScreens();
      unsubBoards();
      unsubBrand();
    };
  }, [isAdmin]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await signIn('credentials', {
        redirect: false,
        username,
        password,
      });
      if (res?.error) {
        setLoginError('Invalid WordPress credentials.');
      }
    } catch {
      setLoginError('Login failed. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const uploadLogoFile = async (file, keyName, onComplete) => {
    if (!file) return;
    setUploadingKey(keyName);
    try {
      const cleanName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '')}`;
      const storageRef = ref(storage, `dno-draft/${keyName}/${cleanName}`);
      const snap = await uploadBytes(storageRef, file);
      const url = await getDownloadURL(snap.ref);
      onComplete(url);
    } catch {
      const dataUrl = await compressImageToDataUrl(file, 560);
      onComplete(dataUrl);
    } finally {
      setUploadingKey('');
    }
  };

  // --- AUTH GATES ---
  if (status === 'loading' || isVerifyingRole) {
    return (
      <div className="min-h-screen bg-[#080c14] flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-amber-400" />
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-[#080c14] flex items-center justify-center p-4">
        <form
          onSubmit={handleAdminLogin}
          className="w-full max-w-md bg-[#0f172a] border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-5"
        >
          <div className="text-center space-y-2">
            <img
              src="/images/dno/DNO-Logo_Logo.webp"
              alt="Draft Night Out"
              className="h-14 mx-auto object-contain"
            />
            <h1 className="text-xl font-black uppercase tracking-wide text-white">
              Signage & Draft Control Room
            </h1>
            <p className="text-xs text-slate-400">
              Sign in with your WordPress Administrator account (admin.fsan.com)
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-300 font-semibold text-center">
              {loginError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              WordPress Username or Email
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition"
          >
            {isLoggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            Sign In to Control Room
          </button>
        </form>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#080c14] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0f172a] border border-rose-500/40 rounded-2xl p-8 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-black uppercase text-white">
            Administrator Access Required
          </h2>
          <p className="text-xs text-slate-400">
            Signed in as <strong>{session?.user?.email}</strong>, which does not
            have the WordPress Administrator role.
          </p>
          <button
            onClick={() => signOut({ redirect: false })}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
          >
            Sign Out & Switch Account
          </button>
        </div>
      </div>
    );
  }

  // --- DERIVED VENUE SELECTIONS ---
  const activeLocation =
    locations.find((l) => l.id === selectedLocationId) || locations[0];

  // Boards shown inside this Venue (assigned to this Venue OR Global/Unassigned)
  const venueBoards = boards.filter(
    (b) => !b.locationId || b.locationId === activeLocation?.id
  );

  const activeBoard =
    venueBoards.find((b) => b.id === selectedBoardId) || venueBoards[0] || null;

  const venueScreens = screens.filter(
    (s) => s.paired && s.locationId === activeLocation?.id
  );

  const onlineVenueScreensCount = venueScreens.filter(
    (s) => nowMs - (s.lastSeenAt || 0) < 65000
  ).length;

  const isLocationCurtainLive =
    activeLocation?.countdownEnabled &&
    (activeLocation?.holdBeforeCountdown ||
      (activeLocation?.revealAt && nowMs < activeLocation.revealAt));

  const remainingSeconds = activeLocation?.revealAt
    ? Math.max(0, Math.ceil((activeLocation.revealAt - nowMs) / 1000))
    : 0;

  const formatCountdownMini = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // --- CRUD HANDLERS: VENUES & CURTAIN ---
  const updateLocation = async (locId, patch) => {
    await setDoc(
      doc(db, COLLECTIONS.LOCATIONS, locId),
      { ...patch, updatedAt: Date.now() },
      { merge: true }
    );
  };

  const handleCreateLocation = async () => {
    const name = prompt(
      'Enter Venue / Location Name (e.g., JerZee\'s Canton, OH):'
    );
    if (!name) return;
    const loc = createStarterLocation({ name });
    await setDoc(doc(db, COLLECTIONS.LOCATIONS, loc.id), loc);
    setSelectedLocationId(loc.id);
    setSidebarMode('venue');
  };

  const handleDeleteLocation = async (locId) => {
    if (locations.length <= 1) return;
    if (
      !confirm(
        'Delete this Venue? Connected TVs at this venue will return to the 4-digit PIN screen.'
      )
    )
      return;
    await deleteDoc(doc(db, COLLECTIONS.LOCATIONS, locId));
  };

  const handleStartQuickCountdown = async (seconds) => {
    if (!activeLocation) return;
    await updateLocation(activeLocation.id, {
      countdownEnabled: true,
      holdBeforeCountdown: false,
      revealAt: Date.now() + seconds * 1000,
    });
  };

  const handleHoldWelcomeCurtain = async () => {
    if (!activeLocation) return;
    await updateLocation(activeLocation.id, {
      countdownEnabled: true,
      holdBeforeCountdown: true,
      revealAt: 0,
    });
  };

  const handleRevealAllImmediately = async () => {
    if (!activeLocation) return;
    await updateLocation(activeLocation.id, {
      countdownEnabled: false,
      holdBeforeCountdown: false,
      revealAt: 0,
    });
  };

  const handleScheduleExactTime = async () => {
    if (!activeLocation || !customRevealDateTime) return;
    const ts = new Date(customRevealDateTime).getTime();
    if (isNaN(ts)) return;
    await updateLocation(activeLocation.id, {
      countdownEnabled: true,
      holdBeforeCountdown: false,
      revealAt: ts,
    });
  };

  // --- CRUD HANDLERS: DRAFT BOARDS ---
  const updateBoard = async (boardId, patch) => {
    await setDoc(
      doc(db, COLLECTIONS.BOARDS, boardId),
      { ...patch, updatedAt: Date.now() },
      { merge: true }
    );
  };

  const handleCreateBoardInVenue = async () => {
    if (!activeLocation) return;
    const idx = venueBoards.length + 1;
    const fresh = createStarterBoard({
      id: `board-${Date.now().toString(36)}`,
      title: `${activeLocation.name.split(',')[0]} — League ${idx}`,
      slug: `${slugify(activeLocation.name.split(',')[0], 'venue')}-league-${idx}`,
      locationId: activeLocation.id,
      demoPickCount: 0,
    });
    await setDoc(doc(db, COLLECTIONS.BOARDS, fresh.id), fresh);
    setSelectedBoardId(fresh.id);
    setVenueTab('boards');
  };

  const handleDuplicateBoard = async (sourceBoard) => {
    const nextNum = venueBoards.length + 1;
    const newId = `board-${Date.now().toString(36)}`;
    const copyTitle = `${sourceBoard.title} (Copy)`;
    const duplicated = {
      ...sourceBoard,
      id: newId,
      title: copyTitle,
      slug: `${slugify(sourceBoard.slug || sourceBoard.title, 'board')}-${nextNum}`,
      locationId: activeLocation?.id || sourceBoard.locationId || '',
      sleeperUrl: '',
      sleeperDraftId: '',
      demoPickCount: 0,
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, COLLECTIONS.BOARDS, newId), duplicated);
    setSelectedBoardId(newId);
  };

  const handleDeleteBoard = async (boardId) => {
    if (boards.length <= 1) return;
    if (!confirm('Delete this Draft Board permanently?')) return;
    await deleteDoc(doc(db, COLLECTIONS.BOARDS, boardId));
  };

  // --- CRUD HANDLERS: CONNECTED TV SCREENS ---
  const updateScreen = async (screenId, patch) => {
    await setDoc(doc(db, COLLECTIONS.SCREENS, screenId), patch, {
      merge: true,
    });
  };

  const handleSendAllTvsToMenu = async () => {
    await Promise.all(
      venueScreens.map((s) => updateScreen(s.id, { pickerOpen: true }))
    );
  };

  const handleReloadAllTvs = async () => {
    await Promise.all(
      venueScreens.map((s) =>
        updateScreen(s.id, { reloadNonce: (s.reloadNonce || 0) + 1 })
      )
    );
  };

  const handleDisconnectScreen = async (screenId) => {
    if (
      !confirm(
        'Disconnect this TV? It will return to the 4-digit Venue Code keypad.'
      )
    )
      return;
    await updateScreen(screenId, {
      paired: false,
      locationId: '',
      boardId: '',
      pickerOpen: true,
    });
  };

  return (
    <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col">
      {/* Slim Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0b111e]/95 backdrop-blur-md border-b border-slate-800 px-5 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp'}
              alt="DNO"
              className="h-8 object-contain"
            />
            <div>
              <h1 className="text-sm md:text-base font-black uppercase tracking-wider text-white">
                DNO Venue & Draft Command Center
              </h1>
              <p className="text-[11px] text-slate-400">
                Smart TV Setup URL:{' '}
                <span className="font-mono text-amber-300">
                  {typeof window !== 'undefined'
                    ? window.location.origin.replace(/^https?:\/\//, '')
                    : 'board.draftnightout.com'}
                </span>{' '}
                &bull; Logged in as {session?.user?.name || session?.user?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/tv"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition"
            >
              Open TV Simulator <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={() => signOut({ redirect: false })}
              title="Sign Out"
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Workspace */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 p-5">
        {/* =========================================================
            LEFT SIDEBAR: VENUES LIST + GLOBAL DEFAULTS
           ========================================================= */}
        <aside className="lg:col-span-3 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                Event Venues ({locations.length})
              </span>
              <button
                type="button"
                onClick={handleCreateLocation}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
              >
                <Plus className="w-3.5 h-3.5" /> Add Venue
              </button>
            </div>

            <div className="space-y-2">
              {locations.map((loc) => {
                const isSelected =
                  sidebarMode === 'venue' && loc.id === activeLocation?.id;
                const tvCount = screens.filter(
                  (s) => s.paired && s.locationId === loc.id
                ).length;
                const boardCount = boards.filter(
                  (b) => !b.locationId || b.locationId === loc.id
                ).length;
                const curtainActive =
                  loc.countdownEnabled &&
                  (loc.holdBeforeCountdown ||
                    (loc.revealAt && nowMs < loc.revealAt));

                return (
                  <div
                    key={loc.id}
                    onClick={() => {
                      setSelectedLocationId(loc.id);
                      setSidebarMode('venue');
                    }}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                      isSelected
                        ? 'bg-slate-800/95 border-amber-400 shadow-lg shadow-amber-500/5'
                        : 'bg-[#0f172a]/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-white truncate flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="truncate">{loc.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {boardCount} Boards &bull; {tvCount} TVs
                        </div>
                      </div>

                      {/* 4-Digit Venue PIN Pill */}
                      <div className="px-2 py-1 rounded-lg bg-slate-950 border border-amber-400/40 font-mono font-black text-xs text-amber-300 tracking-wider shrink-0">
                        {loc.locationPin || '----'}
                      </div>
                    </div>

                    {curtainActive && (
                      <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                        {loc.holdBeforeCountdown
                          ? 'Welcome Screen Held'
                          : 'Countdown Running'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Global Brand Settings Switcher */}
          <div className="pt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setSidebarMode('global-brand')}
              className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition ${
                sidebarMode === 'global-brand'
                  ? 'bg-slate-800 border-sky-400 text-white'
                  : 'bg-[#0f172a]/70 border-slate-800 hover:border-slate-700 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-sky-400" />
                <div>
                  <div className="text-xs font-black uppercase tracking-wider">
                    Global Brand Defaults
                  </div>
                  <div className="text-[11px] text-slate-400">
                    DNO corner logo, density & audio
                  </div>
                </div>
              </div>
            </button>
          </div>
        </aside>

        {/* =========================================================
            RIGHT MAIN PANE: VENUE WORKSPACE OR GLOBAL DEFAULTS
           ========================================================= */}
        <main className="lg:col-span-9 space-y-5">
          {sidebarMode === 'global-brand' ? (
            /* --- GLOBAL HOST BRAND SETTINGS --- */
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
                    onChange={(e) =>
                      setDoc(
                        doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
                        { ...brandSettings, brandLogoUrl: e.target.value },
                        { merge: true }
                      )
                    }
                    className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-sm text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
                    <Upload className="w-4 h-4" />
                    {uploadingKey === 'global-brand'
                      ? 'Uploading...'
                      : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        uploadLogoFile(
                          e.target.files?.[0],
                          'global-brand',
                          (url) =>
                            setDoc(
                              doc(
                                db,
                                COLLECTIONS.CONFIG,
                                COLLECTIONS.GLOBAL_BRAND_DOC
                              ),
                              { ...brandSettings, brandLogoUrl: url },
                              { merge: true }
                            )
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
                    onChange={(e) =>
                      setDoc(
                        doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
                        { ...brandSettings, cornerPosition: e.target.value },
                        { merge: true }
                      )
                    }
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
                    onChange={(e) =>
                      setDoc(
                        doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
                        { ...brandSettings, cardDensity: e.target.value },
                        { merge: true }
                      )
                    }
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
                    Plays a 3-note chime when &ldquo;The Pick Is In!&rdquo;
                    spotlight appears.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(brandSettings.soundEnabled)}
                  onChange={(e) =>
                    setDoc(
                      doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
                      { ...brandSettings, soundEnabled: e.target.checked },
                      { merge: true }
                    )
                  }
                  className="w-5 h-5 accent-amber-400"
                />
              </label>
            </section>
          ) : (
            activeLocation && (
              <>
                {/* =========================================================
                    1. ALWAYS-VISIBLE VENUE HEADER + 4-DIGIT PIN + SHOW BAR
                   ========================================================= */}
                <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
                  {/* Top Row: Venue Title + Prominent 4-Digit Venue TV Code */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-[220px] flex-1">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="text"
                          value={activeLocation.name || ''}
                          onChange={(e) =>
                            updateLocation(activeLocation.id, {
                              name: e.target.value,
                            })
                          }
                          className="text-xl md:text-2xl font-black text-white bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 outline-none"
                        />
                        {locations.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteLocation(activeLocation.id)
                            }
                            title="Delete Venue"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {venueBoards.length} Draft Boards in TV Menu &bull;{' '}
                        {onlineVenueScreensCount}/{venueScreens.length} TVs
                        Online
                      </p>
                    </div>

                    {/* Prominent 4-Digit Venue Code Card */}
                    <div className="flex items-center gap-3 bg-slate-950 border-2 border-amber-400/50 rounded-2xl px-4 py-2 shadow-lg shadow-amber-500/5">
                      <div>
                        <div className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-400">
                          4-Digit Venue TV Code
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <input
                            type="text"
                            maxLength={4}
                            value={activeLocation.locationPin || ''}
                            onChange={(e) => {
                              const digits = e.target.value
                                .replace(/\D/g, '')
                                .slice(0, 4);
                              updateLocation(activeLocation.id, {
                                locationPin: digits,
                              });
                            }}
                            className="w-20 bg-transparent font-mono text-2xl font-black tracking-[0.18em] text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            title="Generate random 4-digit code"
                            onClick={() =>
                              updateLocation(activeLocation.id, {
                                locationPin: generateFourDigitPin(),
                              })
                            }
                            className="p-1 rounded text-slate-500 hover:text-amber-300"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const msg = `Draft Night Out TV Setup — ${activeLocation.name}\n1. Open the TV browser to: ${window.location.origin}\n2. Enter 4-Digit Venue Code: ${activeLocation.locationPin}\n3. Click the League Board for that TV! (Move remote anytime to click "← Switch League")`;
                          navigator.clipboard.writeText(msg);
                          setCopiedId(`pin-${activeLocation.id}`);
                          setTimeout(() => setCopiedId(''), 2200);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider transition"
                      >
                        {copiedId === `pin-${activeLocation.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy Setup Text
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Slim Live Showtime Control Strip */}
                  <div className="pt-3.5 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs font-bold text-slate-300">
                        Venue Screen Mode:
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider border ${
                          isLocationCurtainLive
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        }`}
                      >
                        {isLocationCurtainLive
                          ? activeLocation.holdBeforeCountdown
                            ? 'Welcome Screen Held'
                            : `Counting Down (${formatCountdownMini(
                                remainingSeconds
                              )})`
                          : 'Live Draft Boards Active'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleHoldWelcomeCurtain}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white"
                      >
                        Hold Welcome
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartQuickCountdown(600)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
                      >
                        10:00
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartQuickCountdown(300)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
                      >
                        5:00
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartQuickCountdown(60)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
                      >
                        1:00
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartQuickCountdown(15)}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-xs font-black text-purple-200"
                      >
                        15s Test
                      </button>
                      <button
                        type="button"
                        onClick={handleRevealAllImmediately}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" /> Reveal Now
                      </button>
                    </div>
                  </div>
                </section>

                {/* =========================================================
                    2. VENUE SUB-TABS NAVIGATION
                   ========================================================= */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
                  <button
                    type="button"
                    onClick={() => setVenueTab('boards')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                      venueTab === 'boards'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    1. Venue Draft Boards ({venueBoards.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setVenueTab('tvs')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                      venueTab === 'tvs'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <Tv className="w-4 h-4" />
                    2. Connected TVs ({venueScreens.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setVenueTab('curtain')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                      venueTab === 'curtain'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <LayoutTemplate className="w-4 h-4" />
                    3. Pre-Draft Welcome & Schedule
                  </button>
                </div>

                {/* =========================================================
                    SUB-TAB 1: VENUE DRAFT BOARDS & SPONSORS
                   ========================================================= */}
                {venueTab === 'boards' && (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                    {/* Venue Board List */}
                    <div className="xl:col-span-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                          {activeLocation.name} Menu
                        </span>
                        <button
                          type="button"
                          onClick={handleCreateBoardInVenue}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
                        >
                          <Plus className="w-3.5 h-3.5" /> New Board
                        </button>
                      </div>

                      <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                        {venueBoards.map((b) => {
                          const isSel = b.id === activeBoard?.id;
                          const isGlobal = !b.locationId;
                          return (
                            <div
                              key={b.id}
                              onClick={() => setSelectedBoardId(b.id)}
                              className={`p-3.5 rounded-xl border cursor-pointer transition ${
                                isSel
                                  ? 'bg-slate-800 border-amber-400/70'
                                  : 'bg-[#0f172a] border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-white truncate">
                                  {b.title}
                                </span>
                                <span
                                  className={`text-[9px] px-2 py-0.5 rounded font-black uppercase shrink-0 ${
                                    b.sleeperDraftId
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-slate-700 text-slate-300'
                                  }`}
                                >
                                  {b.sleeperDraftId ? 'Sleeper' : 'Demo'}
                                </span>
                              </div>

                              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                                <span className="truncate">
                                  {isGlobal
                                    ? '🌎 Shared (All Venues)'
                                    : b.sponsorName
                                    ? `Sponsor: ${b.sponsorName}`
                                    : `/${b.slug}`}
                                </span>
                                <button
                                  type="button"
                                  title="Duplicate this board (keeps sponsor logo)"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDuplicateBoard(b);
                                  }}
                                  className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-slate-300 text-[10px] font-bold"
                                >
                                  Duplicate
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Board Editor */}
                    {activeBoard && (
                      <div className="xl:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                          <div>
                            <h3 className="text-lg font-black text-white">
                              {activeBoard.title}
                            </h3>
                            <p className="text-xs text-slate-400">
                              Appears on the TV selection menu when staff enter
                              code{' '}
                              <strong className="text-amber-300 font-mono">
                                {activeLocation.locationPin}
                              </strong>
                              .
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(
                                  `${window.location.origin}/${activeBoard.slug}`
                                );
                                setCopiedId(activeBoard.id);
                                setTimeout(() => setCopiedId(''), 2000);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                            >
                              {copiedId === activeBoard.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />{' '}
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" /> Direct Link
                                </>
                              )}
                            </button>

                            <a
                              href={`/${activeBoard.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
                            >
                              Preview <ExternalLink className="w-3.5 h-3.5" />
                            </a>

                            {boards.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteBoard(activeBoard.id)
                                }
                                className="p-2 rounded-lg text-rose-400 hover:bg-rose-950/50"
                                title="Delete Board"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                              League / Board Display Title
                            </label>
                            <input
                              type="text"
                              value={activeBoard.title || ''}
                              onChange={(e) =>
                                updateBoard(activeBoard.id, {
                                  title: e.target.value,
                                })
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                              Assigned Venue
                            </label>
                            <select
                              value={activeBoard.locationId || ''}
                              onChange={(e) =>
                                updateBoard(activeBoard.id, {
                                  locationId: e.target.value,
                                })
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                            >
                              <option value="">All Venues (Shared)</option>
                              {locations.map((loc) => (
                                <option key={loc.id} value={loc.id}>
                                  {loc.name} ({loc.locationPin})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                              Direct Share Slug
                            </label>
                            <input
                              type="text"
                              value={activeBoard.slug || ''}
                              onChange={(e) =>
                                updateBoard(activeBoard.id, {
                                  slug: slugify(e.target.value, 'board'),
                                })
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1">
                            Sleeper Draft URL or Draft ID
                          </label>
                          <input
                            type="text"
                            value={activeBoard.sleeperUrl || ''}
                            onChange={(e) =>
                              updateBoard(activeBoard.id, {
                                sleeperUrl: e.target.value,
                                sleeperDraftId: extractSleeperDraftId(
                                  e.target.value
                                ),
                              })
                            }
                            placeholder="https://sleeper.com/draft/nfl/112485920184920..."
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white"
                          />
                          <p className="text-[11px] text-slate-400 mt-1">
                            {activeBoard.sleeperDraftId
                              ? `Connected to Sleeper Draft ID: ${activeBoard.sleeperDraftId}`
                              : 'Leave blank before draft night to display sample preview picks.'}
                          </p>
                        </div>

                        {/* Per-Board Sponsor Branding */}
                        <div className="pt-4 border-t border-slate-800 space-y-4">
                          <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
                            League Sponsor Logo (Top-Right of This Board)
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-slate-300 mb-1">
                                Sponsor Name
                              </label>
                              <input
                                type="text"
                                value={activeBoard.sponsorName || ''}
                                onChange={(e) =>
                                  updateBoard(activeBoard.id, {
                                    sponsorName: e.target.value,
                                  })
                                }
                                placeholder="e.g., JerZee's Sports Grille"
                                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-300 mb-1">
                                Tagline Above Logo
                              </label>
                              <input
                                type="text"
                                value={activeBoard.sponsorTagline || ''}
                                onChange={(e) =>
                                  updateBoard(activeBoard.id, {
                                    sponsorTagline: e.target.value,
                                  })
                                }
                                placeholder="Presented By"
                                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                              />
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                            <input
                              type="text"
                              value={activeBoard.sponsorLogoUrl || ''}
                              onChange={(e) =>
                                updateBoard(activeBoard.id, {
                                  sponsorLogoUrl: e.target.value,
                                })
                              }
                              placeholder="Sponsor Logo URL or upload image..."
                              className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                            />
                            <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
                              <Upload className="w-4 h-4" />
                              {uploadingKey === 'board-sponsor'
                                ? 'Uploading...'
                                : 'Upload Logo'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  uploadLogoFile(
                                    e.target.files?.[0],
                                    'board-sponsor',
                                    (url) =>
                                      updateBoard(activeBoard.id, {
                                        sponsorLogoUrl: url,
                                      })
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>

                        {/* Per-Board Countdown Bypass + Preview Rounds/Pick Simulator */}
                        <div className="pt-4 border-t border-slate-800 space-y-3">
                          <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer">
                            <div>
                              <div className="text-xs font-bold text-white">
                                Bypass Venue Countdown Curtain for This League
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Allows this specific league&apos;s TV to show
                                its grid early while the rest of the venue stays
                                on the countdown screen.
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={Boolean(
                                activeBoard.bypassLocationCountdown
                              )}
                              onChange={(e) =>
                                updateBoard(activeBoard.id, {
                                  bypassLocationCountdown: e.target.checked,
                                })
                              }
                              className="w-4 h-4 accent-amber-400"
                            />
                          </label>

                          {!activeBoard.sleeperDraftId && (
                            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold text-slate-300">
                                  Demo Rounds:
                                </span>
                                <select
                                  value={activeBoard.roundsCount || 10}
                                  onChange={(e) =>
                                    updateBoard(activeBoard.id, {
                                      roundsCount: Number(e.target.value),
                                    })
                                  }
                                  className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white"
                                >
                                  <option value={10}>10 Rounds</option>
                                  <option value={12}>12 Rounds</option>
                                  <option value={15}>15 Rounds</option>
                                  <option value={16}>16 Rounds</option>
                                </select>
                                <span className="text-xs text-slate-400">
                                  ({activeBoard.demoPickCount || 0} sample picks
                                  shown)
                                </span>
                              </div>

                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBoard(activeBoard.id, {
                                      demoPickCount: Math.min(
                                        (activeBoard.demoPickCount || 0) + 1,
                                        DEMO_PLAYERS_POOL.length
                                      ),
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black"
                                >
                                  + Simulate Pick
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBoard(activeBoard.id, {
                                      demoPickCount: 0,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                                >
                                  Reset
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    SUB-TAB 2: CONNECTED VENUE SMART TVS
                   ========================================================= */}
                {venueTab === 'tvs' && (
                  <section className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black uppercase tracking-wider text-white">
                          Smart TVs Connected to {activeLocation.name} (
                          {venueScreens.length})
                        </h3>
                        <p className="text-xs text-slate-400">
                          TVs appear here automatically as venue staff enter
                          code{' '}
                          <strong className="font-mono text-amber-300">
                            {activeLocation.locationPin}
                          </strong>
                          .
                        </p>
                      </div>

                      {venueScreens.length > 0 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSendAllTvsToMenu}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-300"
                          >
                            Send All TVs to League Menu
                          </button>
                          <button
                            type="button"
                            onClick={handleReloadAllTvs}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                          >
                            Reload All TVs
                          </button>
                        </div>
                      )}
                    </div>

                    {venueScreens.length === 0 ? (
                      <div className="p-12 text-center space-y-2">
                        <Tv className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                        <div className="text-sm font-bold text-slate-200">
                          No TVs Connected to {activeLocation.name} Yet
                        </div>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                          Have the venue open{' '}
                          <strong className="text-slate-200 font-mono">
                            board.draftnightout.com
                          </strong>{' '}
                          on each Smart TV, punch in{' '}
                          <strong className="text-amber-300 font-mono">
                            {activeLocation.locationPin}
                          </strong>
                          , and click a league board.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800">
                        {venueScreens.map((scr) => {
                          const isOnline =
                            nowMs - (scr.lastSeenAt || 0) < 65000;
                          return (
                            <div
                              key={scr.id}
                              className="p-4 px-6 flex flex-wrap items-center justify-between gap-4"
                            >
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <span
                                  title={isOnline ? 'Online' : 'Offline'}
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                                  }`}
                                />
                                <div>
                                  <input
                                    type="text"
                                    value={scr.name || ''}
                                    onChange={(e) =>
                                      updateScreen(scr.id, {
                                        name: e.target.value,
                                        autoNamed: false,
                                      })
                                    }
                                    className="font-bold text-sm text-white bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 outline-none"
                                  />
                                  <div className="text-[11px] text-slate-400">
                                    {isOnline ? 'Online' : 'Offline'}
                                    {scr.pickerOpen
                                      ? ' • Viewing League Selection Menu'
                                      : ''}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={scr.boardId || ''}
                                  onChange={(e) =>
                                    updateScreen(scr.id, {
                                      boardId: e.target.value,
                                      pickerOpen: false,
                                    })
                                  }
                                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-bold text-white"
                                >
                                  <option value="">-- Venue Standby --</option>
                                  {venueBoards.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.title}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateScreen(scr.id, { pickerOpen: true })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-300"
                                >
                                  League Menu
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateScreen(scr.id, {
                                      identifyUntil: Date.now() + 6000,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
                                >
                                  <Eye className="w-3.5 h-3.5" /> Identify
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateScreen(scr.id, {
                                      reloadNonce: (scr.reloadNonce || 0) + 1,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" /> Reload
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDisconnectScreen(scr.id)}
                                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50"
                                  title="Disconnect TV"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* =========================================================
                    SUB-TAB 3: PRE-DRAFT WELCOME CURTAIN & EXACT SCHEDULER
                   ========================================================= */}
                {venueTab === 'curtain' && (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <section className="xl:col-span-7 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
                      <div>
                        <h3 className="text-base font-black uppercase tracking-wide text-white">
                          Pre-Draft Welcome & Countdown Settings
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Displayed across all TVs in {activeLocation.name}{' '}
                          whenever Hold Welcome or a Countdown is active.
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
                            updateLocation(activeLocation.id, {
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
                            updateLocation(activeLocation.id, {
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
                              updateLocation(activeLocation.id, {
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
                                uploadLogoFile(
                                  e.target.files?.[0],
                                  'loc-sponsor',
                                  (url) =>
                                    updateLocation(activeLocation.id, {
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
                            onChange={(e) =>
                              setCustomRevealDateTime(e.target.value)
                            }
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
                              brandSettings?.brandLogoUrl ||
                              '/images/dno/DNO-Logo_Logo.webp'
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
                          {activeLocation.welcomeHeadline ||
                            'Welcome to Draft Night Out'}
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
                )}
              </>
            )
          )}
        </main>
      </div>
    </div>
  );
}