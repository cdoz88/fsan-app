'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  DEMO_PLAYERS_POOL,
  getColumnForOverallPick,
  formatPickLabel,
  playPickChime,
} from './draftUtils';
import BoardGrid from './BoardGrid';
import PickSpotlightModal from './PickSpotlightModal';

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
    tx.objectStore(STORE_NAME).put({ savedAt: Date.now(), map: slimMap }, 'nfl_players_v1');
    return slimMap;
  } catch {
    return {};
  }
}

export default function LiveBoardRenderer({ board, brandSettings }) {
  const [sleeperDraftMeta, setSleeperDraftMeta] = useState(null);
  const [sleeperPicks, setSleeperPicks] = useState([]);
  const [leagueUsersById, setLeagueUsersById] = useState({});
  const [playersMap, setPlayersMap] = useState({});
  const [syncError, setSyncError] = useState('');
  const [spotlightPick, setSpotlightPick] = useState(null);

  const prevPickCountRef = useRef(null);
  const activeDraftIdRef = useRef('');

  useEffect(() => {
    loadSleeperPlayersMap().then((map) => setPlayersMap(map));
  }, []);

  const fetchSleeperData = useCallback(async (draftId) => {
    if (!draftId) return;
    try {
      const [draftRes, picksRes] = await Promise.all([
        fetch(`https://api.sleeper.app/v1/draft/${draftId}`, { cache: 'no-store' }),
        fetch(`https://api.sleeper.app/v1/draft/${draftId}/picks`, { cache: 'no-store' }),
      ]);

      if (!draftRes.ok || !picksRes.ok) {
        setSyncError('Waiting for valid Sleeper Draft connection...');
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
            map[u.user_id] = u.metadata?.team_name || u.display_name || 'Manager';
          });
          setLeagueUsersById(map);
        }
      }
    } catch {
      setSyncError('Reconnecting to Sleeper live feed...');
    }
  }, []);

  useEffect(() => {
    const draftId = board?.sleeperDraftId || '';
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
  }, [board?.sleeperDraftId, fetchSleeperData]);

  const {
    teamColumns,
    roundsCount,
    draftType,
    reversalRound,
    picksByCellKey,
    normalizedPicks,
    liveStatus,
  } = useMemo(() => {
    const isLiveSleeper = Boolean(board?.sleeperDraftId && sleeperDraftMeta);

    if (isLiveSleeper) {
      const settings = sleeperDraftMeta.settings || {};
      const numTeams = Number(settings.teams) || 12;
      const rounds = Number(settings.rounds) || 15;
      const type = sleeperDraftMeta.type || 'snake';
      const revRound = Number(settings.reversal_round) || 0;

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
          board?.customTeamNames?.[i] ||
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
        const lastName = p.metadata?.last_name || dictEntry.ln || p.player_id || 'Pick';
        const position = (p.metadata?.position || dictEntry.pos || '').toUpperCase();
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

    // Demo Mode fallback when no Sleeper URL is connected yet
    const numTeams = Number(board?.teamsCount) || 12;
    const rounds = Number(board?.roundsCount) || 15;
    const type = board?.draftType || 'snake';
    const revRound = Number(board?.reversalRound) || 0;
    const demoCount = Math.min(Number(board?.demoPickCount ?? 6), DEMO_PLAYERS_POOL.length);

    const cols = Array.from({ length: numTeams }, (_, i) => ({
      slot: i + 1,
      name: board?.customTeamNames?.[i] || `Team ${i + 1}`,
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
  }, [board, sleeperDraftMeta, sleeperPicks, leagueUsersById, playersMap]);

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

  useEffect(() => {
    if (!spotlightPick) return;
    const t = setTimeout(() => setSpotlightPick(null), 6000);
    return () => clearTimeout(t);
  }, [spotlightPick]);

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

  return (
    <>
      <BoardGrid
        board={board}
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
      />
      <PickSpotlightModal spotlight={spotlightPick} />
    </>
  );
}