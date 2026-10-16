import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Student Guidelines | College Applications | AARVETHU' },
  description: 'Read AARVETHU student guidelines for college discovery, applications, payments and responsible use of the admissions platform.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/guidelines' },
  openGraph: {
    type: 'website',
    title: 'Student Guidelines | College Applications | AARVETHU',
    description: 'Read AARVETHU student guidelines for college discovery, applications, payments and responsible use of the admissions platform.',
    url: '/guidelines',
  },
  twitter: { card: 'summary_large_image' },
};

export default function GuidelinesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
