import type { ReactNode } from 'react';

type LuminaPageShellProps = {
  className?: string;
  dock?: boolean;
  maxWidth?: 'shell' | 'page';
  children: ReactNode;
};

/** One content painter for public pages and all role consoles (§6.1r). */
export function LuminaPageShell({
  className = '',
  dock = true,
  maxWidth = 'shell',
  children,
}: LuminaPageShellProps) {
  const widthClass = maxWidth === 'page' ? 'max-w-[1536px]' : 'max-w-[1760px]';
  const dockClass = dock ? 'lumina-page-shell--dock' : '';
  return (
    <div className="student-page-canvas lumina-page-canvas min-h-full px-3 py-3 sm:px-4 sm:py-4 md:px-5 md:py-6 lg:px-6 2xl:px-10 2xl:py-8">
      <div
        className={`student-page-shell lumina-page-shell mx-auto w-full ${widthClass} rounded-xl p-3 pb-8 sm:p-4 md:p-6 md:pb-10 ${dockClass} ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

/** Student compatibility alias: console width with bottom-dock clearance. */
export function StudentPageShell(props: Omit<LuminaPageShellProps, 'dock' | 'maxWidth'>) {
  return <LuminaPageShell {...props} dock maxWidth="shell" />;
}
