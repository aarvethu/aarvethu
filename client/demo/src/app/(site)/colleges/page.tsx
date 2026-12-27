import { Suspense } from 'react';
import { StudentSearch } from '@/features/student/search';

export const metadata = {
  title: 'Colleges in India — compare fees, courses and placements',
  description:
    'Search verified colleges across India by state, course, fees and ownership. Compare fees, seats and placements on AARVETHU.',
  alternates: { canonical: '/colleges' },
};

export default function CollegesPage() {
  return (
    <Suspense fallback={null}>
      <StudentSearch />
    </Suspense>
  );
}
