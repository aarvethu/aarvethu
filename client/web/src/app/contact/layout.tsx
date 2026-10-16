import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Contact & Grievances | AARVETHU' },
  description: 'Reach AARVETHU support, the Grievance Officer and the registered office.',
  alternates: { canonical: '/contact' },
  openGraph: {
    type: 'website',
    title: 'Contact & Grievances | AARVETHU',
    description: 'Reach AARVETHU support, the Grievance Officer and the registered office.',
    url: '/contact',
  },
  twitter: { card: 'summary_large_image' },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
