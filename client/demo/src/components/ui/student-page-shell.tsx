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
  const widthClass = maxWidth === 'page' ? 'max-w-[1536px]' : 'max-w-[1440px]';
  const dockClass = dock ? 'lumina-page-shell--dock' : '';
  return (
    <div className="student-page-canvas lumina-page-canvas min-h-full p-0">
      <div
        className={`student-page-shell lumina-page-shell mx-auto w-full ${widthClass} rounded-none px-3 py-3 pb-20 sm:rounded-xl sm:px-4 sm:py-4 sm:pb-8 lg:px-5 lg:py-5 xl:px-6 xl:py-6 ${dockClass} ${className}`}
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
