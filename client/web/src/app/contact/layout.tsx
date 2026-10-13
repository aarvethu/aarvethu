import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact & Grievances',
  description:
    'Reach AARVETHU support, the Grievance Officer, the registered office and the statutory bodies you can escalate to.',
  alternates: { canonical: '/contact' },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}