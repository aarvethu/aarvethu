import type { Metadata } from 'next';

// The login route renders bare (no chrome, see app-shell.tsx). It had no
// metadata of its own; this gives it an explicit title while /login stays
// disallowed in robots.ts.
export const metadata: Metadata = {
  title: 'Log in',
  description: 'Log in to AARVETHU with your mobile (students) or college partner account.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
