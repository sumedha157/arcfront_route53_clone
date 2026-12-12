import { NextResponse, type NextRequest } from 'next/server';

// Cheap gate: no session cookie means straight to sign-in. The API still validates the
// cookie on every call and the client redirects on 401, so a stale cookie is handled too.
export function proxy(request: NextRequest) {
  if (!request.cookies.has('session')) {
    const url = new URL('/login', request.url);
    url.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
}

export const config = { matcher: ['/route53/:path*'] };
