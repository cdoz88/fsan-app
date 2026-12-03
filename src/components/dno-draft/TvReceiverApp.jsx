'use client';

import { useState, useEffect, useRef } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  COLLECTIONS,
  DEFAULT_BRAND_SETTINGS,
  generatePairingCode,
} from './draftUtils';
import CountdownCurtain from './CountdownCurtain';
import LiveBoardRenderer from './LiveBoardRenderer';

const STORAGE_DEVICE_KEY = 'dno_tv_device_id_v1';

export default function TvReceiverApp() {
  const [deviceId, setDeviceId] = useState('');
  const [screenDoc, setScreenDoc] = useState(null);
  const [locationsById, setLocationsById] = useState({});
  const [boardsById, setBoardsById] = useState({});
  const [brandSettings, setBrandSettings] = useState(DEFAULT_BRAND_SETTINGS);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const reloadNonceRef = useRef(null);

  // 1. Initialize persistent TV device ID in Smart TV browser localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let saved = localStorage.getItem(STORAGE_DEVICE_KEY);
    if (!saved) {
      saved = `tv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem(STORAGE_DEVICE_KEY, saved);
    }
    setDeviceId(saved);
  }, []);

  // 2. Request Screen Wake Lock so Smart TVs don't dim during long drafts
  useEffect(() => {
    let wakeLock = null;
    async function requestWakeLock() {
      try {
        if ('wakeLock' in navigator) {
          wakeLock = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Ignore if unsupported on older TV browsers
      }
    }
    requestWakeLock();
    const onVisChange = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      wakeLock?.release?.();
    };
  }, []);

  // 3. 250ms clock for crisp synchronized countdown flip across all TVs
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // 4. Listen to this TV's screen doc + auto-register 4-digit pairing code
  useEffect(() => {
    if (!deviceId) return;
    const screenRef = doc(db, COLLECTIONS.SCREENS, deviceId);

    const unsub = onSnapshot(screenRef, async (snap) => {
      if (!snap.exists()) {
        const freshScreen = {
          id: deviceId,
          pairingCode: generatePairingCode(),
          paired: false,
          name: 'Unpaired Smart TV',
          locationId: '',
          boardId: '',
          reloadNonce: 0,
          identifyUntil: 0,
          createdAt: Date.now(),
          lastSeenAt: Date.now(),
        };
        await setDoc(screenRef, freshScreen);
        return;
      }

      const data = { id: snap.id, ...snap.data() };

      // Trigger remote reload if Admin clicked "Reload TV"
      if (reloadNonceRef.current === null) {
        reloadNonceRef.current = data.reloadNonce || 0;
      } else if ((data.reloadNonce || 0) !== reloadNonceRef.current) {
        window.location.reload();
        return;
      }

      setScreenDoc(data);
    });

    // Heartbeat every 25 seconds so Admin sees live Online status
    const hb = setInterval(() => {
      setDoc(screenRef, { lastSeenAt: Date.now() }, { merge: true }).catch(() => {});
    }, 25000);

    return () => {
      unsub();
      clearInterval(hb);
    };
  }, [deviceId]);

  // 5. Subscribe to Locations, Boards, and Global Brand Settings
  useEffect(() => {
    const unsubLocs = onSnapshot(collection(db, COLLECTIONS.LOCATIONS), (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      setLocationsById(map);
    });

    const unsubBoards = onSnapshot(collection(db, COLLECTIONS.BOARDS), (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      setBoardsById(map);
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
      unsubBoards();
      unsubBrand();
    };
  }, []);

  if (!screenDoc) {
    return <div className="min-h-screen bg-[#080c14]" />;
  }

  const location = screenDoc.locationId ? locationsById[screenDoc.locationId] : null;
  const assignedBoard = screenDoc.boardId ? boardsById[screenDoc.boardId] : null;
  const isIdentifying = (screenDoc.identifyUntil || 0) > nowMs;

  // STATE A: Unpaired TV — Show 4-Digit Pairing Screen
  if (!screenDoc.paired) {
    const dnoLogo = brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp';
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#060911] text-white p-8 select-none">
        {dnoLogo && (
          <img
            src={dnoLogo}
            alt="Draft Night Out"
            className="h-20 object-contain mb-8"
          />
        )}
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-3xl px-12 py-10 text-center max-w-xl shadow-2xl">
          <div className="text-xs font-black uppercase tracking-[0.28em] text-amber-400 mb-3">
            Smart TV Display Ready to Pair
          </div>
          <div className="text-6xl md:text-8xl font-mono font-black tracking-[0.25em] text-white my-4 pl-4">
            {screenDoc.pairingCode}
          </div>
          <p className="text-sm text-slate-400 mt-4">
            Open <span className="text-slate-200 font-mono font-bold">board.draftnightout.com/admin</span> on your laptop, choose a Location, and enter this 4-digit code.
          </p>
        </div>
      </div>
    );
  }

  // Evaluate Location-Level Pre-Draft Countdown Curtain (with Per-Board Override)
  const shouldShowCountdownCurtain =
    location &&
    !assignedBoard?.bypassLocationCountdown &&
    Boolean(location.countdownEnabled) &&
    (Boolean(location.holdBeforeCountdown) ||
      (Number(location.revealAt) > 0 && nowMs < Number(location.revealAt)));

  return (
    <div className="relative min-h-screen">
      {/* Remote "Identify Screen" Flash Banner */}
      {isIdentifying && (
        <div className="fixed inset-x-0 top-6 z-[60] flex justify-center pointer-events-none px-4">
          <div className="bg-amber-400 text-slate-950 px-8 py-4 rounded-2xl shadow-2xl border-2 border-white text-center">
            <div className="text-xs font-black uppercase tracking-widest">
              Identifying Screen
            </div>
            <div className="text-3xl font-black uppercase tracking-tight">
              {screenDoc.name}
            </div>
            {location?.name && (
              <div className="text-xs font-extrabold uppercase tracking-wider mt-0.5">
                Location: {location.name}
              </div>
            )}
          </div>
        </div>
      )}

      {shouldShowCountdownCurtain ? (
        <CountdownCurtain
          location={location}
          board={assignedBoard}
          brandSettings={brandSettings}
          nowMs={nowMs}
        />
      ) : assignedBoard ? (
        <LiveBoardRenderer board={assignedBoard} brandSettings={brandSettings} />
      ) : (
        /* STATE B: Paired to a Location, waiting for Admin to pick a Draft Board */
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#060911] text-white p-8 select-none cursor-none">
          <img
            src={brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp'}
            alt="Draft Night Out"
            className="h-24 object-contain mb-6 opacity-90"
          />
          <div className="px-6 py-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-center">
            <div className="text-lg font-black uppercase tracking-wide text-white">
              {screenDoc.name}
            </div>
            <div className="text-xs text-emerald-400 font-bold uppercase tracking-widest mt-1">
              {location?.name ? `${location.name} • ` : ''}Connected &bull; Waiting for Board Assignment
            </div>
          </div>
        </div>
      )}
    </div>
  );
}