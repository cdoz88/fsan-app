import { cache } from 'react';
import { notFound } from 'next/navigation';
import ClientManager from '../../../../components/ClientManager';
import { fetchPosts, fetchGraphQL, getMenuBySlug, formatPost } from '../../../../utils/api';

// Cache rendered single-content pages for 5 minutes (new links still render fresh on first visit)
export const revalidate = 300;

// Strict allowlists prevent bots probing random URLs from triggering WordPress queries
const ALLOWED_SPORTS = new Set(['all', 'football', 'basketball', 'baseball', 'racing', 'golf']);
const ALLOWED_VIEWS = new Set(['home', 'articles', 'videos', 'shorts', 'podcasts']);

function safeDecodeSlug(rawSlug) {
  if (!rawSlug) return '';
  try {
    return decodeURIComponent(rawSlug);
  } catch {
    return rawSlug;
  }
}

function matchesSlug(post, rawSlug, decodedSlug) {
  if (!post?.slug) return false;
  if (post.slug === rawSlug || post.slug === decodedSlug) return true;
  return safeDecodeSlug(post.slug) === decodedSlug;
}

// Adapts a WPGraphQL post node into the standard WordPress shape expected by formatPost()
function adaptGraphQLPost(node) {
  if (!node) return null;
  return {
    id: node.databaseId || node.id,
    slug: node.slug,
    title: { rendered: node.title || 'Untitled' },
    content: { rendered: node.content || '' },
    excerpt: { rendered: node.excerpt || '' },
    date: node.date,
    link: node.link || '',
    post_type: 'post',
    category_slugs: node.categories?.nodes?.map(c => c.slug) || [],
    author_avatar_url: node.author?.node?.avatar?.url || null,
    _embedded: {
      author: node.author?.node?.name ? [{ name: node.author.node.name }] : [],
      'wp:featuredmedia': node.featuredImage?.node?.sourceUrl
        ? [{ source_url: node.featuredImage.node.sourceUrl }]
        : [],
    },
  };
}

// Normalizes a standard WP REST response so formatPost() always receives category_slugs and post_type
function normalizeWpRestPost(rawPost, fallbackPostType = 'post') {
  if (!rawPost) return null;
  let categorySlugs = rawPost.category_slugs;
  if (!Array.isArray(categorySlugs) || categorySlugs.length === 0) {
    const embeddedTerms = rawPost._embedded?.['wp:term']?.flat() || [];
    categorySlugs = embeddedTerms.map(term => term?.slug).filter(Boolean);
  }
  return {
    ...rawPost,
    post_type: rawPost.post_type || rawPost.type || fallbackPostType,
    category_slugs: categorySlugs,
  };
}

async function fetchSinglePostViaGraphQL(decodedSlug) {
  const query = `
    query GetSinglePostBySlug($slug: ID!) {
      post(id: $slug, idType: SLUG) {
        databaseId
        slug
        title
        content
        excerpt
        date
        link
        author {
          node {
            name
            avatar {
              url
            }
          }
        }
        featuredImage {
          node {
            sourceUrl
          }
        }
        categories {
          nodes {
            slug
          }
        }
      }
    }
  `;

  const data = await fetchGraphQL(query, { slug: decodedSlug });
  if (!data?.post) return null;
  return formatPost(adaptGraphQLPost(data.post));
}

async function fetchSinglePostViaRest(decodedSlug, endpointType) {
  const safeEndpoint = endpointType === 'yt2posts_youtube' ? 'yt2posts_youtube' : 'posts';
  const url = `https://admin.fsan.com/wp-json/wp/v2/${safeEndpoint}?slug=${encodeURIComponent(decodedSlug)}&_embed`;

  try {
    const res = await fetch(url, { next: { revalidate: 300 } });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) return null;

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) return null;

    return formatPost(normalizeWpRestPost(items[0], safeEndpoint === 'yt2posts_youtube' ? 'yt2posts_youtube' : 'post'));
  } catch (error) {
    console.error(`Single WP REST lookup failed for ${decodedSlug}:`, error.message);
    return null;
  }
}

// Fetches a single older post directly by slug (1 lightweight cached request instead of 15 parallel archive pages)
async function fetchSinglePostBySlug(decodedSlug, viewLower) {
  if (!decodedSlug) return null;

  // Videos & shorts use the yt2posts_youtube custom post type
  if (viewLower === 'videos' || viewLower === 'shorts') {
    return await fetchSinglePostViaRest(decodedSlug, 'yt2posts_youtube');
  }

  // Podcasts benefit from REST fields (acast/spreaker IDs) first, with GraphQL as backup if WP Ghost restricts wp/v2
  if (viewLower === 'podcasts') {
    const restPost = await fetchSinglePostViaRest(decodedSlug, 'posts');
    if (restPost) return restPost;
    return await fetchSinglePostViaGraphQL(decodedSlug);
  }

  // Articles & home links: use parameterized GraphQL first, then WP REST fallback
  const gqlPost = await fetchSinglePostViaGraphQL(decodedSlug);
  if (gqlPost) return gqlPost;
  return await fetchSinglePostViaRest(decodedSlug, 'posts');
}

// Deduplicates data fetching between generateMetadata() and SingleContentPage() within the same render
const getSinglePageData = cache(async (rawSport, rawView, rawSlug) => {
  const sportLower = (rawSport || '').toLowerCase();
  const viewLower = (rawView || '').toLowerCase();

  if (!ALLOWED_SPORTS.has(sportLower) || !ALLOWED_VIEWS.has(viewLower)) {
    return { invalid: true };
  }

  const activeSport = sportLower.charAt(0).toUpperCase() + sportLower.slice(1);
  const decodedSlug = safeDecodeSlug(rawSlug);
  const targetType = viewLower === 'home' ? 'all' : (viewLower === 'podcasts' ? 'podcasts' : viewLower);

  // Use capitalized activeSport so this shares Vercel's cache key with /[sport]/[view]/page.jsx
  const { posts: initialPosts, totalPages } = await fetchPosts(activeSport, targetType, 1);
  let selectedPost = initialPosts.find(p => matchesSlug(p, rawSlug, decodedSlug)) || null;

  // 1. Direct single-post lookup by slug (cached 5 min — replaces cache-busting & 15-page archive storms)
  if (!selectedPost) {
    selectedPost = await fetchSinglePostBySlug(decodedSlug, viewLower);
  }

  // 2. Gentle sequential fallback (max 2 extra cached pages) only if custom video CPT wasn't exposed on wp/v2
  if (!selectedPost && totalPages > 1) {
    const maxExtraPage = Math.min(totalPages, 3);
    for (let page = 2; page <= maxExtraPage; page++) {
      const { posts: pagePosts } = await fetchPosts(activeSport, targetType, page);
      const found = pagePosts.find(p => matchesSlug(p, rawSlug, decodedSlug));
      if (found) {
        selectedPost = found;
        break;
      }
    }
  }

  return {
    invalid: false,
    activeSport,
    sportLower,
    viewLower,
    initialPosts,
    totalPages,
    selectedPost,
  };
});

export async function generateMetadata({ params }) {
  const { sport, view, slug } = await params;
  const pageData = await getSinglePageData(sport, view, slug);

  if (pageData.invalid || !pageData.selectedPost) {
    return {
      title: 'Article Not Found | FSAN',
    };
  }

  return {
    title: `${pageData.selectedPost.title} | FSAN`,
    openGraph: {
      images: [pageData.selectedPost.imageUrl].filter(Boolean),
    },
  };
}

export default async function SingleContentPage({ params }) {
  const { sport, view, slug } = await params;
  const pageData = await getSinglePageData(sport, view, slug);

  if (pageData.invalid) {
    notFound();
  }

  const { activeSport, sportLower, viewLower, initialPosts, totalPages, selectedPost } = pageData;

  // Ensure the found post is injected into the feed so the UI can render it
  let finalPosts = [...initialPosts];
  if (selectedPost && !initialPosts.find(p => String(p.id) === String(selectedPost.id))) {
    finalPosts = [selectedPost, ...initialPosts];
  }

  let proToolsMenu = [];
  let connectMenu = [];
  try {
    [proToolsMenu, connectMenu] = await Promise.all([
      getMenuBySlug(`pro-tools-${sportLower}`),
      getMenuBySlug(`connect-${sportLower}`),
    ]);
  } catch (e) {
    console.error('Menu fetch failed on single content page:', e);
  }

  // Render VideosArchive behind the modal if the URL view is /shorts/
  const clientView = viewLower === 'shorts' ? 'videos' : viewLower;

  return (
    <ClientManager 
      initialPosts={finalPosts} 
      activeSport={activeSport} 
      currentView={clientView} 
      initialHasMore={1 < totalPages}
      autoOpenItem={selectedPost} 
      proToolsMenu={proToolsMenu}
      connectMenu={connectMenu}
    />
  );
}