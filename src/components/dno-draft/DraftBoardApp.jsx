'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  DEFAULT_BRAND_SETTINGS,
  DEMO_PLAYERS_POOL,
  createStarterBoard,
  slugifyBoardName,
  getColumnForOverallPick,
  formatPickLabel,
  playPickChime,
} from './draftUtils';
import BoardGrid from './BoardGrid';
import PickSpotlightModal from './PickSpotlightModal';
import SettingsDrawer from './SettingsDrawer';

const BOARDS_COLLECTION = 'dno_draft_boards';
const CONFIG_COLLECTION = 'dno_draft_config';
const GLOBAL_BRAND_DOC = 'global_brand';

// Lightweight IndexedDB cache for Sleeper's NFL players dictionary
let memoryPlayersCache = null;

async function loadSleeperPlayersMap() {
  if (memoryPlayersCache) return memoryPlayersCache;
  if (typeof window === 'undefined') return {};

  const DB_NAME = 'dno_sleeper_cache';
  const STORE_NAME = 'players';

  const openIdb = () =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

  try {
    const idb = await openIdb();
    const cached = await new Promise((resolve) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const getReq = tx.objectStore(STORE_NAME).get('nfl_players_v1');
      getReq.onsuccess = () => resolve(getReq.result);
      getReq.onerror = () => resolve(null);
    });

    if (cached && Date.now() - cached.savedAt < 24 * 60 * 60 * 1000) {
      memoryPlayersCache = cached.map;
      return cached.map;
    }

    const res = await fetch('https://api.sleeper.app/v1/players/nfl');
    if (!res.ok) return {};
    const raw = await res.json();

    const slimMap = {};
    Object.keys(raw).forEach((id) => {
      const p = raw[id];
      if (p) {
        slimMap[id] = {
          fn: p.first_name || '',
          ln: p.last_name || p.full_name || id,
          pos: p.position || '',
          team: p.team || '',
        };
      }
    });

    memoryPlayersCache = slimMap;
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(
      { savedAt: Date.now(), map: slimMap },
      'nfl_players_v1'
    );
    return slimMap;
  } catch {
    return {};
  }
}

export default function DraftBoardApp({ initialSlug = null }) {
  const router = useRouter();

  const [boards, setBoards] = useState([]);
  const [boardsLoaded, setBoardsLoaded] = useState(false);
  const [activeSlug, setActiveSlug] = useState(
    initialSlug ? slugifyBoardName(initialSlug) : ''
  );
  const [brandSettings, setBrandSettings] = useState(DEFAULT_BRAND_SETTINGS);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Live Sleeper state
  const [sleeperDraftMeta, setSleeperDraftMeta] = useState(null);
  const [sleeperPicks, setSleeperPicks] = useState([]);
  const [leagueUsersById, setLeagueUsersById] = useState({});
  const [playersMap, setPlayersMap] = useState({});
  const [syncError, setSyncError] = useState('');
  const [spotlightPick, setSpotlightPick] = useState(null);

  const prevPickCountRef = useRef(null);
  const activeDraftIdRef = useRef('');

  // Load Sleeper player dictionary in background
  useEffect(() => {
    loadSleeperPlayersMap().then((map) => setPlayersMap(map));
  }, []);

  // 1. Real-time Firestore listener for all Draft Boards
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, BOARDS_COLLECTION),
      async (snap) => {
        if (snap.empty) {
          const starter = createStarterBoard(
            initialSlug
              ? {
                  slug: slugifyBoardName(initialSlug),
                  title: initialSlug.replace(/-/g, ' ').toUpperCase(),
                }
              : {}
          );
          try {
            await setDoc(doc(db, BOARDS_COLLECTION, starter.id), starter);
          } catch {
            setBoards([starter]);
          }
          setBoardsLoaded(true);
          return;
        }

        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
        setBoards(list);
        setBoardsLoaded(true);
      },
      () => {
        // Fallback if Firestore permissions are restricted locally
        setBoards([createStarterBoard()]);
        setBoardsLoaded(true);
      }
    );
    return () => unsub();
  }, [initialSlug]);

  // 2. Real-time Firestore listener for Global Host Brand Settings
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, CONFIG_COLLECTION, GLOBAL_BRAND_DOC),
      (snap) => {
        if (snap.exists()) {
          setBrandSettings((prev) => ({ ...prev, ...snap.data() }));
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Resolve currently active board from URL slug or first board
  const activeBoard = useMemo(() => {
    if (!boards.length) return createStarterBoard();
    if (activeSlug) {
      const match = boards.find((b) => b.slug === activeSlug);
      if (match) return match;
    }
    return boards[0];
  }, [boards, activeSlug]);

  // Sync URL bar cleanly if landing on root `/` once boards load
  useEffect(() => {
    if (!boardsLoaded || !activeBoard?.slug) return;
    if (!initialSlug && activeSlug !== activeBoard.slug) {
      setActiveSlug(activeBoard.slug);
      router.replace(`/${activeBoard.slug}`);
    }
  }, [boardsLoaded, activeBoard?.slug, initialSlug, activeSlug, router]);

  // 3. Poll Sleeper API every 4 seconds when activeBoard has a sleeperDraftId
  const fetchSleeperData = useCallback(async (draftId) => {
    if (!draftId) return;
    try {
      const [draftRes, picksRes] = await Promise.all([
        fetch(`https://api.sleeper.app/v1/draft/${draftId}`, { cache: 'no-store' }),
        fetch(`https://api.sleeper.app/v1/draft/${draftId}/picks`, { cache: 'no-store' }),
      ]);

      if (!draftRes.ok || !picksRes.ok) {
        setSyncError('Unable to reach Sleeper draft ID. Check the URL in Settings.');
        return;
      }

      const draftJson = await draftRes.json();
      const picksJson = await picksRes.json();

      setSyncError('');
      setSleeperDraftMeta(draftJson);
      setSleeperPicks(Array.isArray(picksJson) ? picksJson : []);

      if (draftJson?.league_id) {
        const usersRes = await fetch(
          `https://api.sleeper.app/v1/league/${draftJson.league_id}/users`
        );
        if (usersRes.ok) {
          const usersJson = await usersRes.json();
          const map = {};
          (usersJson || []).forEach((u) => {
            map[u.user_id] =
              u.metadata?.team_name || u.display_name || `Manager`;
          });
          setLeagueUsersById(map);
        }
      }
    } catch {
      setSyncError('Network error while polling Sleeper API — retrying...');
    }
  }, []);

  useEffect(() => {
    const draftId = activeBoard?.sleeperDraftId || '';
    if (activeDraftIdRef.current !== draftId) {
      activeDraftIdRef.current = draftId;
      prevPickCountRef.current = null;
      setSleeperDraftMeta(null);
      setSleeperPicks([]);
      setLeagueUsersById({});
      setSyncError('');
    }

    if (!draftId) return;

    fetchSleeperData(draftId);
    const timer = setInterval(() => fetchSleeperData(draftId), 4000);
    return () => clearInterval(timer);
  }, [activeBoard?.sleeperDraftId, fetchSleeperData]);

  // Compute grid geometry & normalized picks
  const {
    teamColumns,
    roundsCount,
    draftType,
    reversalRound,
    picksByCellKey,
    normalizedPicks,
    liveStatus,
  } = useMemo(() => {
    const isLiveSleeper = Boolean(activeBoard?.sleeperDraftId && sleeperDraftMeta);

    if (isLiveSleeper) {
      const settings = sleeperDraftMeta.settings || {};
      const numTeams = Number(settings.teams) || 12;
      const rounds = Number(settings.rounds) || 15;
      const type = sleeperDraftMeta.type || 'snake';
      const revRound = Number(settings.reversal_round) || 0;

      // Map userId -> slot from draft_order
      const slotToUserId = {};
      if (sleeperDraftMeta.draft_order) {
        Object.entries(sleeperDraftMeta.draft_order).forEach(([uid, slot]) => {
          slotToUserId[Number(slot)] = uid;
        });
      }

      const cols = Array.from({ length: numTeams }, (_, i) => {
        const slot = i + 1;
        const uid = slotToUserId[slot];
        const name =
          (uid && leagueUsersById[uid]) ||
          activeBoard?.customTeamNames?.[i] ||
          `Team ${slot}`;
        return { slot, name };
      });

      const cellMap = {};
      const normList = sleeperPicks.map((p, idx) => {
        const overall = Number(p.pick_no) || idx + 1;
        const round = Number(p.round) || Math.ceil(overall / numTeams);
        const col =
          Number(p.draft_slot) ||
          getColumnForOverallPick(overall, numTeams, type, revRound);
        const reversed =
          type !== 'linear' &&
          (revRound === 3
            ? round === 2 || (round >= 3 && round % 2 === 1)
            : round % 2 === 0);
        const pickInRound = reversed ? numTeams - col + 1 : col;

        const dictEntry = playersMap[p.player_id] || {};
        const firstName = p.metadata?.first_name || dictEntry.fn || '';
        const lastName =
          p.metadata?.last_name || dictEntry.ln || p.player_id || 'Pick';
        const position = (
          p.metadata?.position ||
          dictEntry.pos ||
          ''
        ).toUpperCase();
        const team = (p.metadata?.team || dictEntry.team || '').toUpperCase();

        const item = {
          overall,
          round,
          col,
          pickLabel: formatPickLabel(round, pickInRound),
          playerId: p.player_id,
          firstName,
          lastName,
          position,
          team,
          teamName: cols[col - 1]?.name || `Slot ${col}`,
        };
        cellMap[`${round}-${col}`] = item;
        return item;
      });

      return {
        teamColumns: cols,
        roundsCount: rounds,
        draftType: type,
        reversalRound: revRound,
        picksByCellKey: cellMap,
        normalizedPicks: normList,
        liveStatus: sleeperDraftMeta.status || 'drafting',
      };
    }

    // Demo Mode fallback
    const numTeams = Number(activeBoard?.teamsCount) || 12;
    const rounds = Number(activeBoard?.roundsCount) || 15;
    const type = activeBoard?.draftType || 'snake';
    const revRound = Number(activeBoard?.reversalRound) || 0;
    const demoCount = Math.min(
      Number(activeBoard?.demoPickCount ?? 6),
      DEMO_PLAYERS_POOL.length
    );

    const cols = Array.from({ length: numTeams }, (_, i) => ({
      slot: i + 1,
      name: activeBoard?.customTeamNames?.[i] || `Team ${i + 1}`,
    }));

    const cellMap = {};
    const normList = DEMO_PLAYERS_POOL.slice(0, demoCount).map((pl, idx) => {
      const overall = idx + 1;
      const round = Math.ceil(overall / numTeams);
      const col = getColumnForOverallPick(overall, numTeams, type, revRound);
      const pickInRound = ((overall - 1) % numTeams) + 1;
      const item = {
        overall,
        round,
        col,
        pickLabel: formatPickLabel(round, pickInRound),
        playerId: pl.player_id,
        firstName: pl.first_name,
        lastName: pl.last_name,
        position: pl.position,
        team: pl.team,
        teamName: cols[col - 1]?.name || `Team ${col}`,
      };
      cellMap[`${round}-${col}`] = item;
      return item;
    });

    return {
      teamColumns: cols,
      roundsCount: rounds,
      draftType: type,
      reversalRound: revRound,
      picksByCellKey: cellMap,
      normalizedPicks: normList,
      liveStatus: 'demo',
    };
  }, [activeBoard, sleeperDraftMeta, sleeperPicks, leagueUsersById, playersMap]);

  // Trigger Spotlight Modal + Sound Chime when new pick arrives
  useEffect(() => {
    const count = normalizedPicks.length;
    if (prevPickCountRef.current === null) {
      prevPickCountRef.current = count;
      return;
    }
    if (count > prevPickCountRef.current) {
      const newest = normalizedPicks[normalizedPicks.length - 1];
      if (newest) {
        setSpotlightPick(newest);
        if (brandSettings?.soundEnabled) {
          playPickChime();
        }
      }
    }
    prevPickCountRef.current = count;
  }, [normalizedPicks, brandSettings?.soundEnabled]);

  // Auto-dismiss Spotlight Modal after 6 seconds
  useEffect(() => {
    if (!spotlightPick) return;
    const t = setTimeout(() => setSpotlightPick(null), 6000);
    return () => clearTimeout(t);
  }, [spotlightPick]);

  // Compute On-The-Clock + Next 3 On-Deck teams
  const { onTheClock, upcomingQueue, latestPickOverall } = useMemo(() => {
    const numTeams = teamColumns.length || 12;
    const totalSlots = numTeams * roundsCount;
    const nextOverall = normalizedPicks.length + 1;
    const latest =
      normalizedPicks.length > 0
        ? normalizedPicks[normalizedPicks.length - 1].overall
        : null;

    if (nextOverall > totalSlots) {
      return { onTheClock: null, upcomingQueue: [], latestPickOverall: latest };
    }

    const buildSlotInfo = (ov) => {
      const round = Math.ceil(ov / numTeams);
      const pickInRound = ((ov - 1) % numTeams) + 1;
      const col = getColumnForOverallPick(ov, numTeams, draftType, reversalRound);
      return {
        overall: ov,
        round,
        col,
        pickLabel: formatPickLabel(round, pickInRound),
        teamName: teamColumns[col - 1]?.name || `Slot ${col}`,
      };
    };

    const current = buildSlotInfo(nextOverall);
    const queue = [];
    for (let i = 1; i <= 3; i++) {
      if (nextOverall + i <= totalSlots) {
        queue.push(buildSlotInfo(nextOverall + i));
      }
    }
    return { onTheClock: current, upcomingQueue: queue, latestPickOverall: latest };
  }, [teamColumns, roundsCount, normalizedPicks, draftType, reversalRound]);

  // CRUD handlers synced to Firestore
  const handleSelectBoard = (board) => {
    setActiveSlug(board.slug);
    router.push(`/${board.slug}`);
  };

  const handleSaveBoard = async (updatedBoard) => {
    const oldId = updatedBoard.id;
    const newId = updatedBoard.slug;
    const payload = { ...updatedBoard, id: newId };

    await setDoc(doc(db, BOARDS_COLLECTION, newId), payload, { merge: true });
    if (oldId && oldId !== newId) {
      await deleteDoc(doc(db, BOARDS_COLLECTION, oldId));
    }
    setActiveSlug(newId);
    router.replace(`/${newId}`);
  };

  const handleCreateBoard = async () => {
    const index = boards.length + 1;
    const fresh = createStarterBoard({
      title: `Draft Board ${index}`,
      slug: `board-${index}-${Math.floor(100 + Math.random() * 900)}`,
      demoPickCount: 0,
    });
    await setDoc(doc(db, BOARDS_COLLECTION, fresh.id), fresh);
    setActiveSlug(fresh.slug);
    router.push(`/${fresh.slug}`);
  };

  const handleDeleteBoard = async (boardId) => {
    if (boards.length <= 1) return;
    await deleteDoc(doc(db, BOARDS_COLLECTION, boardId));
    const remaining = boards.find((b) => b.id !== boardId);
    if (remaining) {
      setActiveSlug(remaining.slug);
      router.replace(`/${remaining.slug}`);
    }
  };

  const handleSaveBrandSettings = async (nextBrand) => {
    setBrandSettings(nextBrand);
    await setDoc(doc(db, CONFIG_COLLECTION, GLOBAL_BRAND_DOC), nextBrand, {
      merge: true,
    });
  };

  const handleToggleSound = async () => {
    const next = { ...brandSettings, soundEnabled: !brandSettings.soundEnabled };
    await handleSaveBrandSettings(next);
  };

  const handleToggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const handleSimulateDemoPick = async () => {
    const nextCount = Math.min(
      (activeBoard?.demoPickCount ?? 0) + 1,
      DEMO_PLAYERS_POOL.length
    );
    await setDoc(
      doc(db, BOARDS_COLLECTION, activeBoard.id),
      { demoPickCount: nextCount, updatedAt: Date.now() },
      { merge: true }
    );
  };

  const handleResetDemoPicks = async () => {
    prevPickCountRef.current = 0;
    await setDoc(
      doc(db, BOARDS_COLLECTION, activeBoard.id),
      { demoPickCount: 0, updatedAt: Date.now() },
      { merge: true }
    );
  };

  return (
    <>
      <BoardGrid
        board={activeBoard}
        brandSettings={brandSettings}
        teamColumns={teamColumns}
        roundsCount={roundsCount}
        draftType={draftType}
        reversalRound={reversalRound}
        picksByCellKey={picksByCellKey}
        latestPickOverall={latestPickOverall}
        onTheClock={onTheClock}
        upcomingQueue={upcomingQueue}
        liveStatus={liveStatus}
        syncError={syncError}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onToggleSound={handleToggleSound}
        onToggleFullscreen={handleToggleFullscreen}
      />

      <PickSpotlightModal
        spotlight={spotlightPick}
        onDismiss={() => setSpotlightPick(null)}
      />

      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        boards={boards}
        activeBoard={activeBoard}
        brandSettings={brandSettings}
        onSelectBoard={handleSelectBoard}
        onSaveBoard={handleSaveBoard}
        onCreateBoard={handleCreateBoard}
        onDeleteBoard={handleDeleteBoard}
        onSaveBrandSettings={handleSaveBrandSettings}
        onForceRefreshSleeper={() =>
          fetchSleeperData(activeBoard?.sleeperDraftId)
        }
        onSimulateDemoPick={handleSimulateDemoPick}
        onResetDemoPicks={handleResetDemoPicks}
      />
    </>
  );
}