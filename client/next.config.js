/** @type {import('next').NextConfig} */
const nextConfig = {
  // Remote image sources for next/image. Only Unsplash is allowed; the Popular
  // Colleges card photo slot uses representative stock campus photos (see
  // doc/client-architecture.md §6.1c) until a real image_url column lands.
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }],
  },
  // API proxy for development — avoids CORS issues during local dev.
  // In production, the client talks to the server directly via NEXT_PUBLIC_API_URL.
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api'}/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
