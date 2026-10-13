import type { Metadata } from 'next';

// The login route renders bare (no chrome, see app-shell.tsx). It had no
// metadata of its own; this gives it an explicit title while /login stays
// disallowed in robots.ts.
export const metadata: Metadata = {
  title: 'Log in',
  description:
    'Log in to AARVETHU with Google (students) or an emailed one-time code (guide and college partner accounts).',
  // /login stays disallowed in robots.ts and inherits the noindex X-Robots-Tag
  // set for /api in next.config.js; no staff portals are ever linked here.
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
