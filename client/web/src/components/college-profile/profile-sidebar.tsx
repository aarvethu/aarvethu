import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const money = (value?: number) => value ? `₹${Number(value).toLocaleString('en-IN')}` : '—';

export function ProfileSidebar({ college, onApply, onCompare, onSave, onSupport }: { college: CollegeDetail; onApply: () => void; onCompare: () => void; onSave: () => void; onSupport: () => void }) {
  const hostel = !!(college.hostel?.boys_available || college.hostel?.girls_available || college.infra?.hostel_boys || college.infra?.hostel_girls);
  const open = college.courses.some((course) => course.admission_open);
  return <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
    <StudentCard className="p-5"><h2 className="text-2xl font-semibold">Your decision snapshot</h2><div className="mt-4 rounded-2xl bg-lumina-primary p-4 text-white"><div className="flex items-end justify-between gap-3"><p className="text-3xl font-bold">{college.score}<span className="text-base font-semibold">/100</span></p><I.Info size={17} /></div><p className="mt-2 text-xs text-white/85">A trusted, transparent score based on verified college information.</p></div><dl className="mt-4 divide-y divide-lumina-border">{[['Tuition', college.min_tuition ? `${money(college.min_tuition)}/yr` : '—'], ['Placement rate', college.placement?.percentage ? `${college.placement.percentage}%` : '—'], ['Hostel facility', hostel ? 'Available' : '—'], ['Admission status', open ? 'Open' : 'Check college'], ['Location', `${college.city}, ${college.state}`]].map(([label, value]) => <div key={label} className="flex items-center justify-between gap-3 py-3 text-sm"><dt className="text-lumina-muted-foreground">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}</dl><Btn tone="action" full className="mt-4" onClick={onApply}>Apply Now →</Btn><div className="mt-2 grid grid-cols-2 gap-2"><Btn variant="outline" tone="growth" onClick={onCompare}>Compare</Btn><Btn variant="outline" tone="trust" onClick={onSave}>Save</Btn></div></StudentCard>
    <StudentCard className="bg-lumina-success/10 p-5"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lumina-card/70 text-lumina-success"><I.Columns size={19} /></div><h3 className="mt-3 font-semibold">Shortlist and compare</h3><p className="mt-1 text-xs leading-5 text-lumina-muted-foreground">Compare fees, courses and placement outcomes side by side.</p><button type="button" onClick={onCompare} className="mt-3 text-xs font-bold text-lumina-success">Compare Colleges →</button></StudentCard>
    <StudentCard className="p-5"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lumina-muted text-lumina-primary"><I.Headphones size={19} /></div><h3 className="mt-3 font-semibold">Need help deciding?</h3><p className="mt-1 text-xs leading-5 text-lumina-muted-foreground">Talk to our support team for help with your shortlist.</p><button type="button" onClick={onSupport} className="mt-3 text-xs font-bold text-lumina-primary">Talk to an Expert →</button></StudentCard>
  </aside>;
}
