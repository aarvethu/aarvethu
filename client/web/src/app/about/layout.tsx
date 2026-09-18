import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'About AARVETHU',
  description: 'Learn how AARVETHU helps students discover, compare, verify and apply to colleges across India.',
  alternates: { canonical: '/about' },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
