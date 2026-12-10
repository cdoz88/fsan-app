"use client";
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Header from './Header';
import Sidebar from './Sidebar';
import ContentModal from './ContentModal';
import Home from './Home';
import VideosArchive from './VideosArchive';
import ArticlesArchive from './ArticlesArchive';
import PodcastsArchive from './PodcastsArchive';
import SearchResults from './SearchResults';
import { fetchPosts } from '../utils/api';
import sanitizeHtml from 'sanitize-html';

const sanitize = (dirty) => sanitizeHtml(dirty, { allowedTags: [], allowedAttributes: {} });

export default function ClientManager({ initialPosts, activeSport, currentView, initialHasMore, autoOpenItem, proToolsMenu, connectMenu, searchQuery }) {
  const router = useRouter();
  const [selectedItem, setSelectedItem] = useState(autoOpenItem || null);
  const [wpPosts, setWpPosts] = useState(initialPosts);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);

  // In-memory cache & race-condition guard for on-demand article loading (used by SearchResults)
  const articleCacheRef = useRef({});
  const activeSlugRef = useRef(autoOpenItem?.slug || null);

  const handleSelectItem = async (item) => {
    if (!item) {
      activeSlugRef.current = null;
      setSelectedItem(null);
      
      // If we exit a modal from the search page, go back to the search URL, otherwise base path.
      if (currentView === 'search') {
         const sportPrefix = activeSport === 'All' ? '' : `/${activeSport.toLowerCase()}`;
         window.history.pushState(null, '', `${sportPrefix}/search?q=${encodeURIComponent(searchQuery || '')}`);
      } else {
         const sportPrefix = activeSport === 'All' ? '' : `/${activeSport.toLowerCase()}`;
         const basePath = `${sportPrefix}/${currentView}`;
         window.history.pushState(null, '', basePath);
      }
      return;
    }

    const itemView = item.view || (item.type === 'article' ? 'articles' : item.type === 'podcast' ? 'podcasts' : 'videos');
    const sportPrefix = !item.sport || item.sport === 'All' ? '' : `/${item.sport.toLowerCase()}`;
    const newPath = `${sportPrefix}/${itemView}/${item.slug}`;
    window.history.pushState(null, '', newPath);
    activeSlugRef.current = item.slug;

    // On-demand fetch for lightweight article cards (keeps Search page responses well under 2MB)
    if (item.type === 'article' && item.needsContent) {
      const cached = articleCacheRef.current[item.slug];
      if (cached) {
        setSelectedItem({
          ...item,
          content: cached.content,
          youtubeId: cached.youtubeId || item.youtubeId,
          needsContent: false,
        });
        return;
      }

      // Open modal immediately while fetching full article body in the background
      setSelectedItem({
        ...item,
        content: '<p>Loading full article...</p>',
      });

      try {
        const res = await fetch(`/api/wp/post?slug=${encodeURIComponent(item.slug)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (data?.success && typeof data.content === 'string') {
          articleCacheRef.current[item.slug] = {
            content: data.content,
            youtubeId: data.youtubeId || null,
          };

          if (activeSlugRef.current === item.slug) {
            setSelectedItem((prev) =>
              prev && prev.slug === item.slug
                ? {
                    ...prev,
                    content: data.content,
                    youtubeId: data.youtubeId || prev.youtubeId,
                    needsContent: false,
                  }
                : prev
            );
          }
          return;
        }
        throw new Error('Missing article content');
      } catch (err) {
        console.error('Failed to load article body on demand:', err);
        if (activeSlugRef.current === item.slug) {
          const safeExcerpt = sanitize(item.excerpt || 'Unable to load the full article right now.');
          setSelectedItem((prev) =>
            prev && prev.slug === item.slug
              ? {
                  ...prev,
                  content: `<p>${safeExcerpt}</p><p>Unable to load the full article right now. Please try refreshing the page.</p>`,
                }
              : prev
          );
        }
      }
      return;
    }

    setSelectedItem(item);
  };

  useEffect(() => {
    if (autoOpenItem) {
      activeSlugRef.current = autoOpenItem.slug || null;
      setSelectedItem(autoOpenItem);
    }
  }, [autoOpenItem]);

  useEffect(() => {
    setWpPosts(initialPosts);
    setCurrentPage(1);
    setHasMore(initialHasMore);
  }, [initialPosts, activeSport, currentView]);

  const loadMorePosts = async () => {
    if (!isLoadingMore && hasMore && currentView !== 'search') {
      setIsLoadingMore(true);
      const nextPage = currentPage + 1;
      try {
        // FIX: Ensure we fetch 'podcasts' (which includes episodes) instead of just 'shows'
        const targetType = currentView === 'home' ? 'all' : (currentView === 'podcasts' ? 'podcasts' : currentView);
        const { posts, totalPages } = await fetchPosts(activeSport, targetType, nextPage);
        
        setWpPosts(prev => {
          const combined = [...prev, ...posts];
          const uniqueIds = new Set();
          return combined.filter(p => {
            if (uniqueIds.has(p.id)) return false;
            uniqueIds.add(p.id);
            return true;
          });
        });
        
        setCurrentPage(nextPage);
        setHasMore(nextPage < totalPages);
      } catch (error) {
        console.error(error);
      } finally {
        setIsLoadingMore(false);
      }
    }
  };

  const timelinePosts = wpPosts.filter(p => !p.isMasterShow);
  const articlePosts = timelinePosts.filter(p => p.type === 'article');
  const videoPosts = timelinePosts.filter(p => p.type === 'video' || p.type === 'short');
  const masterPodcasts = wpPosts.filter(p => p.isMasterShow).sort((a, b) => a.title.localeCompare(b.title));

  return (
    <>
      <Header activeSport={activeSport} />
      <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-10 flex flex-col lg:flex-row gap-8 w-full">
        <Sidebar activeSport={activeSport} proToolsMenu={proToolsMenu} connectMenu={connectMenu} />
        <div className="flex-1 w-full min-w-0">
          {currentView === 'home' && (
            <Home wpPosts={timelinePosts} masterPodcasts={masterPodcasts} activeSport={activeSport} setSelectedItem={handleSelectItem} isLoading={false} />
          )}
          {currentView === 'videos' && (
            <VideosArchive videos={videoPosts} activeSport={activeSport} setSelectedItem={handleSelectItem} loadMorePosts={loadMorePosts} isLoadingMore={isLoadingMore} />
          )}
          {currentView === 'articles' && (
            <ArticlesArchive articles={articlePosts} activeSport={activeSport} setSelectedItem={handleSelectItem} loadMorePosts={loadMorePosts} isLoadingMore={isLoadingMore} />
          )}
          {currentView === 'podcasts' && (
            <PodcastsArchive 
              podcasts={masterPodcasts} 
              episodes={wpPosts.filter(p => p.type === 'podcast' && !p.isMasterShow)}
              activeSport={activeSport} 
              setSelectedItem={handleSelectItem} 
              loadMorePosts={loadMorePosts}
              isLoadingMore={isLoadingMore}
              hasMore={hasMore}
            />
          )}
          {currentView === 'search' && (
            <SearchResults results={wpPosts} activeSport={activeSport} setSelectedItem={handleSelectItem} searchQuery={searchQuery} />
          )}
        </div>
      </div>
      {selectedItem && (
        <ContentModal selectedItem={selectedItem} setSelectedItem={handleSelectItem} videos={timelinePosts} />
      )}
    </>
  );
}