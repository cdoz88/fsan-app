const ALLOWED_WP_HOST = 'admin.fsan.com';
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_RETRIES = 1;
const DEFAULT_RETRY_DELAY_MS = 350;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableStatus = (status) => status === 502 || status === 503 || status === 504;

const isRetryableError = (error) => {
  if (!error) return false;
  const code = error?.cause?.code || error?.code || '';
  const name = error?.name || '';
  const message = String(error?.message || '').toLowerCase();

  return (
    name === 'AbortError' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'UND_ERR_SOCKET' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    message.includes('fetch failed') ||
    message.includes('terminated') ||
    message.includes('other side closed')
  );
};

// Strict host-validated fetch with timeout and 1 automatic retry for transient Hostinger socket drops
async function fetchWithRetry(
  url,
  options = {},
  {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = DEFAULT_RETRIES,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  } = {}
) {
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error('Invalid WordPress request URL');
  }

  // Rafter SSRF Safeguard: only allow HTTPS requests to admin.fsan.com
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== ALLOWED_WP_HOST) {
    throw new Error(`Blocked disallowed outbound host: ${parsedUrl.hostname}`);
  }

  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(parsedUrl.toString(), {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Retry once on transient gateway errors (502/503/504), never on 4xx firewall/auth errors
      if (isRetryableStatus(res.status) && attempt < retries) {
        await sleep(retryDelayMs);
        continue;
      }

      return res;
    } catch (error) {
      clearTimeout(timeoutId);
      lastError = error;

      if (attempt < retries && isRetryableError(error)) {
        await sleep(retryDelayMs);
        continue;
      }

      throw error;
    }
  }

  throw lastError;
}

const decodeWP = (text) => {
  if (!text) return '';
  return text.replace(/\[vc_raw_html[^\]]*\](.*?)\[\/vc_raw_html\]/gi, (match, b64) => {
    try {
      const cleanB64 = b64.replace(/\s/g, '');
      return decodeURIComponent(atob(cleanB64));
    } catch(e) {
      return '';
    }
  });
};

export const formatPost = (post) => {
  let slugs = [];
  if (Array.isArray(post.category_slugs)) {
      slugs = post.category_slugs;
  } else if (typeof post.category_slugs === 'string') {
      slugs = [post.category_slugs];
  }
  
  const slugString = slugs.join(' ').toLowerCase();
  const titleString = (post.title?.rendered || '').toLowerCase();
  
  let sport = 'All'; 
  
  if (
      slugString.includes('football') || 
      slugString.includes('nfl') || 
      slugString.includes('dynasty') ||
      titleString.includes('football') ||
      titleString.includes('nfl') ||
      titleString.includes('dynasty')
  ) {
      sport = 'Football';
  } 
  else if (slugString.includes('basketball') || slugString.includes('nba')) {
      sport = 'Basketball';
  } 
  else if (slugString.includes('baseball') || slugString.includes('mlb')) {
      sport = 'Baseball';
  }
  else if (slugString.includes('racing') || slugString.includes('nascar') || slugString.includes('f1')) {
      sport = 'Racing';
  }
  else if (slugString.includes('golf') || slugString.includes('pga')) {
      sport = 'Golf';
  }

  let defaultType = post.post_type === 'yt2posts_youtube' ? 'video' : 'article';
  let type = defaultType;
  if (slugs.some(s => s.includes('shorts'))) type = 'short';

  let cleanContent = decodeWP(post.content?.rendered || '');
  let excerpt = decodeWP(post.excerpt?.rendered || '');

  const showMatch = cleanContent.match(/show_id=([0-9]+)/);
  const epMatch = cleanContent.match(/episode_id=([0-9]+)/);
  
  let acastShowId = post.acast_show_id || (showMatch ? showMatch[1] : null);
  let rawAcastId = post.acast_episode_id || (epMatch ? epMatch[1] : null);
  
  let spreakerShowId = post.spreaker_show_id || null;
  let spreakerId = post.spreaker_episode_id || null;

  if (rawAcastId && rawAcastId.includes('spreaker.com')) {
      const parts = rawAcastId.split('/');
      spreakerId = parts[parts.length - 1];
  }

  if (spreakerId) {
      rawAcastId = null; 
  }

  let finalAcastId = null;
  if (rawAcastId) {
      let cleanId = rawAcastId.replace('acast:', '').replace(/^https?:\/\//, '').trim();
      let episodePart = cleanId;
      
      if (cleanId.includes('/')) {
          const parts = cleanId.split('/').filter(Boolean);
          episodePart = parts[parts.length - 1]; 
      }
      
      const isBson = /^[a-f0-9]{24}$/i.test(episodePart);
      
      if (isBson) {
          if (acastShowId) {
              finalAcastId = `${acastShowId}/${episodePart}`;
          } else {
              finalAcastId = episodePart;
          }
      }
  }

  const isMasterCategory = slugs.some(s => [
      'football-podcast', 'podcast-football', 
      'basketball-podcast', 'podcast-basketball', 
      'baseball-podcast', 'podcast-baseball', 
      'racing-podcast', 'podcast-racing',
      'golf-podcast', 'podcast-golf'
  ].includes(s));
  
  const isEpisodeCategory = slugs.some(s => [
      'football-pod-episode', 'basketball-pod-episode', 
      'baseball-pod-episode', 'racing-pod-episode', 
      'golf-pod-episode', 'pod-episode'
  ].includes(s));
  
  const isMasterShow = !rawAcastId && !spreakerId && ((!!acastShowId || !!spreakerShowId) || isMasterCategory);

  if (finalAcastId || acastShowId || spreakerId || spreakerShowId || isMasterCategory || isEpisodeCategory || cleanContent.includes('acast')) {
     type = 'podcast';
  }

  const stripTags = (html) => html.replace(/\[\/?vc_[^\]]+\]/gi, '').replace(/\[acast[^\]]*\]/gi, '').trim();
  cleanContent = stripTags(cleanContent);
  excerpt = stripTags(excerpt);

  let imageUrl = post._embedded?.['wp:featuredmedia']?.[0]?.source_url || null;

  const date = new Date(post.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
  const rawTimestamp = new Date(post.date).getTime();
  
  const authorName = post._embedded?.author?.[0]?.name || 'FSAN Staff';
  const authorAvatar = post.author_avatar_url || null; 

  let youtubeId = null;
  let customYtDesc = post.youtube_description;

  const ytRegex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
  const ytMatch = cleanContent.match(ytRegex);
  if (ytMatch && ytMatch[1]) {
    youtubeId = ytMatch[1];
    cleanContent = cleanContent.replace(/<iframe.*?<\/iframe>/i, ''); 
  }

  if ((type === 'video' || type === 'short') && customYtDesc && typeof customYtDesc === 'string' && customYtDesc.trim().length > 0) {
    let formattedDesc = customYtDesc.replace(/(?:\r\n|\r|\n)/g, '<br/>');
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    formattedDesc = formattedDesc.replace(urlRegex, (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer" style="text-decoration: underline; color: #60a5fa;">${url}</a>`);
    cleanContent = formattedDesc;
  }

  return {
    id: post.id,
    slug: post.slug, 
    title: post.title?.rendered || 'Untitled',
    content: cleanContent,
    excerpt: excerpt,
    date,
    rawTimestamp,
    sport,
    type,
    isMasterShow, 
    category_slugs: slugs,
    imageUrl,
    author: {
      name: authorName,
      avatar: authorAvatar
    },
    youtubeId,
    acastId: finalAcastId,
    acastShowId, 
    spreakerId, 
    spreakerShowId, 
    link: post.link
  };
};

export const fetchPosts = async (activeSport, targetType, currentPage = 1) => {
  try {
    let rawPosts = [];
    let totalPages = 1;
    // Cache feed responses for 5 minutes and keep batch sizes under Next.js's 2MB Data Cache limit
    const fetchOptions = { next: { revalidate: 300 } }; 

    const safeSport = encodeURIComponent(activeSport || 'All');
    const safeType = encodeURIComponent(targetType || 'articles');
    const safePage = Math.max(1, parseInt(currentPage, 10) || 1);
    let endpoints = [];

    if (targetType === 'all') {
      endpoints = [
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=12&page=${safePage}&sport=${safeSport}&type=articles`,
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=24&page=${safePage}&sport=${safeSport}&type=videos`,
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=12&page=${safePage}&sport=${safeSport}&type=podcasts`,
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=20&page=1&sport=All&type=shows`
      ];
    } else if (targetType === 'podcasts') {
      // Keeps the Racing/Golf catch-all logic while cutting payload size to avoid Hostinger CPU spikes
      endpoints = [
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=15&page=${safePage}&sport=${safeSport}&type=podcasts`,
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=15&page=${safePage}&sport=${safeSport}&type=articles`, 
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=30&page=1&sport=All&type=shows`
      ];
    } else {
      // Single-page fetch keeps payload fast and under the 2MB Next.js cache limit
      const fetchLimit = targetType === 'videos' ? 24 : targetType === 'shorts' ? 20 : 15;
      endpoints = [
        `https://admin.fsan.com/wp-json/fsan/v1/feed?per_page=${fetchLimit}&page=${safePage}&sport=${safeSport}&type=${safeType}`
      ];
    }

    const responses = await Promise.all(
      endpoints.map(url =>
        fetchWithRetry(url, fetchOptions).catch((err) => {
          console.error(`WP feed network error for ${url}:`, err.message);
          return null;
        })
      )
    );
    
    responses.forEach((res, idx) => {
      if (res && res.ok) {
        const tp = parseInt(res.headers.get('X-WP-TotalPages') || '1', 10);
        if (tp > totalPages) totalPages = tp;
      } else if (res) {
        console.warn(`WP feed returned HTTP ${res.status} for ${endpoints[idx]}`);
      }
    });

    const dataArrays = await Promise.all(responses.map(async (res) => {
      if (res && res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          try {
            return await res.json();
          } catch (err) {
            console.warn('WP feed JSON stream interrupted:', err.message);
            return [];
          }
        }
      }
      return [];
    }));

    let combinedRaw = dataArrays.flat().filter(post => post && post.id);

    const uniqueRawMap = new Map();
    combinedRaw.forEach(post => {
      if (!uniqueRawMap.has(post.id)) uniqueRawMap.set(post.id, post);
    });
    rawPosts = Array.from(uniqueRawMap.values());
    rawPosts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    let formattedPosts = rawPosts.map(formatPost);

    if (activeSport && activeSport !== 'All') {
        formattedPosts = formattedPosts.filter(p => p.sport.toLowerCase() === activeSport.toLowerCase());
    }

    if (targetType === 'podcasts') {
        formattedPosts = formattedPosts.filter(p => p.type === 'podcast');
    } else if (targetType === 'videos') {
        formattedPosts = formattedPosts.filter(p => p.type === 'video' || p.type === 'short');
    } else if (targetType === 'articles') {
        formattedPosts = formattedPosts.filter(p => p.type === 'article');
    }

    return { posts: formattedPosts, totalPages };
  } catch (error) {
    console.warn("API fetch failed: ", error);
    return { posts: [], totalPages: 1 };
  }
};

export async function fetchGraphQL(query, variables = {}) {
  const WP_GRAPHQL_URL = 'https://admin.fsan.com/graphql';

  const payload = {
    query: query.trim(),
  };
  
  if (Object.keys(variables).length > 0) {
    payload.variables = variables;
  }

  try {
    const res = await fetchWithRetry(WP_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      next: { revalidate: 300 }, 
    });

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      console.error('WPGraphQL returned non-JSON response:', res.status);
      return null;
    }

    const json = await res.json();
    if (json.errors) {
      console.error('GraphQL Errors:', json.errors);
      return null;
    }

    return json.data;
  } catch (error) {
    console.error('GraphQL Fetch Error:', error);
    return null;
  }
}

export async function getMenuBySlug(slug) {
  const query = `
    query GetMenu($id: ID!) {
      menu(id: $id, idType: SLUG) {
        menuItems {
          nodes {
            id
            label
            url
          }
        }
      }
    }
  `;

  const variables = { id: slug };
  const data = await fetchGraphQL(query, variables);
  
  return data?.menu?.menuItems?.nodes || [];
}

export const generatePlayerSlug = (name) => {
  return name.toLowerCase()
             .replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, '') 
             .replace(/['.]/g, '')                      
             .replace(/[^a-z0-9]+/g, '-')               
             .replace(/(^-|-$)/g, '');                  
};