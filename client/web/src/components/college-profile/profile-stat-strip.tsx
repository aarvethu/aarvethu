import { I } from '@/components/ui/icons';
import { PastelStatTile } from '@/components/ui/student-stats';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const money = (value?: number) => value ? `₹${Number(value).toLocaleString('en-IN')}` : '—';

export function ProfileStatStrip({ college, onTab }: { college: CollegeDetail; onTab: (tab: string) => void }) {
  const hostel = !!(college.hostel?.boys_available || college.hostel?.girls_available || college.infra?.hostel_boys || college.infra?.hostel_girls);
  const items = [
    { tone: 'indigo' as const, icon: <I.BookOpen size={18} />, label: 'Total Courses', value: college.courses.length || '—' },
    { tone: 'violet' as const, icon: <I.IndianRupee size={18} />, label: 'Starting Tuition / yr', value: money(college.min_tuition) },
    { tone: 'sky' as const, icon: <I.Briefcase size={18} />, label: 'Average Package', value: money(college.placement?.avg_package), action: college.placement?.avg_package ? 'See details' : undefined, tab: 'placements' },
    { tone: 'teal' as const, icon: <I.TrendingUp size={18} />, label: 'Placement Rate', value: college.placement?.percentage ? `${college.placement.percentage}%` : '—', action: college.placement?.percentage ? 'See details' : undefined, tab: 'placements' },
    { tone: 'orange' as const, icon: <I.Home size={18} />, label: 'Hostel Facility', value: hostel ? 'Available' : '—', tab: 'campus' },
    { tone: 'indigo' as const, icon: <I.MapPin size={18} />, label: 'Campus Size', value: college.infra?.campus_area || '—', tab: 'campus' },
  ];
  return <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{items.map((item) => <PastelStatTile key={item.label} tone={item.tone} icon={item.icon} label={item.label} value={item.value} action={item.action} onClick={item.tab ? () => onTab(item.tab!) : undefined} />)}</div>;
}
