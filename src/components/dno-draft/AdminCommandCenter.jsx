'use client';

import { useState, useEffect } from 'react';
import { signOut } from 'next-auth/react';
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
  createStarterLocation,
  createStarterBoard,
  generateFourDigitPin,
  slugify,
  compressImageToDataUrl,
} from './draftUtils';
import { ExternalLink, LogOut } from 'lucide-react';

import AdminAuthGate from './admin/AdminAuthGate';
import VenueSidebar from './admin/VenueSidebar';
import VenueHeaderBar from './admin/VenueHeaderBar';
import VenueBoardsTab from './admin/VenueBoardsTab';
import VenueScreensTab from './admin/VenueScreensTab';
import VenueCurtainTab from './admin/VenueCurtainTab';
import GlobalBrandPanel from './admin/GlobalBrandPanel';

export default function AdminCommandCenter() {
  return (
    <AdminAuthGate>
      {(session) => <AdminWorkspace session={session} />}
    </AdminAuthGate>
  );
}

function AdminWorkspace({ session }) {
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

  // Shared Upload State
  const [uploadingKey, setUploadingKey] = useState('');

  // 1-second clock for live countdown status & TV online indicators
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Subscribe to Firestore collections
  useEffect(() => {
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
  }, []);

  // Shared Firebase Storage / Base64 Fallback Uploader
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

  // --- DERIVED VENUE SELECTIONS ---
  const activeLocation =
    locations.find((l) => l.id === selectedLocationId) || locations[0];

  const venueBoards = boards.filter(
    (b) => !b.locationId || b.locationId === activeLocation?.id
  );

  const activeBoard =
    venueBoards.find((b) => b.id === selectedBoardId) || venueBoards[0] || null;

  const venueScreens = screens.filter(
    (s) => s.paired && s.locationId === activeLocation?.id
  );

  // --- SHARED FIRESTORE ACTIONS ---
  const updateLocation = async (locId, patch) => {
    await setDoc(
      doc(db, COLLECTIONS.LOCATIONS, locId),
      { ...patch, updatedAt: Date.now() },
      { merge: true }
    );
  };

  const handleCreateLocation = async () => {
    const name = prompt(
      "Enter Venue / Location Name (e.g., JerZee's Canton, OH):"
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
    const duplicated = {
      ...sourceBoard,
      id: newId,
      title: `${sourceBoard.title} (Copy)`,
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

  const updateScreen = async (screenId, patch) => {
    await setDoc(doc(db, COLLECTIONS.SCREENS, screenId), patch, {
      merge: true,
    });
  };

  const saveGlobalBrand = async (patch) => {
    await setDoc(
      doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
      { ...brandSettings, ...patch },
      { merge: true }
    );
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
        <VenueSidebar
          locations={locations}
          screens={screens}
          boards={boards}
          activeLocationId={activeLocation?.id}
          sidebarMode={sidebarMode}
          nowMs={nowMs}
          onSelectVenue={(locId) => {
            setSelectedLocationId(locId);
            setSidebarMode('venue');
          }}
          onCreateVenue={handleCreateLocation}
          onSelectGlobalBrand={() => setSidebarMode('global-brand')}
        />

        <main className="lg:col-span-9 space-y-5">
          {sidebarMode === 'global-brand' ? (
            <GlobalBrandPanel
              brandSettings={brandSettings}
              uploadingKey={uploadingKey}
              onSaveBrand={saveGlobalBrand}
              onUploadLogo={uploadLogoFile}
            />
          ) : (
            activeLocation && (
              <>
                <VenueHeaderBar
                  activeLocation={activeLocation}
                  locationsCount={locations.length}
                  venueBoardsCount={venueBoards.length}
                  venueScreens={venueScreens}
                  venueTab={venueTab}
                  nowMs={nowMs}
                  onSelectTab={setVenueTab}
                  onUpdateLocation={updateLocation}
                  onDeleteLocation={handleDeleteLocation}
                />

                {venueTab === 'boards' && (
                  <VenueBoardsTab
                    activeLocation={activeLocation}
                    locations={locations}
                    allBoardsCount={boards.length}
                    venueBoards={venueBoards}
                    activeBoard={activeBoard}
                    uploadingKey={uploadingKey}
                    onSelectBoard={setSelectedBoardId}
                    onCreateBoard={handleCreateBoardInVenue}
                    onDuplicateBoard={handleDuplicateBoard}
                    onUpdateBoard={updateBoard}
                    onDeleteBoard={handleDeleteBoard}
                    onUploadLogo={uploadLogoFile}
                  />
                )}

                {venueTab === 'tvs' && (
                  <VenueScreensTab
                    activeLocation={activeLocation}
                    venueScreens={venueScreens}
                    venueBoards={venueBoards}
                    nowMs={nowMs}
                    onUpdateScreen={updateScreen}
                    onDisconnectScreen={handleDisconnectScreen}
                  />
                )}

                {venueTab === 'curtain' && (
                  <VenueCurtainTab
                    activeLocation={activeLocation}
                    activeBoard={activeBoard}
                    brandSettings={brandSettings}
                    nowMs={nowMs}
                    uploadingKey={uploadingKey}
                    onUpdateLocation={updateLocation}
                    onUploadLogo={uploadLogoFile}
                  />
                )}
              </>
            )
          )}
        </main>
      </div>
    </div>
  );
}