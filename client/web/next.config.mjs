/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ["*.vercel.run"],
  output: "standalone",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "http", hostname: "localhost", port: "9000" },
      { protocol: "https", hostname: "**.r2.cloudflarestorage.com" },
      { protocol: "https", hostname: "**.r2.dev" },
    ],
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api"}/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      { source: "/guide-register", destination: "/partner?type=guide", permanent: false },
      { source: "/guide-register/:path*", destination: "/partner?type=guide", permanent: false },
      { source: "/search", destination: "/colleges", permanent: false },
      { source: "/dashboard", destination: "/student/home", permanent: false },
      { source: "/applications", destination: "/student/applications", permanent: false },
      { source: "/profile", destination: "/student/profile", permanent: false },
      { source: "/saved-colleges", destination: "/student/saved-colleges", permanent: false },
      { source: "/passport", destination: "/student/passport", permanent: false },
      { source: "/student-id", destination: "/student/student-id", permanent: false },
      { source: "/membership", destination: "/student/membership", permanent: false },
      { source: "/learning", destination: "/student/learning", permanent: false },
      { source: "/apply", destination: "/student/applications", permanent: false },
      { source: "/guide/dashboard", destination: "/guide/home", permanent: false },
      { source: "/support/dashboard", destination: "/support/inbox", permanent: false },
      { source: "/supportadmin", destination: "/support/inbox", permanent: false },
      { source: "/superadmin", destination: "/admin/overview", permanent: false },
      { source: "/admin/dashboard", destination: "/admin/overview", permanent: false },
      { source: "/college/dashboard", destination: "/college", permanent: false },
      { source: "/college/onboarding", destination: "/college", permanent: false },
    ];
  },
  async headers() {
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }];
    return [
      { source: "/api/:path*", headers: noIndex },
      { source: "/admin/:path*", headers: noIndex },
      { source: "/college/:path*", headers: noIndex },
      { source: "/support/:path*", headers: noIndex },
      { source: "/dashboard", headers: noIndex },
      { source: "/applications", headers: noIndex },
      { source: "/apply", headers: noIndex },
      { source: "/compare", headers: noIndex },
      { source: "/cutoff-predictor", headers: noIndex },
      { source: "/guidelines", headers: noIndex },
      { source: "/login", headers: noIndex },
      { source: "/passport", headers: noIndex },
      { source: "/profile", headers: noIndex },
      { source: "/saved-colleges", headers: noIndex },
      { source: "/search", headers: noIndex },
    ];
  },
};

export default nextConfig;
