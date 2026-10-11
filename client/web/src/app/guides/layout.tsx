import type { Metadata } from 'next';

// Metadata for /guides (the page itself is a client component, so metadata
// lives on the layout — same pattern as app/about/layout.tsx).
export const metadata: Metadata = {
  title: 'Talk to a Guide',
  description:
    'Talk to a verified admissions consultant — free, private, and at your pace. Ask your real question and get a straight answer about colleges, cutoffs and options.',
  alternates: { canonical: '/guides' },
};

export default function GuidesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
