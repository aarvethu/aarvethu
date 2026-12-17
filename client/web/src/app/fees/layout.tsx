import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Fee & Charges Schedule | AARVETHU' },
  description: 'What you pay on AARVETHU: the college fee, the AARVETHU charge deducted from it (₹250 application / ₹750 admission), when AARVETHU Credits apply, and the refund window for each fee.',
  alternates: { canonical: '/fees' },
  openGraph: {
    type: 'website',
    title: 'Fee & Charges Schedule | AARVETHU',
    description: 'What you pay on AARVETHU: the college fee, the AARVETHU charge deducted from it (₹250 application / ₹750 admission), when AARVETHU Credits apply, and the refund window for each fee.',
    url: '/fees',
  },
  twitter: { card: 'summary_large_image' },
};

export default function FeesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
