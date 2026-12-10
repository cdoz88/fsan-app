import ClientManager from '../../../components/ClientManager';
import { fetchPosts, fetchGraphQL, getMenuBySlug } from '../../../utils/api';
import { redirect, notFound } from 'next/navigation';
import sanitizeHtml from 'sanitize-html';

// Strict allowlists stop bots probing invalid URLs from triggering WordPress requests
const ALLOWED_SPORTS = new Set(['all', 'football', 'basketball', 'baseball', 'racing', 'golf']);
const ALLOWED_VIEWS = new Set(['home', 'articles', 'videos', 'podcasts', 'search']);

// Parameterized GraphQL search queries (prevents GraphQL injection and omits heavy `content` field to stay under 2MB)
const SEARCH_POSTS_WITH_CATEGORY_QUERY = `
  query GetSearchWithCategory($search: String!, $categoryName: String!) {
    posts(where: { search: $search, categoryName: $categoryName }, first: 20) {
      nodes {
        id
        title
        excerpt
        date
        slug
        author { node { name avatar { url } } }
        featuredImage { node { sourceUrl } }
        categories { nodes { name } }
      }
    }
  }
`;

const SEARCH_POSTS_ALL_QUERY = `
  query GetSearchAll($search: String!) {
    posts(where: { search: $search }, first: 20) {
      nodes {
        id
        title
        excerpt
        date
        slug
        author { node { name avatar { url } } }
        featuredImage { node { sourceUrl } }
        categories { nodes { name } }
      }
    }
  }
`;

export async function generateMetadata({ params }) {
  const { sport, view } = await params;
  const sportLower = (sport || '').toLowerCase();
  const viewLower = (view || '').toLowerCase();

  if (!ALLOWED_SPORTS.has(sportLower) || !ALLOWED_VIEWS.has(viewLower)) {
    return { title: 'FSAN' };
  }

  const activeSport = sportLower.charAt(0).toUpperCase() + sportLower.slice(1);
  
  if (activeSport === 'All') {
    if (viewLower === 'home') return { title: 'The Wire | FSAN' };
    if (viewLower === 'articles') return { title: 'Articles | FSAN' };
    if (viewLower === 'videos') return { title: 'Videos | FSAN' };
    if (viewLower === 'podcasts') return { title: 'Podcasts | FSAN' };
    
    const viewName = viewLower.charAt(0).toUpperCase() + viewLower.slice(1);
    return { title: `${viewName} | FSAN` };
  }

  return {
    title: `${activeSport} | FSAN`,
  };
}

export default async function DynamicPage({ params, searchParams }) {
  const { sport, view } = await params;
  const { q } = await searchParams;

  const sportLower = (sport || '').toLowerCase();
  const viewLower = (view || '').toLowerCase();

  if (!ALLOWED_SPORTS.has(sportLower) || !ALLOWED_VIEWS.has(viewLower)) {
    notFound();
  }
  
  const activeSport = sportLower.charAt(0).toUpperCase() + sportLower.slice(1);
  const trimmedQuery = typeof q === 'string' ? q.trim().slice(0, 150) : '';
  
  let posts = [];
  let totalPages = 1;
  let hasMore = false;

  // --- MAGIC SEARCH ROUTING ---
  if (viewLower === 'search' && trimmedQuery) {
     
     let playerRedirectSlug = null;

     const searchWords = trimmedQuery.split(/\s+/);
     const isPotentiallyPlayer = searchWords.length >= 2;

     if (isPotentiallyPlayer) {
         try {
            const espnQuery = activeSport !== 'All' ? `${trimmedQuery} ${activeSport}` : trimmedQuery;
            
            const searchRes = await fetch(`https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(espnQuery)}&limit=30`, {
              next: { revalidate: 300 },
            });
            const espnContentType = searchRes.headers.get('content-type') || '';
            if (searchRes.ok && espnContentType.includes('application/json')) {
               const searchData = await searchRes.json();
               const allContents = searchData?.results?.flatMap(r => r.contents || []) || [];

               const validAthletes = allContents.filter(c => c.uid && c.uid.includes('~a:'));

               let targetSportCode = null;
               if (activeSport === 'Football') targetSportCode = 's:20~';
               else if (activeSport === 'Basketball') targetSportCode = 's:40~';
               else if (activeSport === 'Baseball') targetSportCode = 's:1~';
               else if (activeSport === 'Golf') targetSportCode = 's:300~';

               let athleteResult = null;
               if (targetSportCode) {
                   athleteResult = validAthletes.find(c => c.uid.includes(targetSportCode));
               }

               if (!athleteResult && validAthletes.length > 0) {
                   athleteResult = validAthletes[0];
               }

               if (athleteResult) {
                  playerRedirectSlug = trimmedQuery.toLowerCase().replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, '').replace(/['.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
               }
            }
         } catch(e) {
            console.error("ESPN Search Check Error:", e);
         }
     }

     if (playerRedirectSlug) {
        redirect(`/player/${playerRedirectSlug}`);
     }

     let processedQuery = trimmedQuery.toLowerCase();
     if (processedQuery === 'start sit') processedQuery = 'start/sit';

     const safeSearchTerm = `"${processedQuery}"`;
     const sportSlug = activeSport !== 'All' ? sportLower : '';

     // Safely strip all HTML tags for excerpts
     const stripTags = (html) => html ? sanitizeHtml(html, { allowedTags: [] }).trim() : '';
     const ytRegex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;

     // 1. Parameterized, cached GraphQL article search (without heavy `content` bodies)
     try {
       const gqlData = sportSlug
         ? await fetchGraphQL(SEARCH_POSTS_WITH_CATEGORY_QUERY, { search: safeSearchTerm, categoryName: sportSlug })
         : await fetchGraphQL(SEARCH_POSTS_ALL_QUERY, { search: safeSearchTerm });

       const rawPosts = gqlData?.posts?.nodes || [];

       const gqlPosts = rawPosts.reduce((acc, post) => {
          const cats = post.categories?.nodes?.map(c => c.name.toLowerCase()) || [];
          if (cats.some(c => c.includes('pod') || c.includes('video') || c.includes('short'))) return acc;

          let postSport = activeSport;
          if (postSport === 'All') {
            if (cats.includes('football') || cats.includes('nfl')) postSport = 'Football';
            else if (cats.includes('basketball') || cats.includes('nba')) postSport = 'Basketball';
            else if (cats.includes('baseball') || cats.includes('mlb')) postSport = 'Baseball';
            else if (cats.includes('racing') || cats.includes('nascar') || cats.includes('f1')) postSport = 'Racing';
            else if (cats.includes('golf') || cats.includes('pga')) postSport = 'Golf';
          }

          const d = new Date(post.date);
          const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          const safeDateString = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

          acc.push({
            id: post.id,
            title: post.title,
            excerpt: stripTags(post.excerpt),
            content: '',
            needsContent: true, // Full body is loaded on demand via /api/wp/post when clicked in ClientManager
            date: safeDateString,
            rawDate: d.getTime(),
            imageUrl: post.featuredImage?.node?.sourceUrl || null,
            author: { name: post.author?.node?.name || 'FSAN Staff', avatar: post.author?.node?.avatar?.url || null },
            type: 'article',
            sport: postSport,
            slug: post.slug,
            youtubeId: null
          });
          return acc;
       }, []);

       posts = [...posts, ...gqlPosts];
     } catch (e) {
       console.error("Search GraphQL Error:", e);
     }

     // 2. Cached single-page video & podcast search (50 items each, revalidated every 5 min)
     try {
       const sportParam = sportSlug ? `&sport=${encodeURIComponent(sportSlug)}` : '';
       
       const vUrl = `https://admin.fsan.com/wp-json/fsan/v1/feed?type=videos&per_page=50&page=1${sportParam}`;
       const pUrl = `https://admin.fsan.com/wp-json/fsan/v1/feed?type=podcasts&per_page=50&page=1${sportParam}`;

       const [vRes, pRes] = await Promise.all([
         fetch(vUrl, { next: { revalidate: 300 } }).catch(() => null),
         fetch(pUrl, { next: { revalidate: 300 } }).catch(() => null),
       ]);

       let vids = [];
       if (vRes && vRes.ok && (vRes.headers.get('content-type') || '').includes('application/json')) {
         const vData = await vRes.json();
         if (Array.isArray(vData)) vids = vData;
       }

       let pods = [];
       if (pRes && pRes.ok && (pRes.headers.get('content-type') || '').includes('application/json')) {
         const pData = await pRes.json();
         if (Array.isArray(pData)) pods = pData;
       }

       const searchTerms = processedQuery.split(/[\s/]+/).filter(Boolean);

       const matchedVids = vids.filter(v => {
         const title = (v.title?.rendered || '').toLowerCase();
         const content = (v.content?.rendered || '').toLowerCase();
         const desc = (v.youtube_description || '').toLowerCase();
         const combinedText = `${title} ${content} ${desc}`;
         return searchTerms.every(term => combinedText.includes(term));
       });

       const matchedPods = pods.filter(p => {
         const cats = p.category_slugs || [];
         if (cats.includes('football-podcast') || cats.includes('podcast-basketball') || cats.includes('podcast-baseball')) return false;

         const title = (p.title?.rendered || '').toLowerCase();
         const content = (p.content?.rendered || '').toLowerCase();
         const combinedText = `${title} ${content}`;
         return searchTerms.every(term => combinedText.includes(term));
       });

       const formattedVids = matchedVids.map(v => {
         const cats = v.category_slugs || [];
         const d = new Date(v.date);
         const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
         const safeDateString = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

         let contentHtml = v.content?.rendered || '';
         let youtubeId = null;
         const ytMatch = contentHtml.match(ytRegex);
         if (ytMatch && ytMatch[1]) {
             youtubeId = ytMatch[1];
             contentHtml = contentHtml.replace(/<iframe[^>]*>.*?<\/iframe>/gi, '');
         }

         if (v.youtube_description) {
             contentHtml += `<br/><br/><div>${v.youtube_description.replace(/(?:\r\n|\r|\n)/g, '<br/>')}</div>`;
         }

         return {
           id: v.id.toString(),
           title: stripTags(v.title?.rendered || ''),
           excerpt: stripTags(v.excerpt?.rendered || ''),
           content: contentHtml,
           date: safeDateString,
           rawDate: d.getTime(),
           imageUrl: v._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
           author: { name: v._embedded?.author?.[0]?.name || 'FSAN Staff', avatar: v.author_avatar_url || null },
           type: cats.includes('shorts') || cats.includes('short') || cats.includes('football-shorts') ? 'short' : 'video',
           sport: activeSport, 
           slug: v.slug || v.id.toString(), 
           youtubeId
         };
       });

       const formattedPods = matchedPods.map(p => {
         const d = new Date(p.date);
         const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
         const safeDateString = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

         return {
           id: p.id.toString(),
           title: stripTags(p.title?.rendered || ''),
           excerpt: stripTags(p.excerpt?.rendered || ''),
           content: p.content?.rendered || '',
           date: safeDateString,
           rawDate: d.getTime(),
           imageUrl: p._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
           author: { name: p._embedded?.author?.[0]?.name || 'FSAN Staff', avatar: p.author_avatar_url || null },
           type: 'podcast',
           sport: activeSport,
           slug: p.slug || p.id.toString(),
           spreakerId: p.spreaker_episode_id || null,
           spreakerShowId: p.spreaker_show_id || null
         };
       });

       posts = [...posts, ...formattedVids, ...formattedPods];
     } catch(e) {
       console.error("Search Feed Error:", e);
     }
     
     posts = posts
       .sort((a, b) => b.rawDate - a.rawDate)
       .map(({ rawDate, ...rest }) => rest);

  } else if (viewLower !== 'search') {
     const targetType = viewLower === 'home' ? 'all' : (viewLower === 'podcasts' ? 'podcasts' : viewLower);
     const data = await fetchPosts(activeSport, targetType, 1);
     posts = data.posts;
     totalPages = data.totalPages;
     hasMore = 1 < totalPages;
  }

  let proToolsMenu = [];
  let connectMenu = [];
  try {
    [proToolsMenu, connectMenu] = await Promise.all([
      getMenuBySlug(`pro-tools-${sportLower}`),
      getMenuBySlug(`connect-${sportLower}`),
    ]);
  } catch (e) {
    console.error("Menu fetch failed on dynamic page:", e);
  }

  return (
    <ClientManager 
      initialPosts={posts} 
      activeSport={activeSport} 
      currentView={viewLower} 
      initialHasMore={hasMore} 
      proToolsMenu={proToolsMenu}
      connectMenu={connectMenu}
      searchQuery={trimmedQuery}
    />
  );
}