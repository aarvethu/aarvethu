import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'College Admission Guidance | Talk to a Guide | AARVETHU' },
  description: 'Discuss college choices, scores, budgets and admissions with an AARVETHU Guide. Review the public enquiry process, contact privacy and signed-in guidance credits.',
  alternates: { canonical: '/guides' },
  openGraph: {
    type: 'website',
    title: 'College Admission Guidance | Talk to a Guide | AARVETHU',
    description: 'Discuss college choices, scores, budgets and admissions with an AARVETHU Guide. Review the public enquiry process, contact privacy and signed-in guidance credits.',
    url: '/guides',
  },
  twitter: { card: 'summary_large_image' },
};

export default function GuidesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
