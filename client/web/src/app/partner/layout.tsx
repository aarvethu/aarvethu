import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'College Partnerships',
  description: 'Partner with AARVETHU to build a verified college profile and support transparent admissions discovery in India.',
  alternates: { canonical: '/partner' },
};

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
