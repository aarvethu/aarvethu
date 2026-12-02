/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ["*.vercel.run"],
  // Remote image sources for next/image:
  //  • images.unsplash.com — representative stock campus photos (§6.1c), used
  //    as the fallback when a college has no uploaded building image.
  //  • localhost:9000 — local dev MinIO (R2_ENDPOINT in server/.env) serving
  //    presigned building images uploaded via the college Media panel (§6.1k).
  //  • **.r2.cloudflarestorage.com — production Cloudflare R2 presigned URLs
  //    for the same uploaded building images. (Real R2 presigned GET URLs
  //    resolve to *.r2.cloudflarestorage.com, NOT *.r2.cloudflaredomain.com.)
  //  • **.r2.dev — R2 public-bucket dev domains, and any account-scoped
  //    endpoint a deployment may be pointed at via R2_ENDPOINT. next/image
  //    400s an unlisted host, which silently blanks a landing tile while the
  //    admin console (which renders unoptimized) still shows the logo; §6.1y.
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'http', hostname: 'localhost', port: '9000' },
      { protocol: 'https', hostname: '**.r2.cloudflarestorage.com' },
      { protocol: 'https', hostname: '**.r2.dev' },
    ],
  },
  // API proxy for development — avoids CORS issues during local dev.
  // In production, the client talks to the server directly via NEXT_PUBLIC_API_URL.
  //
  // REST stays same-origin through this rewrite so SameSite=Lax auth cookies
  // work. Production realtime uses NEXT_PUBLIC_WS_URL directly at Render;
  // the one-time ticket keeps that cross-origin WebSocket authenticated.
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api'}/:path*`,
      },
    ];
  },
// NOTE: App Router route handlers under src/app/api/** (e.g.
  // /api/auth/email/otp/*, /api/auth/email/verify/*, /api/auth/google/mint)
  // take precedence over the /api/:path* rewrite above, so those Vercel-owned
  // handlers are NOT proxied to the Go API. Do not add a rewrite that would
  // capture them.
  // The standalone guide onboarding page was consolidated into the /partner
  // hub's guide tab (2026-10-18). Redirects (not just an in-app link) so
  // bookmarks, the login "not registered" CTA, external links and non-JS
  // clients all land on the live form. Temporary (307) so a bad cache can never
  // pin users to the old URL during rollout; `:path*` preserves ?loginEmail=.
  async redirects() {
    return [
      {
        source: '/guide-register',
        destination: '/partner?type=guide',
        permanent: false,
      },
      {
        source: '/guide-register/:path*',
        destination: '/partner?type=guide',
        permanent: false,
      },
    ];
  },
  async headers() {
    const noIndex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }];
    return [
      { source: '/api/:path*', headers: noIndex },
      { source: '/admin/:path*', headers: noIndex },
      { source: '/college/:path*', headers: noIndex },
      { source: '/support/:path*', headers: noIndex },
      { source: '/dashboard', headers: noIndex },
      { source: '/applications', headers: noIndex },
      { source: '/apply', headers: noIndex },
      { source: '/compare', headers: noIndex },
      { source: '/cutoff-predictor', headers: noIndex },
      { source: '/guidelines', headers: noIndex },
      { source: '/login', headers: noIndex },
      { source: '/passport', headers: noIndex },
      { source: '/profile', headers: noIndex },
      { source: '/saved-colleges', headers: noIndex },
      { source: '/search', headers: noIndex },
    ];
  },
};

module.exports = nextConfig;
