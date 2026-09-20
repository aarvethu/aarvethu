import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const money = (value?: number) => value ? `₹${Number(value).toLocaleString('en-IN')}` : '—';

export function ProfileOverview({ college, onTab }: { college: CollegeDetail; onTab: (tab: string) => void }) {
  const approvals = [
    college.legal?.naac && { label: `NAAC ${college.legal.naac}`, variant: 'warning' as const },
    college.legal?.aicte && { label: 'AICTE Approved', variant: 'info' as const },
    college.legal?.affiliation_number && { label: 'Affiliated Institution', variant: 'info' as const },
    college.legal?.ugc && { label: 'UGC Recognised', variant: 'info' as const },
  ].filter(Boolean) as Array<{ label: string; variant: 'warning' | 'info' }>;
  const admissionOpen = college.courses.some((course) => course.admission_open);
  const checks = [
    { tab: 'courses', icon: <I.BookOpen size={17} />, label: 'Courses', value: `${college.courses.length} ${college.courses.length === 1 ? 'course' : 'courses'}`, action: 'View courses' },
    { tab: 'fees', icon: <I.IndianRupee size={17} />, label: 'Fees', value: college.min_tuition ? `${money(college.min_tuition)} / yr` : 'See fee details', action: 'View fee details' },
    { tab: 'placements', icon: <I.Briefcase size={17} />, label: 'Placements', value: college.placement?.percentage ? `${college.placement.percentage}% placement rate` : 'See placement data', action: 'View placements' },
    { tab: 'admissions', icon: <I.File size={17} />, label: 'Admission', value: admissionOpen ? 'Currently open' : 'Check admission status', action: 'Check process', positive: admissionOpen },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-semibold text-lumina-foreground">Overview</h2>
      <StudentCard className="p-5 sm:p-6">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_250px]">
          <div>
            <h3 className="text-xl font-semibold text-lumina-foreground">About the College</h3>
            <p className="mt-3 whitespace-pre-line text-sm leading-6 text-lumina-muted-foreground">
              {college.description || 'The college has not added a description yet.'}
            </p>
            {approvals.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {approvals.map((approval) => <StudentBadge key={approval.label} variant={approval.variant}>{approval.label}</StudentBadge>)}
                {college.ownership && <StudentBadge variant="info">{college.ownership} Institution</StudentBadge>}
              </div>
            )}
          </div>
          <div className="rounded-2xl bg-lumina-info/5 p-4">
            <dl className="space-y-3.5">
              {[
                [<I.Landmark key="type" size={17} />, 'Type', college.institution_type],
                [<I.Calendar key="year" size={17} />, 'Established', college.established_year],
                [<I.Building key="ownership" size={17} />, 'Ownership', college.ownership],
                [<I.MapPin key="location" size={17} />, 'Location', `${college.city}, ${college.state}`],
              ].map(([icon, label, value]) => (
                <div key={label as string} className="flex gap-3">
                  <span className="mt-0.5 text-aarvethu-trust">{icon}</span>
                  <div className="min-w-0"><dt className="text-sm font-semibold text-lumina-foreground">{value || '—'}</dt><dd className="text-[10px] text-lumina-muted-foreground">{label}</dd></div>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="mt-5 rounded-2xl bg-lumina-info/5 p-4">
          <p className="text-sm font-bold text-lumina-foreground">What students usually check</p>
          <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4">
            {checks.map((item, index) => (
              <button key={item.tab} type="button" onClick={() => onTab(item.tab)} className={`flex min-h-28 gap-3 px-3 py-2 text-left transition-colors hover:bg-lumina-card/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust ${index > 0 ? 'lg:border-l lg:border-lumina-border' : ''}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.positive ? 'bg-lumina-success/15 text-lumina-success' : 'bg-lumina-info/10 text-lumina-info'}`}>{item.icon}</span>
                <span>
                  <span className="block text-sm font-bold text-lumina-foreground">{item.label}</span>
                  <span className={`mt-1 block text-xs ${item.positive ? 'font-semibold text-lumina-success' : 'text-lumina-muted-foreground'}`}>{item.value}</span>
                  <span className="mt-2 block text-[11px] font-semibold text-aarvethu-trust">{item.action} →</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </StudentCard>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold text-lumina-foreground">Courses Offered</h2>
          <button type="button" onClick={() => onTab('courses')} className="text-xs font-bold text-aarvethu-trust">View all courses ({college.courses.length}) →</button>
        </div>
        {college.courses.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {college.courses.slice(0, 2).map((course, index) => (
              <StudentCard key={course.id} className="p-5">
                <div className="flex items-start justify-between gap-3 border-b border-lumina-border pb-3">
                  <h3 className="text-sm font-bold leading-5 text-lumina-foreground">{course.name}</h3>
                  {index === 0 && <StudentBadge variant="warning">Popular</StudentBadge>}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
                  {[
                    ['Duration', course.duration],
                    ['Entrance Exam', course.exam || '—'],
                    ['Seats', course.seats_total || 'See details'],
                    ['Eligibility', course.eligibility || '—'],
                    ['Tuition Fee', money(course.fees?.tuition)],
                  ].map(([label, value]) => <div key={label as string} className="flex justify-between gap-2"><dt className="text-lumina-muted-foreground">{label}</dt><dd className="text-right font-semibold text-lumina-foreground">{value}</dd></div>)}
                </dl>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <StudentBadge variant={course.admission_open ? 'success' : 'info'}>{course.admission_open ? 'Admission open' : 'Closed'}</StudentBadge>
                  <button type="button" onClick={() => onTab('courses')} className="text-xs font-bold text-aarvethu-trust">View course details →</button>
                </div>
              </StudentCard>
            ))}
          </div>
        ) : <StudentCard className="p-6 text-sm text-lumina-muted-foreground">No courses listed yet.</StudentCard>}
      </section>
    </div>
  );
}
