import type { ReactNode } from 'react';

/**
 * Student content frame from the Lumina Learning port (§6.1q).
 * RoleShell continues to own navigation and scrolling; this component owns
 * only the right-side canvas, responsive gutters, max width and dock clearance.
 */
export function StudentPageShell({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="student-page-canvas min-h-full px-2.5 py-3 sm:px-3.5 sm:py-4 md:px-5 md:py-6 lg:px-6">
      <div
        className={`student-page-shell mx-auto w-full max-w-[1600px] rounded-xl p-3 pb-28 sm:p-4 sm:pb-32 md:p-6 md:pb-36 ${className}`}
      >
        {children}
      </div>
    </div>
  );
}
