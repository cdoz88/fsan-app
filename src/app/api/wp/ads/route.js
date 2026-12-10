import { NextResponse } from 'next/server';

const WP_GRAPHQL_URL = 'https://admin.fsan.com/graphql';

const GLOBAL_ADS_QUERY = `
  query GetGlobalAds {
    globalAds {
      id headline subtext buttonText buttonLink bgColor bgColor2 bgGradientType btnColor btnTextColor borderColor pattern bgImage fgImage sport pages placements startDate endDate
    }
  }
`;

export async function GET() {
  try {
    const res = await fetch(WP_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: GLOBAL_ADS_QUERY.trim() }),
      next: { revalidate: 300 },
    });

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return NextResponse.json({ globalAds: [] }, { status: 200 });
    }

    const json = await res.json();
    const globalAds = json?.data?.globalAds || [];

    return NextResponse.json(
      { globalAds },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.error('Failed to fetch global ads from WP:', error);
    return NextResponse.json({ globalAds: [] }, { status: 200 });
  }
}