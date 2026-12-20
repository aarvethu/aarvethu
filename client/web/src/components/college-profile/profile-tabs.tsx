'use client';
// profile-tabs.tsx — public college-profile section tabs (user-directed
// 2026-12-14). The underline is one shared `layoutId` pill that glides between
// sections on a spring; reduced motion snaps it.
import { motion, useReducedMotion } from 'framer-motion';

export const PROFILE_TABS = ['overview', 'courses', 'admissions', 'fees', 'placements', 'campus', 'tour', 'reviews', 'scholarships', 'gallery', 'guides'] as const;
const labels: Record<(typeof PROFILE_TABS)[number], string> = { overview: 'Overview', courses: 'Courses', admissions: 'Admissions', fees: 'Fees', placements: 'Placements', campus: 'Campus & Facilities', tour: '360° View', reviews: 'Reviews', scholarships: 'Scholarships', gallery: 'Gallery', guides: 'Student Guides' };

export function ProfileTabs({
  active,
  onChange,
  tabs = PROFILE_TABS,
}: {
  active: string;
  onChange: (tab: string) => void;
  /** Tab order to render; callers drop "tour" when the college has no 360° source. */
  tabs?: readonly string[];
}) {
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 460, damping: 38 };
  return (
    <div className="aur-tab-strip mb-5 flex gap-1 overflow-x-auto border-b border-lumina-border" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={active === tab}
          onClick={() => onChange(tab)}
          className={`aur-interactive relative min-h-11 whitespace-nowrap px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust ${active === tab ? 'text-aarvethu-trust' : 'text-lumina-muted-foreground hover:text-lumina-foreground'}`}
        >
          {labels[tab as (typeof PROFILE_TABS)[number]] ?? tab}
          {active === tab && (
            <motion.span
              layoutId="college-profile-tab-underline"
              className="pointer-events-none absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-aarvethu-trust"
              transition={transition}
            />
          )}
        </button>
      ))}
    </div>
  );
}
