import type { Metadata } from 'next';
import { LearningPortal } from '@/features/learning/learning-portal';

export const metadata: Metadata = {
  title: 'Learning Partner Portal | AARVETHU',
  robots: { index: false, follow: false },
};

export default function PartnerLearningPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-4 lg:px-5">
      <h1 className="mb-1 text-2xl font-semibold text-[#0F1B3D]">Learning Partner Portal</h1>
      <p className="mb-4 text-sm text-[#475569]">
        Submit verification, courses, offers and manage student enrolments.
      </p>
      <LearningPortal />
    </div>
  );
}
