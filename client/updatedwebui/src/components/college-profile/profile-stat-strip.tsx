import { I } from '@/components/ui/icons';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const money = (value?: number) => value ? `₹${Number(value).toLocaleString('en-IN')}` : '—';

export function ProfileStatStrip({ college, onTab }: { college: CollegeDetail; onTab: (tab: string) => void }) {
  const hostel = !!(
    college.hostel?.boys_available ||
    college.hostel?.girls_available ||
    college.infra?.hostel_boys ||
    college.infra?.hostel_girls
  );
  const stats = [
    { icon: <I.BookOpen size={17} />, label: 'Total Courses', value: college.courses.length || '—' },
    { icon: <I.IndianRupee size={17} />, label: 'Starting Tuition', value: money(college.min_tuition), suffix: college.min_tuition ? '/ yr' : undefined },
    { icon: <I.Briefcase size={17} />, label: 'Average Package', value: college.placement?.avg_package ? money(college.placement.avg_package) : 'See details', tab: 'placements' },
    { icon: <I.TrendingUp size={17} />, label: 'Placement Rate', value: college.placement?.percentage ? `${college.placement.percentage}%` : 'See details', tab: 'placements' },
    { icon: <I.Home size={17} />, label: 'Hostel Facility', value: hostel ? 'Available' : '—', tab: 'campus' },
    { icon: <I.Landmark size={17} />, label: 'Campus Size', value: college.infra?.campus_area || '—', tab: 'campus' },
  ];

  const separators = [
    '',
    'border-t sm:border-t-0 sm:border-l',
    'border-t lg:border-t-0 lg:border-l',
    'border-t xl:border-t-0 sm:border-l lg:border-l-0 xl:border-l',
    'border-t xl:border-t-0 sm:border-l',
    'border-t xl:border-t-0 sm:border-l',
  ];

  return (
    <div className="grid border-t border-lumina-border bg-lumina-info/5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {stats.map((stat, index) => {
        const content = (
          <>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lumina-info/10 text-lumina-info">
              {stat.icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-lumina-foreground">
                {stat.value}{stat.suffix && <span className="ml-1 text-xs font-semibold">{stat.suffix}</span>}
              </span>
              <span className="mt-0.5 block text-[11px] text-lumina-muted-foreground">{stat.label}</span>
            </span>
          </>
        );
        const classes = `flex min-h-16 items-center gap-3 px-4 py-3 text-left sm:min-h-20 ${separators[index]}`;
        return stat.tab ? (
          <button key={stat.label} type="button" className={`${classes} transition-colors hover:bg-lumina-info/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust`} onClick={() => onTab(stat.tab!)}>
            {content}
          </button>
        ) : <div key={stat.label} className={classes}>{content}</div>;
      })}
    </div>
  );
}
