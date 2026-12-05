// app/search/page.tsx — thin orchestrator for the student search page.
// Role code lives in features/student/search.tsx (redesign §6.1f); this file
// only gates the route and provides the Suspense boundary around the
// useSearchParams consumer (exact dashboard §6.1e pattern). Renders inside the
// student RoleShell (no TopBar — see app-shell.tsx).
import { Suspense } from 'react';
import { RoleGate } from '@/components/need-login';
import { StudentSearch } from '@/features/student/search';

export default function SearchPage() {
  return (
    <RoleGate role="student">
      <Suspense fallback={null}>
        <StudentSearch />
      </Suspense>
    </RoleGate>
  );
}
