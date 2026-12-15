export const DEFAULT_CHARITY_CONTENT = {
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

export const DEFAULT_PRIZES_CONTENT = {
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

export const DEFAULT_RAFFLE_BUNDLES = [
  { id: 'raffle-1', tickets: 1, price: 5, label: 'Single Ticket' },
  { id: 'raffle-5', tickets: 5, price: 20, label: '5-Ticket Bundle' },
  { id: 'raffle-10', tickets: 10, price: 35, label: '10-Ticket Bundle' },
  { id: 'raffle-15', tickets: 15, price: 50, label: '15-Ticket Bundle' },
  { id: 'raffle-20', tickets: 20, price: 60, label: '20-Ticket Value Pack' },
];

/**
 * Validates admin preview image URLs before rendering in <img> tags.
 * Permits https://, http://, or local /images/... asset paths (blocking path traversal & javascript:/data: URIs).
 */
export function getSafeImagePreviewUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/images/')) {
    if (trimmed.includes('..') || /[<>"'\s]/.test(trimmed)) {
      return null;
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Strips leading spreadsheet formula characters (=, +, -, @) from CSV cells.
 */
function sanitizeCsvCell(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^[=+\-@\t\r]+/, '').trim();
}

/**
 * Lightweight RFC-compliant CSV parser for attendee rosters.
 * Supports headers like Name / Full Name, First Name + Last Name, Email, Type / Ticket Type, Quantity / Tickets.
 */
export function parseAttendeeCsv(csvText) {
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

  const nameIdx = findCol([
    'name',
    'fullname',
    'attendeename',
    'attendee',
    'customername',
    'billingname',
  ]);
  const firstIdx = findCol(['firstname', 'billingfirstname', 'first']);
  const lastIdx = findCol(['lastname', 'billinglastname', 'last']);
  const emailIdx = findCol(['email', 'emailaddress', 'billingemail', 'customeremail']);
  const typeIdx = findCol([
    'type',
    'tickettype',
    'pass',
    'passtype',
    'ticket',
    'itemname',
    'product',
  ]);
  const qtyIdx = findCol(['quantity', 'qty', 'tickets', 'count']);

  const parsedRows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    let name = nameIdx >= 0 ? sanitizeCsvCell(cols[nameIdx] || '') : '';
    if (!name && (firstIdx >= 0 || lastIdx >= 0)) {
      const f = firstIdx >= 0 ? sanitizeCsvCell(cols[firstIdx] || '') : '';
      const l = lastIdx >= 0 ? sanitizeCsvCell(cols[lastIdx] || '') : '';
      name = `${f} ${l}`.trim();
    }
    const email = emailIdx >= 0 ? sanitizeCsvCell(cols[emailIdx] || '') : '';
    const rawType = typeIdx >= 0 ? sanitizeCsvCell(cols[typeIdx] || 'drafter') : 'drafter';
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