import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from '@/lib/env';

/**
 * Next 16 proxy (formerly `middleware`).
 *
 * Two jobs:
 *  1. Refresh the Supabase session cookie so a long-lived PWA tab does not
 *     wake up with an expired token.
 *  2. Gate the studio routes. The client re-checks too (the proxy does not run
 *     in static-export builds), so this is defence in depth rather than the
 *     only guard.
 */

const PROTECTED = ['/dashboard', '/task', '/review-room', '/portfolio', '/settings'];
const AUTH_ROUTES = ['/login', '/signup'];

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  let response = NextResponse.next({ request });

  if (!isSupabaseConfigured) {
    // Demo mode: no session to refresh and nothing to protect.
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Touching getUser() is what triggers the refresh-and-Set-Cookie cycle.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isAuthRoute = AUTH_ROUTES.some((p) => pathname.startsWith(p));

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  /*
   * Skip static assets, the service worker and the manifest. The SW especially
   * must never be redirected — a 30x on /sw.js silently kills offline mode.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|offline|icons/|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|woff2|mp4|vtt)$).*)',
  ],
};
