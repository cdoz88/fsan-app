export const POSITION_STYLES = {
  QB: {
    cardBg: 'bg-rose-950/85 border-rose-500/60',
    badge: 'bg-rose-500 text-white',
    accent: '#f43f5e',
    glow: 'shadow-rose-500/25',
  },
  RB: {
    cardBg: 'bg-emerald-950/85 border-emerald-500/60',
    badge: 'bg-emerald-500 text-slate-950',
    accent: '#10b981',
    glow: 'shadow-emerald-500/25',
  },
  WR: {
    cardBg: 'bg-sky-950/85 border-sky-500/60',
    badge: 'bg-sky-400 text-slate-950',
    accent: '#38bdf8',
    glow: 'shadow-sky-500/25',
  },
  TE: {
    cardBg: 'bg-amber-950/85 border-amber-500/60',
    badge: 'bg-amber-400 text-slate-950',
    accent: '#fbbf24',
    glow: 'shadow-amber-500/25',
  },
  K: {
    cardBg: 'bg-purple-950/85 border-purple-500/60',
    badge: 'bg-purple-400 text-slate-950',
    accent: '#c084fc',
    glow: 'shadow-purple-500/25',
  },
  DEF: {
    cardBg: 'bg-orange-950/85 border-orange-500/60',
    badge: 'bg-orange-400 text-slate-950',
    accent: '#fb923c',
    glow: 'shadow-orange-500/25',
  },
  DEFAULT: {
    cardBg: 'bg-slate-800/90 border-slate-600/60',
    badge: 'bg-slate-400 text-slate-950',
    accent: '#94a3b8',
    glow: 'shadow-slate-500/20',
  },
};

const ESPN_TEAM_MAP = {
  WAS: 'wsh',
  JAC: 'jax',
  LV: 'lv',
  OAK: 'lv',
  LAR: 'lar',
  STL: 'lar',
  LAC: 'lac',
  SD: 'lac',
};

export function getNflTeamLogoUrl(teamAbbr) {
  if (!teamAbbr || teamAbbr === 'FA') return null;
  const upper = String(teamAbbr).toUpperCase().trim();
  const code = ESPN_TEAM_MAP[upper] || upper.toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/nfl/500/${code}.png`;
}

export function getSleeperHeadshotUrl(playerId, position) {
  if (!playerId) return null;
  if (position === 'DEF' || isNaN(Number(playerId))) {
    return getNflTeamLogoUrl(playerId);
  }
  return `https://sleepercdn.com/content/nfl/players/thumb/${playerId}.jpg`;
}

export function slugifyBoardName(input) {
  return (
    String(input || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'main-board'
  );
}

export function extractSleeperDraftId(rawInput) {
  if (!rawInput) return '';
  const trimmed = String(rawInput).trim();
  if (/^\d{10,24}$/.test(trimmed)) return trimmed;

  const draftMatch = trimmed.match(/draft\/(?:nfl\/)?(\d{10,24})/i);
  if (draftMatch?.[1]) return draftMatch[1];

  const anyDigits = trimmed.match(/(\d{15,24})/);
  if (anyDigits?.[1]) return anyDigits[1];

  return '';
}

/**
 * Determines whether a round runs right-to-left (reversed) based on
 * snake vs linear and 3rd-round reversal (reversal_round === 3).
 */
export function isRoundReversed(round, draftType = 'snake', reversalRound = 0) {
  if (draftType === 'linear') return false;
  if (Number(reversalRound) === 3) {
    if (round === 1) return false;
    if (round === 2) return true;
    // Round 3 stays R->L, Round 4 goes L->R, alternating from there
    return round % 2 === 1;
  }
  return round % 2 === 0;
}

/**
 * Returns 1-based column (draft slot) for a given 1-based overall pick number.
 */
export function getColumnForOverallPick(overallPick, numTeams, draftType = 'snake', reversalRound = 0) {
  const round = Math.ceil(overallPick / numTeams);
  const indexInRound = (overallPick - 1) % numTeams; // 0 .. numTeams-1
  const reversed = isRoundReversed(round, draftType, reversalRound);
  return reversed ? numTeams - indexInRound : indexInRound + 1;
}

/**
 * Formats round + pick into standard fantasy notation (e.g., 1.01, 2.12).
 */
export function formatPickLabel(round, pickInRound) {
  return `${round}.${String(pickInRound).padStart(2, '0')}`;
}

export const DEFAULT_BRAND_SETTINGS = {
  brandName: 'Draft Night Out',
  brandLogoUrl: '/images/dno/DNO-Logo_Logo.webp',
  cornerPosition: 'bottom-right', // 'bottom-right' | 'bottom-left' | 'top-left'
  cardDensity: 'comfortable', // 'compact' | 'comfortable' | 'spacious'
  soundEnabled: true,
};

export const DEMO_PLAYERS_POOL = [
  { player_id: '9509', first_name: 'Bijan', last_name: 'Robinson', position: 'RB', team: 'ATL' },
  { player_id: '6794', first_name: 'Justin', last_name: 'Jefferson', position: 'WR', team: 'MIN' },
  { player_id: '7564', first_name: "Ja'Marr", last_name: 'Chase', position: 'WR', team: 'CIN' },
  { player_id: '9226', first_name: 'Jahmyr', last_name: 'Gibbs', position: 'RB', team: 'DET' },
  { player_id: '6786', first_name: 'CeeDee', last_name: 'Lamb', position: 'WR', team: 'DAL' },
  { player_id: '7547', first_name: 'Amon-Ra', last_name: 'St. Brown', position: 'WR', team: 'DET' },
  { player_id: '9493', first_name: 'Puka', last_name: 'Nacua', position: 'WR', team: 'LAR' },
  { player_id: '4866', first_name: 'Saquon', last_name: 'Barkley', position: 'RB', team: 'PHI' },
  { player_id: '11566', first_name: 'Malik', last_name: 'Nabers', position: 'WR', team: 'NYG' },
  { player_id: '11604', first_name: 'Brock', last_name: 'Bowers', position: 'TE', team: 'LV' },
  { player_id: '8155', first_name: 'Breece', last_name: 'Hall', position: 'RB', team: 'NYJ' },
  { player_id: '11560', first_name: 'Brian', last_name: 'Thomas Jr.', position: 'WR', team: 'JAX' },
  { player_id: '9221', first_name: "De'Von", last_name: 'Achane', position: 'RB', team: 'MIA' },
  { player_id: '7523', first_name: 'Nico', last_name: 'Collins', position: 'WR', team: 'HOU' },
  { player_id: '8112', first_name: 'Drake', last_name: 'London', position: 'WR', team: 'ATL' },
  { player_id: '4984', first_name: 'Josh', last_name: 'Allen', position: 'QB', team: 'BUF' },
  { player_id: '4892', first_name: 'Lamar', last_name: 'Jackson', position: 'QB', team: 'BAL' },
  { player_id: '11564', first_name: 'Jayden', last_name: 'Daniels', position: 'QB', team: 'WAS' },
  { player_id: '8146', first_name: 'Garrett', last_name: 'Wilson', position: 'WR', team: 'NYJ' },
  { player_id: '8150', first_name: 'Kyren', last_name: 'Williams', position: 'RB', team: 'LAR' },
  { player_id: '4034', first_name: 'Christian', last_name: 'McCaffrey', position: 'RB', team: 'SF' },
  { player_id: '6813', first_name: 'Jonathan', last_name: 'Taylor', position: 'RB', team: 'IND' },
  { player_id: '8138', first_name: 'Trey', last_name: 'McBride', position: 'TE', team: 'ARI' },
  { player_id: '5859', first_name: 'A.J.', last_name: 'Brown', position: 'WR', team: 'PHI' },
];

export function createStarterBoard(overrides = {}) {
  const title = overrides.title || 'Main Stage League';
  const slug = slugifyBoardName(overrides.slug || title);
  return {
    id: slug,
    slug,
    title,
    sleeperUrl: '',
    sleeperDraftId: '',
    sponsorName: 'Presenting Sponsor',
    sponsorTagline: 'Presented By',
    sponsorLogoUrl: '',
    teamsCount: 12,
    roundsCount: 15,
    draftType: 'snake',
    reversalRound: 0,
    demoPickCount: 6,
    customTeamNames: [
      'Gridiron Kings',
      'Sunday Blitz',
      'RedZone Cartel',
      '4th & Forever',
      'Hail Mary Heroes',
      'Snap Count Syndicate',
      'Turf Monsters',
      'Pylon Mafia',
      'Audible Assassins',
      'Goal Line Stand',
      'Blitz Brigade',
      'Pocket Collapsers',
    ],
    updatedAt: Date.now(),
    ...overrides,
  };
}

/**
 * Plays a subtle broadcast two-tone chime when a new pick arrives.
 */
export function playPickChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 broadcast triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.6);
    });
  } catch {
    // Ignore autoplay restriction errors until user interacts with page
  }
}

/**
 * Compresses an uploaded image File into a clean Data URL fallback if Firebase Storage rules reject client uploads.
 */
export function compressImageToDataUrl(file, maxWidth = 600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.88));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}