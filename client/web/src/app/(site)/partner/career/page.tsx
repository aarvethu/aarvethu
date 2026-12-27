import type { Metadata } from 'next';
import { CareerPortal } from '@/features/career/career-portal';

export const metadata: Metadata = {
  title: 'Career Partner Portal | AARVETHU',
  robots: { index: false, follow: false },
};

export default function CareerPartnerPage() {
  return (
    <main className="min-h-screen bg-[#FBF8F1] px-3 py-6 sm:px-5 lg:px-6">
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold text-[#0F1B3D] sm:text-3xl">Career partner portal</h1>
        <CareerPortal />
      </div>
    </main>
  );
}
