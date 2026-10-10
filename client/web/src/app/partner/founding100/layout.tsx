import type { Metadata } from 'next';

// /partner/founding100 previously inherited its parent layout's metadata, so it
// shipped the /partner canonical + title (live SEO bug, §6.1ar). Give the
// campaign route its own title, description and canonical.
export const metadata: Metadata = {
  title: 'Founding 100+ Partners',
  description:
    'Join AARVETHU as a Founding 100+ college partner and establish your verified profile on the platform from day one.',
  alternates: { canonical: '/partner/founding100' },
};

export default function Founding100Layout({ children }: { children: React.ReactNode }) {
  return children;
}
