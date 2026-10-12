// middleware.ts — root middleware (user-directed, 2026-10-12).
//
// Clerk owns the Student login surface, so the Clerk middleware must run to
// expose `auth()` to the `POST /api/auth/clerk/mint` route handler and to read
// the Clerk session cookie. It is strictly OPTIONAL: when the Clerk keys are
// absent (local dev, preview without the Clerk app) the middleware is a plain
// pass-through, so the rest of the platform is completely unaffected.
//
// Clerk middleware does not protect any route by itself — it only attaches the
// auth object. Every AARVETHU authorization decision stays in the Go API (JWT)
// or the route handler (`auth()`), never here. The isolated staff portals
// (/superadmin, /supportadmin) are ignored so their cookie world stays separate.
//
// Traceability: docs/client-web-architecture.md §6.1, docs/server-architecture.md §5.24.

import { NextResponse } from 'next/server';
import { clerkMiddleware } from '@clerk/nextjs/server';

const clerkEnabled = Boolean(
  process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);

function passthrough() {
  return NextResponse.next();
}

export default clerkEnabled ? clerkMiddleware() : passthrough;

export const config = {
  // Run on everything except Next internals, static assets and files with an
  // extension. API routes (including /api/auth/clerk/mint) are included so
  // `auth()` works in the route handler.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|mjs|map|woff|woff2|ttf|otf|txt|xml|json)$).*)',
  ],
};