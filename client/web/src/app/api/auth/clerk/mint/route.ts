// POST /api/auth/clerk/mint
//
// Student Clerk login bridge (user-directed, 2026-10-12). Clerk owns the
// student credential (email + Clerk's OTP/OAuth); this route proves the Clerk
// session with `auth()`, then asks the Go API to mint the AARVETHU session via
// the same HMAC-SHA256 body-signed bridge the email-OTP verify handler uses.
// Go remains the single session authority (cookies/JWT/session row/audit).
//
// The route takes precedence over the next.config.js /api/:path* rewrite to the
// Go API because a local file exists here.
//
// Traceability: docs/server-architecture.md §5.24, docs/client-web-architecture.md §6.1.

import { NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { mintClerkSession } from '@/lib/otp/bridge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Clerk is optional at build/runtime: without keys the student tab renders a
// configuration notice and this route fails closed with 503.
function clerkConfigured(): boolean {
  return Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!clerkConfigured()) {
    return NextResponse.json({ error: 'Student sign-in is not configured yet.' }, { status: 503 });
  }

  let rememberMe = false;
  try {
    const body = (await request.json()) as { rememberMe?: unknown };
    rememberMe = body.rememberMe === true;
  } catch {
    // An empty body is valid — rememberMe defaults to false.
  }

  let userId: string | null = null;
  try {
    ({ userId } = await auth());
  } catch {
    return NextResponse.json({ error: 'Student sign-in is not available.' }, { status: 503 });
  }
  if (!userId) {
    return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  }

  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ||
    user?.emailAddresses?.[0]?.emailAddress ||
    '';
  if (!email) {
    return NextResponse.json(
      { error: 'Your sign-in account has no verified email.' },
      { status: 400 },
    );
  }

  const minted = await mintClerkSession(userId, email, rememberMe);
  if (!minted.ok) {
    return NextResponse.json({ error: minted.error }, { status: minted.status });
  }

  const response = NextResponse.json({
    user: minted.user,
    access_token: minted.accessToken,
    refresh_token: minted.refreshToken,
  });
  for (const cookie of minted.setCookies) response.headers.append('set-cookie', cookie);
  return response;
}