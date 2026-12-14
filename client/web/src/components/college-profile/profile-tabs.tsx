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
  return (
    <div className="aur-tab-strip mb-5 flex gap-1 overflow-x-auto border-b border-lumina-border" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={active === tab}
          onClick={() => onChange(tab)}
          className={`min-h-11 whitespace-nowrap border-b-[3px] px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust ${active === tab ? 'border-aarvethu-trust text-aarvethu-trust' : 'border-transparent text-lumina-muted-foreground hover:text-lumina-foreground'}`}
        >
          {labels[tab as (typeof PROFILE_TABS)[number]] ?? tab}
        </button>
      ))}
    </div>
  );
}
