// Route-level Lumina loading state for protected consoles (§6.1w). App Router
// loading.tsx boundaries reuse this shape so navigation paints immediately.
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

export function ConsoleRouteLoading({ list = false }: { list?: boolean }) {
  return (
    <LuminaPageShell className="space-y-5">
      <div className="space-y-2">
        <StudentSkeleton className="h-7 w-56" />
        <StudentSkeleton className="h-4 w-full max-w-md" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <StudentSkeleton key={item} className="h-28 rounded-2xl" />)}
      </div>
      {list ? (
        <div className="space-y-3">{[0, 1, 2].map((item) => <StudentSkeleton key={item} className="h-40 rounded-[32px]" />)}</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <StudentSkeleton className="h-[420px] rounded-[32px]" />
          <StudentSkeleton className="h-[360px] rounded-[32px]" />
        </div>
      )}
    </LuminaPageShell>
  );
}
