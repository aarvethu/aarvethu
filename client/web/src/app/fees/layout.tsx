import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Fee & Charges Schedule',
  description:
    'What you pay on AARVETHU and who you pay it to: college fee vs platform fee, when AARVETHU Credits apply, and the refund window for each fee.',
  alternates: { canonical: '/fees' },
};

export default function FeesLayout({ children }: { children: React.ReactNode }) {
  return children;
}