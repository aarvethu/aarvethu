import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Founding 100+ Partners | AARVETHU' },
  description: 'Explore AARVETHU’s Founding 100+ campaign. Register a college-partner account, prepare your profile and understand how founding placement is confirmed.',
  alternates: { canonical: '/partner/founding100' },
  openGraph: {
    type: 'website',
    title: 'Founding 100+ Partners | AARVETHU',
    description: 'Explore AARVETHU’s Founding 100+ campaign. Register a college-partner account, prepare your profile and understand how founding placement is confirmed.',
    url: '/partner/founding100',
  },
  twitter: { card: 'summary_large_image' },
};

export default function Founding100Layout({ children }: { children: React.ReactNode }) {
  return children;
}
