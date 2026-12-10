import React, { cache } from 'react';
import { getMenuBySlug, fetchGraphQL } from '../../../utils/api'; 
import PlayerClient from './PlayerClient';
import sanitizeHtml from 'sanitize-html';

// Cache rendered player profile pages for 5 minutes to protect Hostinger CPU during bot crawls
export const revalidate = 300;

function safeDecodeSlug(rawSlug) {
  if (!rawSlug) return '';
  try {
    return decodeURIComponent(rawSlug);
  } catch {
    return rawSlug;
  }
}

// --- DATA FETCHING ---

// Wrapped in React cache() so generateMetadata() and PlayerPage() share the same ESPN lookup
const getESPNPlayerData = cache(async (lossyName, rawSlug) => {
  try {
    const searchRes = await fetch(`https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(lossyName)}&limit=10`, { 
      next: { revalidate: 3600 },
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FSAN/1.0)' }
    });
    if (!searchRes.ok) throw new Error('Search failed');
    const searchData = await searchRes.json();
    
    const allContents = searchData?.results?.flatMap(r => r.contents || []) || [];
    
    let athleteResult = allContents.find(c => c.uid && c.uid.includes('~a:'));

    // FALLBACK: If ESPN search fails (common for names with apostrophes/initials like D'Andre),
    // we search just by the Last Name and match against the clean URL slug!
    if (!athleteResult && lossyName.includes(' ')) {
      const parts = lossyName.split(' ');
      const lastName = parts[parts.length - 1];
      const fallbackRes = await fetch(`https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(lastName)}&limit=30`, {
        next: { revalidate: 3600 },
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FSAN/1.0)' }
      });
      if (fallbackRes.ok) {
        const fallbackData = await fallbackRes.json();
        const fallbackContents = fallbackData?.results?.flatMap(r => r.contents || []) || [];
        const fallbackAthletes = fallbackContents.filter(c => c.uid && c.uid.includes('~a:'));
        
        athleteResult = fallbackAthletes.find(a => {
          // Generate a clean slug from the ESPN result to see if it matches our page URL
          const cleanSlug = a.displayName.toLowerCase().replace(/['.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          return cleanSlug === rawSlug;
        });
      }
    }

    if (!athleteResult) return null;

    const uidParts = athleteResult.uid.split('~');
    let sportCode = '';
    let leagueCode = '';
    let playerId = '';

    uidParts.forEach(part => {
      if (part.startsWith('s:')) sportCode = part.replace('s:', '');
      if (part.startsWith('l:')) leagueCode = part.replace('l:', '');
      if (part.startsWith('a:')) playerId = part.replace('a:', '');
    });

    if (!playerId) return null;

    let sportString = '';
    let leagueString = '';
    let sportName = 'All'; // Dynamically capturing the Sport Name for the UI

    if (sportCode === '20') {
      sportString = 'football';
      sportName = 'Football';
      leagueString = leagueCode === '28' ? 'nfl' : 'college-football';
    } else if (sportCode === '40') {
      sportString = 'basketball';
      sportName = 'Basketball';
      leagueString = leagueCode === '46' ? 'nba' : (leagueCode === '54' ? 'wnba' : 'mens-college-basketball');
    } else if (sportCode === '1') {
      sportString = 'baseball';
      sportName = 'Baseball';
      leagueString = leagueCode === '10' ? 'mlb' : 'college-baseball';
    } else {
      return null;
    }

    const [playerRes, overviewRes, statsRes] = await Promise.all([
      fetch(`https://site.api.espn.com/apis/common/v3/sports/${sportString}/${leagueString}/athletes/${playerId}`, { next: { revalidate: 3600 } }),
      fetch(`https://site.web.api.espn.com/apis/common/v3/sports/${sportString}/${leagueString}/athletes/${playerId}/overview`, { next: { revalidate: 3600 } }),
      fetch(`https://site.web.api.espn.com/apis/common/v3/sports/${sportString}/${leagueString}/athletes/${playerId}/statistics`, { next: { revalidate: 3600 } })
    ]);
    
    if (!playerRes.ok) throw new Error('Detail fetch failed');
    
    const playerData = await playerRes.json();
    const overviewData = overviewRes.ok ? await overviewRes.json() : null;
    const statsData = statsRes.ok ? await statsRes.json() : null;
    
    return {
      ...playerData.athlete,
      overview: overviewData,
      deepStats: statsData,
      sportName 
    };

  } catch (error) {
    console.error("ESPN API Error for", lossyName, ":", error);
    return null;
  }
});

// Parameterized GraphQL queries (prevents GraphQL injection and omits heavy `content` field so response stays well under 2MB)
const PLAYER_POSTS_WITH_CATEGORY_QUERY = `
  query GetPlayerPostsWithCategory($search: String!, $categoryName: String!) {
    posts(where: { search: $search, categoryName: $categoryName }, first: 20) {
      nodes {
        id
        title
        excerpt
        date
        slug
        author {
          node {
            name
            avatar { url }
          }
        }
        featuredImage { node { sourceUrl } }
        categories { nodes { name } }
      }
    }
  }
`;

const PLAYER_POSTS_ALL_QUERY = `
  query GetPlayerPostsAll($search: String!) {
    posts(where: { search: $search }, first: 20) {
      nodes {
        id
        title
        excerpt
        date
        slug
        author {
          node {
            name
            avatar { url }
          }
        }
        featuredImage { node { sourceUrl } }
        categories { nodes { name } }
      }
    }
  }
`;

async function getPlayerContent(searchName, sportName) {
  const safeSearchTerm = `"${String(searchName || '').trim()}"`;
  const sportSlug = sportName && sportName !== 'All' ? sportName.toLowerCase() : '';

  let posts = [];
  try {
    const gqlData = sportSlug
      ? await fetchGraphQL(PLAYER_POSTS_WITH_CATEGORY_QUERY, { search: safeSearchTerm, categoryName: sportSlug })
      : await fetchGraphQL(PLAYER_POSTS_ALL_QUERY, { search: safeSearchTerm });

    posts = gqlData?.posts?.nodes || [];
  } catch (error) {
    console.error("WP GraphQL Error:", error);
  }

  let videos = [];
  let podcasts = [];
  try {
    const sportParam = sportSlug ? `&sport=${encodeURIComponent(sportSlug)}` : '';
    
    // Fetch 1 cached page of 50 items per type (revalidated every 5 min) to stay under the 2MB cache cap and protect Hostinger CPU
    const feedUrl = `https://admin.fsan.com/wp-json/fsan/v1/feed?type=videos&per_page=50&page=1${sportParam}`;
    const podUrl = `https://admin.fsan.com/wp-json/fsan/v1/feed?type=podcasts&per_page=50&page=1${sportParam}`;

    const [vRes, pRes] = await Promise.all([
      fetch(feedUrl, { next: { revalidate: 300 } }).catch(() => null),
      fetch(podUrl, { next: { revalidate: 300 } }).catch(() => null),
    ]);
    
    let allVids = [];
    if (vRes && vRes.ok && (vRes.headers.get('content-type') || '').includes('application/json')) {
      const vData = await vRes.json();
      if (Array.isArray(vData)) allVids = vData;
    }

    let allPods = [];
    if (pRes && pRes.ok && (pRes.headers.get('content-type') || '').includes('application/json')) {
      const pData = await pRes.json();
      if (Array.isArray(pData)) allPods = pData;
    }

    const searchNameClean = searchName.toLowerCase().replace(/['.]/g, '');
    
    videos = allVids.filter(v => {
      const title = (v.title?.rendered || '').toLowerCase().replace(/['.]/g, '');
      const content = (v.content?.rendered || '').toLowerCase().replace(/['.]/g, '');
      const desc = (v.youtube_description || '').toLowerCase().replace(/['.]/g, '');
      return title.includes(searchNameClean) || content.includes(searchNameClean) || desc.includes(searchNameClean);
    });

    podcasts = allPods.filter(p => {
      const title = (p.title?.rendered || '').toLowerCase().replace(/['.]/g, '');
      const content = (p.content?.rendered || '').toLowerCase().replace(/['.]/g, '');
      return title.includes(searchNameClean) || content.includes(searchNameClean);
    });
  } catch (e) {
    console.error("Feed fetch error:", e);
  }

  // Safely strip all HTML tags for excerpts
  const stripTags = (html) => html ? sanitizeHtml(html, { allowedTags: [] }).trim() : '';
  const ytRegex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;

  const formattedPosts = posts.reduce((acc, post) => {
    const cats = post.categories?.nodes?.map(c => c.name.toLowerCase()) || [];
    if (cats.some(c => c.includes('pod') || c.includes('video') || c.includes('short'))) return acc;

    let sport = 'All';
    if (cats.includes('football')) sport = 'Football';
    if (cats.includes('basketball')) sport = 'Basketball';
    if (cats.includes('baseball')) sport = 'Baseball';
    if (cats.includes('racing')) sport = 'Racing';
    if (cats.includes('golf')) sport = 'Golf';

    const d = new Date(post.date);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const safeDateString = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

    acc.push({
      id: post.id,
      title: post.title,
      excerpt: stripTags(post.excerpt),
      content: '',
      needsContent: true, // Loaded on demand via /api/wp/post when clicked in PlayerClient
      date: safeDateString,
      rawDate: d.getTime(),
      imageUrl: post.featuredImage?.node?.sourceUrl || null,
      author: {
        name: post.author?.node?.name || null,
        avatar: post.author?.node?.avatar?.url || null
      },
      type: 'article',
      sport,
      slug: post.slug,
      youtubeId: null
    });
    return acc;
  }, []);

  const formattedVideos = videos.map(item => {
    const cats = item.category_slugs || []; 
    
    let sport = 'All';
    if (cats.includes('football') || cats.includes('nfl')) sport = 'Football';
    if (cats.includes('basketball') || cats.includes('nba')) sport = 'Basketball';
    if (cats.includes('baseball') || cats.includes('mlb')) sport = 'Baseball';

    let type = 'video';
    if (cats.includes('shorts') || cats.includes('short') || cats.includes('football-shorts')) {
      type = 'short';
    }

    const d = new Date(item.date);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const safeDateString = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

    let contentHtml = item.content?.rendered || '';
    let youtubeId = null;
    const ytMatch = contentHtml.match(ytRegex);
    if (ytMatch && ytMatch[1]) {
        youtubeId = ytMatch[1];
        contentHtml = contentHtml.replace(/<iframe[^>]*>.*?<\/iframe>/gi, '');
    }

    if (item.youtube_description) {
        const formattedDesc = item.youtube_description.replace(/(?:\r\n|\r|\n)/g, '<br/>');
        contentHtml += `<br/><br/><div>${formattedDesc}</div>`;
    }

    return {
      id: item.id.toString(),
      title: stripTags(item.title?.rendered || ''),
      excerpt: stripTags(item.excerpt?.rendered || ''),
      content: contentHtml,
      date: safeDateString,
      rawDate: d.getTime(),
      imageUrl: item._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
      author: {
        name: item._embedded?.author?.[0]?.name || 'FSAN Staff',
        avatar: item.author_avatar_url || null
      },
      type,
      sport,
      slug: item.slug || item.id.toString(),
      youtubeId
    };
  });

  const formattedPodcasts = podcasts.map(item => {
    const cats = item.category_slugs || []; 
    
    let sport = 'All';
    if (cats.includes('football') || cats.includes('nfl')) sport = 'Football';
    if (cats.includes('basketball') || cats.includes('nba')) sport = 'Basketball';
    if (cats.includes('baseball') || cats.includes('mlb')) sport = 'Baseball';

    const d = new Date(item.date);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const safeDateString = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

    return {
      id: item.id.toString(),
      title: stripTags(item.title?.rendered || ''),
      excerpt: stripTags(item.excerpt?.rendered || ''),
      content: item.content?.rendered || '',
      date: safeDateString,
      rawDate: d.getTime(),
      imageUrl: item._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
      author: {
        name: item._embedded?.author?.[0]?.name || 'FSAN Staff',
        avatar: item.author_avatar_url || null
      },
      type: 'podcast',
      sport,
      slug: item.slug || item.id.toString(),
      spreakerId: item.spreaker_episode_id || null,
      spreakerShowId: item.spreaker_show_id || null
    };
  });

  const combinedContent = [...formattedPosts, ...formattedVideos, ...formattedPodcasts].sort((a, b) => b.rawDate - a.rawDate);
  return combinedContent.map(({ rawDate, ...rest }) => rest);
}

export async function generateMetadata({ params }) {
  const { slug: rawSlug } = await params;
  const decodedSlug = safeDecodeSlug(rawSlug);
  const lossyName = decodedSlug.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const espnData = await getESPNPlayerData(lossyName, decodedSlug);
  const officialName = espnData?.fullName || espnData?.displayName || lossyName;

  return {
    title: `${officialName} | FSAN`,
  };
}

export default async function PlayerPage({ params }) {
  const { slug: rawSlug } = await params;
  const decodedSlug = safeDecodeSlug(rawSlug);
  const lossyName = decodedSlug.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

  const espnData = await getESPNPlayerData(lossyName, decodedSlug);
  const playerSport = espnData?.sportName || 'All';
  const officialName = espnData?.fullName || espnData?.displayName || lossyName;

  let content = [];
  let proToolsMenu = [];
  let connectMenu = [];

  try {
    const [fetchedContent, fetchedProTools, fetchedConnect] = await Promise.all([
      getPlayerContent(officialName, playerSport),
      typeof getMenuBySlug === 'function' ? getMenuBySlug(`pro-tools-${playerSport.toLowerCase()}`) : Promise.resolve([]),
      typeof getMenuBySlug === 'function' ? getMenuBySlug(`connect-${playerSport.toLowerCase()}`) : Promise.resolve([]),
    ]);
    content = fetchedContent;
    proToolsMenu = fetchedProTools;
    connectMenu = fetchedConnect;
  } catch (e) {
    console.error("Player page data fetch failed:", e);
  }

  return (
    <PlayerClient 
       playerName={officialName}
       rawSlug={rawSlug}
       espnData={espnData}
       content={content}
       proToolsMenu={proToolsMenu}
       connectMenu={connectMenu}
       playerSport={playerSport} 
    />
  );
}