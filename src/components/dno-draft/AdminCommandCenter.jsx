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
} from 'lucide-react';

export default function AdminCommandCenter() {
  const { data: session, status } = useSession();

  // Auth & WP Admin role state
  const [isAdmin, setIsAdmin] = useState(false);
  const [isVerifyingRole, setIsVerifyingRole] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Firestore data
  const [locations, setLocations] = useState([]);
  const [screens, setScreens] = useState([]);
  const [boards, setBoards] = useState([]);
  const [brandSettings, setBrandSettings] = useState(DEFAULT_BRAND_SETTINGS);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // UI Navigation
  const [activeTab, setActiveTab] = useState('locations'); // 'locations' | 'boards' | 'brand'
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [selectedBoardId, setSelectedBoardId] = useState('');

  // Pairing & Upload helpers
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [pairNameInput, setPairNameInput] = useState('');
  const [pairBoardId, setPairBoardId] = useState('');
  const [pairFeedback, setPairFeedback] = useState('');
  const [uploadingKey, setUploadingKey] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [customRevealDateTime, setCustomRevealDateTime] = useState('');

  // Verify WordPress Administrator Role via GraphQL (matches src/app/admin/ads/page.jsx)
  useEffect(() => {
    async function verifyWpAdministrator() {
      if (status !== 'authenticated') {
        setIsAdmin(false);
        return;
      }

      // Fast check on session roles + live GraphQL check against admin.fsan.com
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

  // Live clock for countdown status & TV online heartbeat indicators
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Subscribe to Firestore collections once verified as Admin
  useEffect(() => {
    if (!isAdmin) return;

    const unsubLocs = onSnapshot(collection(db, COLLECTIONS.LOCATIONS), async (snap) => {
      if (snap.empty) {
        const starter = createStarterLocation();
        await setDoc(doc(db, COLLECTIONS.LOCATIONS, starter.id), starter);
        return;
      }
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setLocations(list);
      setSelectedLocationId((prev) =>
        prev && list.some((l) => l.id === prev) ? prev : list[0]?.id || ''
      );
    });

    const unsubScreens = onSnapshot(collection(db, COLLECTIONS.SCREENS), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setScreens(list);
    });

    const unsubBoards = onSnapshot(collection(db, COLLECTIONS.BOARDS), async (snap) => {
      if (snap.empty) {
        const starter = createStarterBoard();
        await setDoc(doc(db, COLLECTIONS.BOARDS, starter.id), starter);
        return;
      }
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      setBoards(list);
      setSelectedBoardId((prev) =>
        prev && list.some((b) => b.id === prev) ? prev : list[0]?.id || ''
      );
    });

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
            Signed in as <strong>{session?.user?.email}</strong>, which does not have the WordPress Administrator role.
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

  // --- ACTIVE SELECTIONS ---
  const activeLocation =
    locations.find((l) => l.id === selectedLocationId) || locations[0];
  const activeBoard =
    boards.find((b) => b.id === selectedBoardId) || boards[0];

  const unpairedScreens = screens.filter((s) => !s.paired);
  const locationScreens = screens.filter(
    (s) => s.paired && s.locationId === activeLocation?.id
  );

  // --- ACTIONS: LOCATIONS & COUNTDOWN ---
  const updateLocation = async (locId, patch) => {
    await setDoc(
      doc(db, COLLECTIONS.LOCATIONS, locId),
      { ...patch, updatedAt: Date.now() },
      { merge: true }
    );
  };

  const handleCreateLocation = async () => {
    const name = prompt('Enter Location / Venue Name (e.g., Main Taproom, VIP Patio):');
    if (!name) return;
    const loc = createStarterLocation({ name });
    await setDoc(doc(db, COLLECTIONS.LOCATIONS, loc.id), loc);
    setSelectedLocationId(loc.id);
  };

  const handleDeleteLocation = async (locId) => {
    if (locations.length <= 1) return;
    if (!confirm('Delete this Location? Screens inside it will remain paired but unassigned.')) return;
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

  // --- ACTIONS: PAIRING & SCREENS ---
  const handlePairScreenByCode = async (e) => {
    e.preventDefault();
    if (!activeLocation) return;
    const cleanCode = pairCodeInput.trim();
    const match = screens.find((s) => String(s.pairingCode) === cleanCode);
    if (!match) {
      setPairFeedback(`No waiting TV found with code "${cleanCode}". Make sure /tv is open on the TV.`);
      return;
    }

    await setDoc(
      doc(db, COLLECTIONS.SCREENS, match.id),
      {
        paired: true,
        name: pairNameInput.trim() || `Screen ${locationScreens.length + 1}`,
        locationId: activeLocation.id,
        boardId: pairBoardId || boards[0]?.id || '',
        updatedAt: Date.now(),
      },
      { merge: true }
    );

    setPairCodeInput('');
    setPairNameInput('');
    setPairFeedback('TV paired & live!');
    setTimeout(() => setPairFeedback(''), 3000);
  };

  const updateScreen = async (screenId, patch) => {
    await setDoc(doc(db, COLLECTIONS.SCREENS, screenId), patch, { merge: true });
  };

  const handleIdentifyScreen = async (screenId) => {
    await updateScreen(screenId, { identifyUntil: Date.now() + 6000 });
  };

  const handleRemoteReloadScreen = async (screen) => {
    await updateScreen(screen.id, { reloadNonce: (screen.reloadNonce || 0) + 1 });
  };

  const handleUnpairScreen = async (screenId) => {
    if (!confirm('Unpair this TV screen? It will return to its 4-digit pairing code screen.')) return;
    await updateScreen(screenId, {
      paired: false,
      locationId: '',
      boardId: '',
    });
  };

  // --- ACTIONS: DRAFT BOARDS ---
  const updateBoard = async (boardId, patch) => {
    await setDoc(
      doc(db, COLLECTIONS.BOARDS, boardId),
      { ...patch, updatedAt: Date.now() },
      { merge: true }
    );
  };

  const handleCreateBoard = async () => {
    const idx = boards.length + 1;
    const fresh = createStarterBoard({
      id: `board-${Date.now().toString(36)}`,
      title: `League Board ${idx}`,
      slug: `league-${idx}`,
      demoPickCount: 0,
    });
    await setDoc(doc(db, COLLECTIONS.BOARDS, fresh.id), fresh);
    setSelectedBoardId(fresh.id);
  };

  const handleDeleteBoard = async (boardId) => {
    if (boards.length <= 1) return;
    if (!confirm('Delete this Draft Board permanently?')) return;
    await deleteDoc(doc(db, COLLECTIONS.BOARDS, boardId));
  };

  const isLocationCurtainLive =
    activeLocation?.countdownEnabled &&
    (activeLocation?.holdBeforeCountdown ||
      (activeLocation?.revealAt && nowMs < activeLocation.revealAt));

  return (
    <div className="min-h-screen bg-[#080c14] text-slate-100">
      {/* Top Command Navigation */}
      <header className="sticky top-0 z-30 bg-[#0d1424]/95 backdrop-blur-md border-b border-slate-800 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp'}
              alt="DNO"
              className="h-9 object-contain"
            />
            <div>
              <h1 className="text-base md:text-lg font-black uppercase tracking-wide text-white">
                DNO Signage & Draft Command Center
              </h1>
              <p className="text-[11px] text-slate-400">
                TV Receiver URL: <span className="font-mono text-amber-300">/tv</span> &bull; Logged in as {session?.user?.name || session?.user?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('locations')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                activeTab === 'locations'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <MapPin className="w-4 h-4" />
              Locations & Screens ({screens.filter((s) => s.paired).length})
            </button>

            <button
              onClick={() => setActiveTab('boards')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                activeTab === 'boards'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Layers className="w-4 h-4" />
              Draft Boards ({boards.length})
            </button>

            <button
              onClick={() => setActiveTab('brand')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                activeTab === 'brand'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Settings className="w-4 h-4" />
              Global Brand
            </button>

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

      <main className="max-w-7xl mx-auto p-6">
        {/* =========================================================
            TAB 1: LOCATIONS, PRE-DRAFT COUNTDOWN & TV SCREENS
           ========================================================= */}
        {activeTab === 'locations' && activeLocation && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar: Locations List */}
            <aside className="lg:col-span-3 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Event Locations
                </span>
                <button
                  onClick={handleCreateLocation}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
                >
                  <Plus className="w-3.5 h-3.5" /> New
                </button>
              </div>

              <div className="space-y-2">
                {locations.map((loc) => {
                  const count = screens.filter(
                    (s) => s.paired && s.locationId === loc.id
                  ).length;
                  const active = loc.id === activeLocation.id;
                  return (
                    <div
                      key={loc.id}
                      onClick={() => setSelectedLocationId(loc.id)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition ${
                        active
                          ? 'bg-slate-800 border-amber-400/70'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-bold text-sm text-white truncate">
                        {loc.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center justify-between">
                        <span>{count} Paired TVs</span>
                        {loc.countdownEnabled && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold uppercase">
                            Curtain Active
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Detected Unpaired TVs Helper */}
              {unpairedScreens.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-950/25 border border-amber-500/30 space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Waiting TVs Detected ({unpairedScreens.length})
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Click a code below to auto-fill the pairing box:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {unpairedScreens.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setPairCodeInput(String(u.pairingCode))}
                        className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 font-mono font-black text-xs text-amber-200"
                      >
                        {u.pairingCode}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {/* Right Main Column: Location Countdown Curtain + Screens Table */}
            <div className="lg:col-span-9 space-y-6">
              {/* Location Header & Pre-Draft Countdown Controller */}
              <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                    <input
                      type="text"
                      value={activeLocation.name || ''}
                      onChange={(e) =>
                        updateLocation(activeLocation.id, { name: e.target.value })
                      }
                      className="text-xl font-black bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 outline-none text-white"
                    />
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${
                        isLocationCurtainLive
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      }`}
                    >
                      {isLocationCurtainLive
                        ? activeLocation.holdBeforeCountdown
                          ? 'Showing Welcome Hold Screen'
                          : `Counting Down (${Math.max(
                              0,
                              Math.ceil((activeLocation.revealAt - nowMs) / 1000)
                            )}s left)`
                        : 'TVs Showing Individual Draft Boards'}
                    </span>
                  </div>

                  {locations.length > 1 && (
                    <button
                      onClick={() => handleDeleteLocation(activeLocation.id)}
                      className="text-xs text-rose-400 hover:text-rose-300 font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Location
                    </button>
                  )}
                </div>

                {/* Synchronized Countdown Action Buttons */}
                <div className="space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    Location-Wide Pre-Draft Welcome & Synchronized Countdown Reveal
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleHoldWelcomeCurtain}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white"
                    >
                      Hold Welcome Screen (Pre-Timer)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartQuickCountdown(600)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
                    >
                      Start 10:00 Countdown
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartQuickCountdown(300)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
                    >
                      Start 5:00 Countdown
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartQuickCountdown(60)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-black text-amber-200"
                    >
                      Start 1:00 Countdown
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartQuickCountdown(15)}
                      className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-xs font-black text-purple-200"
                    >
                      Test 15s Reveal
                    </button>
                    <button
                      type="button"
                      onClick={handleRevealAllImmediately}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Reveal All Boards Now
                    </button>
                  </div>

                  {/* Exact Clock Time Scheduler */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs text-slate-400">Or unlock at exact time:</span>
                    <input
                      type="datetime-local"
                      value={customRevealDateTime}
                      onChange={(e) => setCustomRevealDateTime(e.target.value)}
                      style={{ colorScheme: 'dark' }}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleScheduleExactTime}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
                    >
                      Set Scheduled Reveal
                    </button>
                  </div>
                </div>

                {/* Curtain Branding Customization */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Countdown Headline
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
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Countdown Subheadline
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
                  <div className="md:col-span-2 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <input
                      type="text"
                      value={activeLocation.locationSponsorLogoUrl || ''}
                      onChange={(e) =>
                        updateLocation(activeLocation.id, {
                          locationSponsorLogoUrl: e.target.value,
                        })
                      }
                      placeholder="Location Countdown Sponsor Logo URL (Leave blank to auto-use each board's own sponsor logo)"
                      className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingKey === 'loc-sponsor' ? 'Uploading...' : 'Upload Sponsor'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          uploadLogoFile(e.target.files?.[0], 'loc-sponsor', (url) =>
                            updateLocation(activeLocation.id, {
                              locationSponsorLogoUrl: url,
                            })
                          )
                        }
                      />
                    </label>
                  </div>
                </div>
              </section>

              {/* Pair a New Smart TV into this Location */}
              <section className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Tv className="w-4 h-4 text-emerald-400" />
                  Pair Smart TV to {activeLocation.name}
                </h2>
                <form
                  onSubmit={handlePairScreenByCode}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3"
                >
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={pairCodeInput}
                    onChange={(e) => setPairCodeInput(e.target.value)}
                    placeholder="4-Digit TV Code"
                    className="sm:col-span-3 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm font-mono font-bold text-white"
                  />
                  <input
                    type="text"
                    value={pairNameInput}
                    onChange={(e) => setPairNameInput(e.target.value)}
                    placeholder="Screen Name (e.g., Patio TV 2)"
                    className="sm:col-span-4 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                  />
                  <select
                    value={pairBoardId || boards[0]?.id || ''}
                    onChange={(e) => setPairBoardId(e.target.value)}
                    className="sm:col-span-3 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm text-white"
                  >
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase text-xs py-2.5"
                  >
                    Pair TV
                  </button>
                </form>
                {pairFeedback && (
                  <p className="text-xs font-bold text-amber-300">{pairFeedback}</p>
                )}
              </section>

              {/* Paired TVs in this Location */}
              <section className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">
                    Paired Screens in {activeLocation.name} ({locationScreens.length})
                  </h3>
                </div>

                {locationScreens.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    No screens paired to this location yet. Open <strong className="text-slate-300">/tv</strong> on any Smart TV and enter its 4-digit code above.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800">
                    {locationScreens.map((scr) => {
                      const isOnline = nowMs - (scr.lastSeenAt || 0) < 65000;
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
                                  updateScreen(scr.id, { name: e.target.value })
                                }
                                className="font-bold text-sm text-white bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 outline-none"
                              />
                              <div className="text-[11px] text-slate-500">
                                {isOnline ? 'Online now' : 'Offline'} &bull; Code {scr.pairingCode}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-400 font-semibold">
                                Assigned Board:
                              </span>
                              <select
                                value={scr.boardId || ''}
                                onChange={(e) =>
                                  updateScreen(scr.id, { boardId: e.target.value })
                                }
                                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-bold text-white"
                              >
                                <option value="">-- Standby --</option>
                                {boards.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.title}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleIdentifyScreen(scr.id)}
                              title="Flash screen name on physical TV for 6s"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
                            >
                              <Eye className="w-3.5 h-3.5" /> Identify
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemoteReloadScreen(scr)}
                              title="Force reload Smart TV browser"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Reload
                            </button>

                            <button
                              type="button"
                              onClick={() => handleUnpairScreen(scr.id)}
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50"
                              title="Unpair TV"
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
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 2: DRAFT BOARDS, SLEEPER URLS & PER-BOARD SPONSORS
           ========================================================= */}
        {activeTab === 'boards' && activeBoard && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <aside className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                  All Draft Boards
                </span>
                <button
                  onClick={handleCreateBoard}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
                >
                  <Plus className="w-3.5 h-3.5" /> New Board
                </button>
              </div>

              <div className="space-y-2">
                {boards.map((b) => {
                  const isSel = b.id === activeBoard.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBoardId(b.id)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition ${
                        isSel
                          ? 'bg-slate-800 border-amber-400/70'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-white truncate">
                          {b.title}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                            b.sleeperDraftId
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-purple-500/20 text-purple-300'
                          }`}
                        >
                          {b.sleeperDraftId ? 'Sleeper' : 'Preview'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center justify-between">
                        <span className="font-mono">/{b.slug}</span>
                        {b.sponsorName && <span>Sponsor: {b.sponsorName}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            <section className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-black text-white">
                    {activeBoard.title}
                  </h2>
                  <p className="text-xs text-slate-400">
                    All edits sync live to any TV assigned to this board.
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
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Direct Link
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
                      onClick={() => handleDeleteBoard(activeBoard.id)}
                      className="p-2 rounded-lg text-rose-400 hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Draft Board Display Title
                  </label>
                  <input
                    type="text"
                    value={activeBoard.title || ''}
                    onChange={(e) =>
                      updateBoard(activeBoard.id, { title: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Direct Share URL Slug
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
                      sleeperDraftId: extractSleeperDraftId(e.target.value),
                    })
                  }
                  placeholder="https://sleeper.com/draft/nfl/112485920184920..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono text-white"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {activeBoard.sleeperDraftId
                    ? `Connected to Sleeper Draft ID: ${activeBoard.sleeperDraftId}`
                    : 'No Sleeper URL entered — showing sample preview picks.'}
                </p>
              </div>

              {/* Per-Board Countdown Override Toggle */}
              <label className="flex items-center justify-between p-4 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer">
                <div>
                  <div className="text-sm font-bold text-white">
                    Bypass Location Countdown Curtain for This Board
                  </div>
                  <div className="text-xs text-slate-400">
                    When enabled, TVs assigned to this board skip the venue countdown and display the draft grid immediately.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(activeBoard.bypassLocationCountdown)}
                  onChange={(e) =>
                    updateBoard(activeBoard.id, {
                      bypassLocationCountdown: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-amber-400"
                />
              </label>

              {/* Per-Board Sponsor Branding */}
              <div className="pt-4 border-t border-slate-800 space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-400">
                  Board Sponsor Branding
                </h3>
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
                      placeholder="e.g., Coors Light"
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
                    placeholder="Sponsor Logo URL or upload file..."
                    className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
                    <Upload className="w-4 h-4" />
                    {uploadingKey === 'board-sponsor' ? 'Uploading...' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        uploadLogoFile(e.target.files?.[0], 'board-sponsor', (url) =>
                          updateBoard(activeBoard.id, { sponsorLogoUrl: url })
                        )
                      }
                    />
                  </label>
                </div>
              </div>

              {/* Demo Pick Simulator when no Sleeper URL is connected */}
              {!activeBoard.sleeperDraftId && (
                <div className="p-4 rounded-xl bg-purple-950/25 border border-purple-500/30 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-purple-200 font-semibold">
                    Preview Mode Simulator ({activeBoard.demoPickCount || 0} picks on board)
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
                      className="px-3.5 py-1.5 rounded-lg bg-purple-500 hover:bg-purple-400 text-slate-950 text-xs font-black"
                    >
                      + Simulate Live Pick
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateBoard(activeBoard.id, { demoPickCount: 0 })
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                    >
                      Reset Picks
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* =========================================================
            TAB 3: GLOBAL HOST BRANDING & DISPLAY DEFAULTS
           ========================================================= */}
        {activeTab === 'brand' && (
          <div className="max-w-2xl bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
            <h2 className="text-lg font-black text-white">
              Global Host Brand & TV Display Defaults
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Global Corner Brand Logo (Appears on All TVs & Countdown Screens)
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
                  className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  {uploadingKey === 'global-brand' ? 'Uploading...' : 'Upload Brand'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      uploadLogoFile(e.target.files?.[0], 'global-brand', (url) =>
                        setDoc(
                          doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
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
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Corner Logo Placement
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
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  <option value="bottom-right">Bottom Right Corner</option>
                  <option value="bottom-left">Bottom Left Corner</option>
                  <option value="top-left">Top Left (Under Header)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  TV Player Card Density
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
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  <option value="compact">Compact (Fits 16 Rounds Easily)</option>
                  <option value="comfortable">Comfortable (Standard TV)</option>
                  <option value="spacious">Spacious (Large Cards)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between p-4 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-white">
                  Play Broadcast Chime on New Picks
                </div>
                <div className="text-xs text-slate-400">
                  Plays a subtle 3-note chime when *"The Pick Is In!"* spotlight appears.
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
          </div>
        )}
      </main>
    </div>
  );
}