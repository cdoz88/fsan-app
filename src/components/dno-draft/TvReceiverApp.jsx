'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { COLLECTIONS, DEFAULT_BRAND_SETTINGS } from './draftUtils';
import CountdownCurtain from './CountdownCurtain';
import LiveBoardRenderer from './LiveBoardRenderer';

const STORAGE_DEVICE_KEY = 'dno_tv_device_id_v1';
const STORAGE_LOC_KEY = 'dno_tv_location_id_v1';

export default function TvReceiverApp() {
  const [deviceId, setDeviceId] = useState('');
  const [screenDoc, setScreenDoc] = useState(null);
  const [locationsById, setLocationsById] = useState({});
  const [boardsById, setBoardsById] = useState({});
  const [brandSettings, setBrandSettings] = useState(DEFAULT_BRAND_SETTINGS);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 4-Digit Location PIN Keypad State
  const [pinDigits, setPinDigits] = useState('');
  const [pinError, setPinError] = useState('');

  // Auto-hiding TV Remote Overlay ("<- Switch League")
  const [showRemoteOverlay, setShowRemoteOverlay] = useState(true);
  const idleTimerRef = useRef(null);
  const reloadNonceRef = useRef(null);

  const wakeRemoteOverlay = useCallback(() => {
    setShowRemoteOverlay(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setShowRemoteOverlay(false);
    }, 6000);
  }, []);

  // 1. Initialize persistent TV device ID
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let saved = localStorage.getItem(STORAGE_DEVICE_KEY);
    if (!saved) {
      saved = `tv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem(STORAGE_DEVICE_KEY, saved);
    }
    setDeviceId(saved);
  }, []);

  // 2. Keep Smart TV awake via Screen Wake Lock API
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

  // 3. 250ms clock for synchronized zero-second countdown reveal
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // 4. Listen to this TV's Firestore Screen document
  useEffect(() => {
    if (!deviceId) return;
    const screenRef = doc(db, COLLECTIONS.SCREENS, deviceId);

    const unsub = onSnapshot(screenRef, async (snap) => {
      if (!snap.exists()) {
        const savedLoc =
          typeof window !== 'undefined'
            ? localStorage.getItem(STORAGE_LOC_KEY) || ''
            : '';
        const freshScreen = {
          id: deviceId,
          paired: Boolean(savedLoc),
          name: 'Smart TV',
          autoNamed: true,
          locationId: savedLoc,
          boardId: '',
          pickerOpen: true,
          reloadNonce: 0,
          identifyUntil: 0,
          createdAt: Date.now(),
          lastSeenAt: Date.now(),
        };
        await setDoc(screenRef, freshScreen);
        return;
      }

      const data = { id: snap.id, ...snap.data() };

      // Remote reload triggered from /admin
      if (reloadNonceRef.current === null) {
        reloadNonceRef.current = data.reloadNonce || 0;
      } else if ((data.reloadNonce || 0) !== reloadNonceRef.current) {
        window.location.reload();
        return;
      }

      if (typeof window !== 'undefined') {
        if (data.locationId) {
          localStorage.setItem(STORAGE_LOC_KEY, data.locationId);
        } else {
          localStorage.removeItem(STORAGE_LOC_KEY);
        }
      }

      setScreenDoc(data);
    });

    // Heartbeat every 25s for online status in /admin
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

  const location = useMemo(() => {
    if (!screenDoc?.locationId) return null;
    return locationsById[screenDoc.locationId] || null;
  }, [screenDoc?.locationId, locationsById]);

  const availableBoardsForLocation = useMemo(() => {
    if (!location) return [];
    return Object.values(boardsById)
      .filter((b) => !b.locationId || b.locationId === location.id)
      .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }, [boardsById, location]);

  const assignedBoard = screenDoc?.boardId ? boardsById[screenDoc.boardId] : null;
  const isPickerMode =
    Boolean(location) && Boolean(screenDoc?.pickerOpen);

  // Actions: Unlock Location via 4-Digit PIN
  const attemptUnlockWithPin = useCallback(
    async (fourDigitCode) => {
      const match = Object.values(locationsById).find(
        (loc) => String(loc.locationPin || '').trim() === fourDigitCode
      );

      if (!match) {
        setPinError('Invalid Location Code — Try Again');
        setTimeout(() => {
          setPinDigits('');
          setPinError('');
        }, 1100);
        return;
      }

      setPinError('');
      setPinDigits('');
      await setDoc(
        doc(db, COLLECTIONS.SCREENS, deviceId),
        {
          paired: true,
          locationId: match.id,
          boardId: '',
          pickerOpen: true,
          lastSeenAt: Date.now(),
        },
        { merge: true }
      );
    },
    [locationsById, deviceId]
  );

  const handleDigitPress = useCallback(
    (digit) => {
      setPinError('');
      setPinDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = `${prev}${digit}`;
        if (next.length === 4) {
          attemptUnlockWithPin(next);
        }
        return next;
      });
    },
    [attemptUnlockWithPin]
  );

  const handleBackspace = useCallback(() => {
    setPinError('');
    setPinDigits((prev) => prev.slice(0, -1));
  }, []);

  // Actions: Select League Board or Go Back to League List
  const handleSelectBoardOnTv = async (board) => {
    if (!deviceId) return;
    const shouldAutoName =
      screenDoc?.autoNamed !== false ||
      !screenDoc?.name ||
      screenDoc?.name === 'Smart TV' ||
      screenDoc?.name === 'Unpaired Smart TV';

    await setDoc(
      doc(db, COLLECTIONS.SCREENS, deviceId),
      {
        paired: true,
        boardId: board ? board.id : '',
        pickerOpen: false,
        ...(shouldAutoName
          ? {
              name: board ? `${board.title} TV` : 'Venue Standby TV',
              autoNamed: true,
            }
          : {}),
        lastSeenAt: Date.now(),
      },
      { merge: true }
    );
    wakeRemoteOverlay();
  };

  const handleOpenLeaguePicker = useCallback(async () => {
    if (!deviceId) return;
    await setDoc(
      doc(db, COLLECTIONS.SCREENS, deviceId),
      { pickerOpen: true, lastSeenAt: Date.now() },
      { merge: true }
    );
  }, [deviceId]);

  const handleChangeLocationPin = async () => {
    if (!deviceId) return;
    setPinDigits('');
    setPinError('');
    await setDoc(
      doc(db, COLLECTIONS.SCREENS, deviceId),
      {
        paired: false,
        locationId: '',
        boardId: '',
        pickerOpen: true,
        lastSeenAt: Date.now(),
      },
      { merge: true }
    );
  };

  // Support physical TV remote number buttons + Back/Escape + Pointer wake
  useEffect(() => {
    const onKeyDown = (e) => {
      // On PIN screen: listen for 0-9 and Backspace on remote
      if (!location) {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          handleDigitPress(e.key);
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          handleBackspace();
        }
        return;
      }

      // On active Draft Board / Curtain: wake the "<- Switch League" button, or go back on Escape/Backspace
      if (!isPickerMode) {
        wakeRemoteOverlay();
        if (e.key === 'Escape' || e.key === 'Backspace') {
          e.preventDefault();
          handleOpenLeaguePicker();
        }
      }
    };

    const onActivity = () => {
      if (location && !isPickerMode) {
        wakeRemoteOverlay();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousemove', onActivity);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('touchstart', onActivity);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousemove', onActivity);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('touchstart', onActivity);
    };
  }, [
    location,
    isPickerMode,
    handleDigitPress,
    handleBackspace,
    wakeRemoteOverlay,
    handleOpenLeaguePicker,
  ]);

  if (!screenDoc) {
    return <div className="min-h-screen bg-[#080c14]" />;
  }

  const dnoLogo = brandSettings?.brandLogoUrl || '/images/dno/DNO-Logo_Logo.webp';
  const isIdentifying = (screenDoc.identifyUntil || 0) > nowMs;

  // ============================================================================
  // VIEW 1: ENTER 4-DIGIT LOCATION PIN (On-Screen TV Remote Keypad)
  // ============================================================================
  if (!location) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#060911] text-white p-6 select-none">
        {dnoLogo && (
          <img
            src={dnoLogo}
            alt="Draft Night Out"
            className="h-16 md:h-20 object-contain mb-6"
          />
        )}

        <div className="w-full max-w-md bg-slate-900/95 border border-slate-700/80 rounded-3xl p-7 md:p-9 shadow-2xl text-center">
          <div className="text-xs font-black uppercase tracking-[0.25em] text-amber-400">
            Venue TV Setup
          </div>
          <h1 className="text-xl md:text-2xl font-black text-white mt-1">
            Enter 4-Digit Location Code
          </h1>

          {/* 4-Slot Code Boxes */}
          <div className="grid grid-cols-4 gap-3 my-6">
            {[0, 1, 2, 3].map((idx) => {
              const char = pinDigits[idx] || '';
              const isActive = pinDigits.length === idx;
              return (
                <div
                  key={idx}
                  className={`h-16 md:h-20 rounded-2xl border-2 flex items-center justify-center text-3xl md:text-4xl font-mono font-black transition ${
                    pinError
                      ? 'bg-rose-950/60 border-rose-500 text-rose-200'
                      : char
                      ? 'bg-slate-800 border-amber-400 text-white'
                      : isActive
                      ? 'bg-slate-950 border-amber-400/70 text-slate-500'
                      : 'bg-slate-950 border-slate-800 text-slate-600'
                  }`}
                >
                  {char || '•'}
                </div>
              );
            })}
          </div>

          {pinError ? (
            <div className="text-xs font-black uppercase tracking-wider text-rose-400 mb-4">
              {pinError}
            </div>
          ) : (
            <div className="text-xs text-slate-400 mb-4">
              Use your TV remote to click or press the 4-digit venue code
            </div>
          )}

          {/* TV Remote Number Pad */}
          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleDigitPress(num)}
                className="h-14 md:h-16 rounded-2xl bg-slate-800 hover:bg-amber-400 hover:text-slate-950 focus:bg-amber-400 focus:text-slate-950 focus:outline-none text-2xl font-black text-white transition shadow"
              >
                {num}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setPinDigits('');
                setPinError('');
              }}
              className="h-14 md:h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 focus:bg-slate-700 focus:outline-none text-xs font-black uppercase tracking-wider text-slate-400"
            >
              Clear
            </button>

            <button
              type="button"
              onClick={() => handleDigitPress('0')}
              className="h-14 md:h-16 rounded-2xl bg-slate-800 hover:bg-amber-400 hover:text-slate-950 focus:bg-amber-400 focus:text-slate-950 focus:outline-none text-2xl font-black text-white transition shadow"
            >
              0
            </button>

            <button
              type="button"
              onClick={handleBackspace}
              className="h-14 md:h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 focus:bg-slate-700 focus:outline-none text-xs font-black uppercase tracking-wider text-slate-300"
            >
              ⌫ Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: LOCATION LEAGUE PICKER (Staff Selects Which League Goes on This TV)
  // ============================================================================
  if (isPickerMode) {
    return (
      <div className="min-h-screen bg-[#060911] text-white p-6 md:p-10 select-none">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
            <div className="flex items-center gap-4">
              {dnoLogo && (
                <img
                  src={dnoLogo}
                  alt="Draft Night Out"
                  className="h-12 md:h-14 object-contain"
                />
              )}
              <div>
                <div className="text-xs font-black uppercase tracking-[0.22em] text-amber-400">
                  Location Unlocked &bull; Code {location.locationPin}
                </div>
                <h1 className="text-2xl md:text-4xl font-black uppercase tracking-tight text-white">
                  {location.name} — Select League Board
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={handleChangeLocationPin}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 focus:ring-2 focus:ring-amber-400 focus:outline-none border border-slate-700 text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Change Location Code
            </button>
          </div>

          {/* Grid of Available Draft Boards for This Location */}
          {availableBoardsForLocation.length === 0 ? (
            <div className="p-12 rounded-3xl bg-slate-900/80 border border-slate-800 text-center space-y-3">
              <div className="text-lg font-bold text-slate-200">
                No Draft Boards Assigned to {location.name} Yet
              </div>
              <p className="text-sm text-slate-400">
                Select &ldquo;Venue Standby&rdquo; below and your admin can push a board remotely once created.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {availableBoardsForLocation.map((b) => {
                const isCurrent = screenDoc.boardId === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSelectBoardOnTv(b)}
                    className={`group text-left p-6 rounded-2xl border-2 transition focus:outline-none focus:ring-4 focus:ring-amber-400/60 ${
                      isCurrent
                        ? 'bg-slate-800/95 border-amber-400 shadow-xl shadow-amber-500/10'
                        : 'bg-slate-900/90 border-slate-800 hover:border-amber-400/80 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          b.sleeperDraftId
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-purple-500/20 text-purple-300'
                        }`}
                      >
                        {b.sleeperDraftId ? 'Sleeper Connected' : 'Preview Board'}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                          Current
                        </span>
                      )}
                    </div>

                    <div className="text-xl md:text-2xl font-black text-white uppercase tracking-tight group-hover:text-amber-200 transition truncate">
                      {b.title}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="truncate">
                        {b.sponsorName
                          ? `${b.sponsorTagline || 'Presented By'} ${b.sponsorName}`
                          : 'Tap OK to Display on This TV'}
                      </span>
                      {b.sponsorLogoUrl && (
                        <img
                          src={b.sponsorLogoUrl}
                          alt={b.sponsorName || 'Sponsor'}
                          className="h-6 max-w-[90px] object-contain shrink-0"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Optional Standby Mode Card */}
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => handleSelectBoardOnTv(null)}
              className="px-6 py-3.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 focus:ring-2 focus:ring-amber-400 focus:outline-none border border-slate-700 text-xs font-black uppercase tracking-wider text-slate-300"
            >
              Park TV in Venue Standby (Assign League Remotely Later)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 3: ACTIVE DISPLAY (Countdown Curtain, Live Draft Board, or Venue Standby)
  //         + Auto-Hiding "<- Switch League" TV Remote Button
  // ============================================================================
  const shouldShowCountdownCurtain =
    location &&
    !assignedBoard?.bypassLocationCountdown &&
    Boolean(location.countdownEnabled) &&
    (Boolean(location.holdBeforeCountdown) ||
      (Number(location.revealAt) > 0 && nowMs < Number(location.revealAt)));

  return (
    <div className={`relative min-h-screen ${showRemoteOverlay ? 'cursor-default' : 'cursor-none'}`}>
      {/* Auto-Hiding "<- Switch League" Pill (Appears on any TV remote movement/key, hides after 6s) */}
      <div
        className={`fixed top-3 left-3 z-[55] transition-opacity duration-300 ${
          showRemoteOverlay
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={handleOpenLeaguePicker}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-950/90 hover:bg-amber-400 hover:text-slate-950 focus:bg-amber-400 focus:text-slate-950 focus:outline-none text-slate-200 border border-slate-700 shadow-2xl text-xs font-black uppercase tracking-wider backdrop-blur-md transition"
        >
          <span>← Switch League</span>
          <span className="text-[10px] opacity-70 font-semibold hidden sm:inline">
            ({location.name})
          </span>
        </button>
      </div>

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
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#060911] text-white p-8 select-none">
          <img
            src={dnoLogo}
            alt="Draft Night Out"
            className="h-24 object-contain mb-6 opacity-90"
          />
          <div className="px-6 py-4 rounded-2xl bg-slate-900/90 border border-slate-800 text-center space-y-2">
            <div className="text-lg font-black uppercase tracking-wide text-white">
              {screenDoc.name}
            </div>
            <div className="text-xs text-emerald-400 font-bold uppercase tracking-widest">
              {location.name} &bull; Standby Mode
            </div>
            <button
              type="button"
              onClick={handleOpenLeaguePicker}
              className="mt-2 inline-block px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider"
            >
              Choose a League Board
            </button>
          </div>
        </div>
      )}
    </div>
  );
}