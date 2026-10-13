import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Notice',
  description:
    'What personal data AARVETHU collects, why, who we share it with, how long we keep it, and your rights under the Digital Personal Data Protection Act, 2023.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return children;
}