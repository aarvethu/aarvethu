/** @type {import('next').NextConfig} */
const nextConfig = {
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
