import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Fee & Charges Schedule | AARVETHU' },
  description: 'What you pay on AARVETHU and who you pay it to: college fee vs platform fee, when AARVETHU Credits apply, and the refund window for each fee.',
  alternates: { canonical: '/fees' },
  openGraph: {
    type: 'website',
    title: 'Fee & Charges Schedule | AARVETHU',
    description: 'What you pay on AARVETHU and who you pay it to: college fee vs platform fee, when AARVETHU Credits apply, and the refund window for each fee.',
    url: '/fees',
  },
  twitter: { card: 'summary_large_image' },
};

export default function FeesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
