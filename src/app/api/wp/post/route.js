import { NextResponse } from 'next/server';

const WP_GRAPHQL_URL = 'https://admin.fsan.com/graphql';

const SINGLE_POST_CONTENT_QUERY = `
  query GetSinglePostContent($slug: ID!) {
    post(id: $slug, idType: SLUG) {
      id
      slug
      title
      content
    }
  }
`;

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSlug = (searchParams.get('slug') || '').trim();

    // Strict input validation: non-empty, reasonable length, no whitespace or control characters
    if (!rawSlug || rawSlug.length > 250 || /[\s\x00-\x1f\x7f]/.test(rawSlug)) {
      return NextResponse.json(
        { success: false, message: 'Invalid post slug.' },
        { status: 400 }
      );
    }

    const res = await fetch(WP_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: SINGLE_POST_CONTENT_QUERY.trim(),
        variables: { slug: rawSlug },
      }),
      next: { revalidate: 300 },
    });

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return NextResponse.json(
        { success: false, message: 'Unable to retrieve post from WordPress.' },
        { status: 502 }
      );
    }

    const json = await res.json();
    const post = json?.data?.post;

    if (!post) {
      return NextResponse.json(
        { success: false, message: 'Post not found.' },
        { status: 404 }
      );
    }

    let contentHtml = post.content || '';
    let youtubeId = null;

    const ytRegex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
    const ytMatch = contentHtml.match(ytRegex);
    if (ytMatch && ytMatch[1]) {
      youtubeId = ytMatch[1];
      contentHtml = contentHtml.replace(/<iframe[^>]*>.*?<\/iframe>/gi, '');
    }

    return NextResponse.json(
      {
        success: true,
        id: post.id,
        slug: post.slug,
        title: post.title,
        content: contentHtml,
        youtubeId,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.error('Failed to fetch single post content:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to load post.' },
      { status: 500 }
    );
  }
}