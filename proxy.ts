import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, createSessionToken, readSessionToken, sessionCookieOptions, sessionNeedsRefresh } from '@/lib/auth';

const PUBLIC_PAGES = ['/login'];
const PUBLIC_APIS = ['/api/auth/login'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  let res: NextResponse;
  if (pathname.startsWith('/api/')) {
    if (!session && !PUBLIC_APIS.some((p) => pathname.startsWith(p))) {
      return NextResponse.json({ success: false, message: 'Not authenticated.' }, { status: 401 });
    }
    res = NextResponse.next();
  } else {
    const isPublicPage = PUBLIC_PAGES.includes(pathname);
    if (!session && !isPublicPage) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.search = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      return NextResponse.redirect(url);
    }
    if (session && (isPublicPage || pathname === '/')) {
      const url = req.nextUrl.clone();
      url.pathname = '/dashboard';
      url.search = '';
      res = NextResponse.redirect(url);
    } else {
      res = NextResponse.next();
    }
  }

  // Sliding expiry: renew the 7-day session while the user is active (logout/login set their own cookie).
  if (session && sessionNeedsRefresh(session.exp) && !pathname.startsWith('/api/auth/')) {
    res.cookies.set(SESSION_COOKIE, await createSessionToken(session.user), sessionCookieOptions);
  }
  return res;
}

export const config = {
  // Skip Next internals and static files served from /public
  matcher: ['/((?!_next/|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico|pdf|ttf|woff2?|js|css|wasm|mjs)$).*)'],
};
