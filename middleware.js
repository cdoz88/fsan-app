import { NextResponse } from 'next/server';

// The US States where DNO paid entry is prohibited or highly restricted
const RESTRICTED_STATES = ['WA', 'NV', 'MT', 'HI', 'ID', 'LA', 'AZ', 'IA'];

export function middleware(request) {
  const url = request.nextUrl.clone();
  const hostname = request.headers.get('host');
  const cleanHost = hostname?.split(':')[0]?.toLowerCase();

  // Vercel automatically injects the ISO 3166-2 state code here (e.g., 'WA', 'NV')
  const userState = request.headers.get('x-vercel-ip-country-region');
  const isRestricted = userState && RESTRICTED_STATES.includes(userState.toUpperCase());

  // 1. Redirect old FSAN bookmark path directly to DraftNightOut.com
  if (url.pathname.startsWith('/football/draft-night-out')) {
    return NextResponse.redirect('https://draftnightout.com', 301);
  }

  // 1b. Keep production DNO routes strictly on draftnightout.com (excludes /dno-welcome on fsan.com)
  if (
    (cleanHost === 'fsan.com' || cleanHost === 'www.fsan.com') &&
    (url.pathname === '/dno' || url.pathname.startsWith('/dno/'))
  ) {
    const cleanPath = url.pathname.replace(/^\/dno/, '') || '/';
    const dnoRedirectUrl = new URL(`${cleanPath}${url.search}`, 'https://draftnightout.com');
    return NextResponse.redirect(dnoRedirectUrl, 307);
  }

  // 2. Subdomain Routing for Live Draft Board (board.draftnightout.com -> /dno-draft)
  if (
    cleanHost === 'board.draftnightout.com' ||
    cleanHost === 'www.board.draftnightout.com'
  ) {
    // Allow shared /api routes (e.g. NextAuth session) to pass through without path rewrite
    if (url.pathname.startsWith('/api')) {
      return NextResponse.next();
    }

    // Redirect explicit /dno-draft path to the clean subdomain URL
    if (url.pathname.startsWith('/dno-draft')) {
      url.pathname = url.pathname.replace('/dno-draft', '') || '/';
      return NextResponse.redirect(url);
    }

    // Invisibly rewrite clean URLs (e.g. / or /league-slug) to /dno-draft
    url.pathname = `/dno-draft${url.pathname === '/' ? '' : url.pathname}`;
    return NextResponse.rewrite(url);
  }

  // 3. Production Domain Routing for Draft Night Out
  if (
    cleanHost === 'draftnightout.com' ||
    cleanHost === 'www.draftnightout.com'
  ) {

    // --- API ROUTE HANDLING & GEOFENCING ---
    if (url.pathname.startsWith('/api')) {
      // If restricted, ONLY block login, registration, and checkout. 
      // Do NOT block /api/auth/session, otherwise the app will crash trying to check auth status.
      if (isRestricted) {
        if (
          url.pathname.includes('/checkout') || 
          url.pathname.includes('/signin') || 
          url.pathname.includes('/register')
        ) {
          return new NextResponse(
            JSON.stringify({ error: 'Draft Night Out is not legally available for registration or purchase in your state.' }),
            { status: 403, headers: { 'content-type': 'application/json' } }
          );
        }
      }
      
      // Let all other API routes proceed without rewriting their URL paths
      const apiResponse = NextResponse.next();
      if (isRestricted) {
        apiResponse.headers.set('x-dno-restricted-state', 'true');
      }
      return apiResponse;
    }
    // ----------------------------------------

    // Redirect explicit /dno path to the clean domain URL
    if (url.pathname.startsWith('/dno')) {
      url.pathname = url.pathname.replace('/dno', '') || '/';
      return NextResponse.redirect(url); 
    }
    
    // Invisibly rewrite clean URLs to the hidden /dno app folder
    url.pathname = `/dno${url.pathname === '/' ? '' : url.pathname}`;
    
    const response = NextResponse.rewrite(url);
    
    // Inject a custom header so the frontend knows the user is restricted
    if (isRestricted) {
      response.headers.set('x-dno-restricted-state', 'true');
    }
    
    return response;
  }

  // Otherwise, let regular FSAN traffic proceed normally
  return NextResponse.next();
}

export const config = {
  // Excludes static assets and images, but ALLOWS /api routes so we can block restricted states
  matcher: [
    '/((?!_next/static|_next/image|images|favicon.ico).*)',
  ],
};