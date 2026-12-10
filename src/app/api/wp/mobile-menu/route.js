import { NextResponse } from 'next/server';

const WP_GRAPHQL_URL = 'https://admin.fsan.com/graphql';

const MOBILE_MENU_QUERY = `
  query GetMobileMenu {
    menu(id: "mobile-nav", idType: SLUG) {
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

export async function GET() {
  try {
    const res = await fetch(WP_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: MOBILE_MENU_QUERY.trim() }),
      next: { revalidate: 300 },
    });

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return NextResponse.json({ menuItems: [] }, { status: 200 });
    }

    const json = await res.json();
    const menuItems = json?.data?.menu?.menuItems?.nodes || [];

    return NextResponse.json(
      { menuItems },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.error('Failed to fetch mobile menu from WP:', error);
    return NextResponse.json({ menuItems: [] }, { status: 200 });
  }
}