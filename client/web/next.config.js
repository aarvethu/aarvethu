/** @type {import('next').NextConfig} */
const nextConfig = {
  // Remote image sources for next/image:
  //  • images.unsplash.com — representative stock campus photos (§6.1c), used
  //    as the fallback when a college has no uploaded building image.
  //  • localhost:9000 — local dev MinIO (R2_ENDPOINT in server/.env) serving
  //    presigned building images uploaded via the college Media panel (§6.1k).
  //  • **.r2.cloudflarestorage.com — production Cloudflare R2 presigned URLs
  //    for the same uploaded building images. (Real R2 presigned GET URLs
  //    resolve to *.r2.cloudflarestorage.com, NOT *.r2.cloudflaredomain.com.)
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'http', hostname: 'localhost', port: '9000' },
      { protocol: 'https', hostname: '**.r2.cloudflarestorage.com' },
    ],
  },
  // API proxy for development — avoids CORS issues during local dev.
  // In production, the client talks to the server directly via NEXT_PUBLIC_API_URL.
  //
  // Realtime: the WebSocket endpoint GET /api/ws rides this same /api/:path*
  // rewrite (Next.js proxies WS upgrades through rewrites). If a proxy refuses
  // the upgrade, point NEXT_PUBLIC_WS_URL directly at the Render origin
  // (server-architecture §5.6a, docs/DEPLOYMENT.md §6) — ticket auth makes that
  // work without SameSite changes.
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api'}/:path*`,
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
      { source: '/profile', headers: noIndex },
      { source: '/saved-colleges', headers: noIndex },
      { source: '/search', headers: noIndex },
    ];
  },
};

module.exports = nextConfig;
