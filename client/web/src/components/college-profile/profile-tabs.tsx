export const PROFILE_TABS = ['overview', 'courses', 'admissions', 'fees', 'placements', 'campus', 'reviews', 'scholarships', 'gallery', 'guides'] as const;
const labels: Record<(typeof PROFILE_TABS)[number], string> = { overview: 'Overview', courses: 'Courses', admissions: 'Admissions', fees: 'Fees', placements: 'Placements', campus: 'Campus & Facilities', reviews: 'Reviews', scholarships: 'Scholarships', gallery: 'Gallery', guides: 'Student Guides' };

export function ProfileTabs({ active, onChange }: { active: string; onChange: (tab: string) => void }) {
  return (
    <div className="aur-tab-strip mb-5 flex gap-1 overflow-x-auto border-b border-lumina-border" role="tablist">
      {PROFILE_TABS.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={active === tab}
          onClick={() => onChange(tab)}
          className={`min-h-11 whitespace-nowrap border-b-[3px] px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust ${active === tab ? 'border-aarvethu-trust text-aarvethu-trust' : 'border-transparent text-lumina-muted-foreground hover:text-lumina-foreground'}`}
        >
          {labels[tab]}
        </button>
      ))}
    </div>
  );
}
