import { EmptyState } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const money = (value?: number) => value ? `₹${Number(value).toLocaleString('en-IN')}` : '—';
const Empty = ({ title }: { title: string }) => <StudentCard className="p-6"><EmptyState title={title} description="The college has not published this information yet." icon={<I.Info size={26} />} /></StudentCard>;

export function CoursesTab({ college }: { college: CollegeDetail }) {
  if (!college.courses.length) return <Empty title="No courses listed" />;
  return <div className="space-y-4">{college.courses.map((course) => <StudentCard key={course.id} className="p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-2xl font-semibold">{course.name}</h2><p className="mt-1 text-sm text-lumina-muted-foreground">{course.degree} · {course.study_mode || 'Study mode not listed'}</p></div><StudentBadge variant={course.admission_open ? 'success' : 'info'}>{course.admission_open ? 'Admission open' : 'Closed'}</StudentBadge></div><div className="mt-5 grid grid-cols-2 gap-4 text-sm md:grid-cols-5">{[['Duration', course.duration], ['Seats', course.seats_total || '—'], ['Entrance exam', course.exam || '—'], ['Eligibility', course.eligibility || '—'], ['Tuition / yr', money(course.fees?.tuition)]].map(([label, value]) => <div key={label as string}><p className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div></StudentCard>)}</div>;
}

export function AdmissionsTab({ college }: { college: CollegeDetail }) {
  const admission = college.admission;
  if (!admission) return <Empty title="Admission details unavailable" />;
  const rows = [['Eligibility', admission.eligibility], ['Entrance exam', admission.entrance_exam], ['Merit criteria', admission.merit_criteria], ['Selection process', admission.selection_process], ['Counselling', admission.counselling], ['Deadline', admission.deadline], ['Required documents', admission.required_documents], ['Application fee', money(admission.application_fee)], ['Admission fee', money(admission.admission_fee)]];
  return <StudentCard className="p-6"><h2 className="text-2xl font-semibold">Admissions</h2><dl className="mt-5 grid gap-5 sm:grid-cols-2">{rows.filter(([, value]) => value && value !== '—').map(([label, value]) => <div key={label}><dt className="text-[11px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{label}</dt><dd className="mt-1 text-sm leading-6">{value}</dd></div>)}</dl></StudentCard>;
}

export function FeesTab({ college }: { college: CollegeDetail }) {
  if (!college.courses.length) return <Empty title="Fee details unavailable" />;
  return <div className="space-y-4">{college.courses.map((course) => <StudentCard key={course.id} className="p-6"><h2 className="text-xl font-semibold">{course.name}</h2><div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">{[['Tuition', course.fees?.tuition], ['Admission', course.fees?.admission], ['Examination', course.fees?.exam], ['Total', course.fees?.total]].map(([label, value]) => <div key={label as string} className="rounded-2xl bg-lumina-muted p-4"><p className="text-[10px] font-bold uppercase text-lumina-muted-foreground">{label}</p><p className="mt-1 text-lg font-bold">{money(value as number)}</p></div>)}</div></StudentCard>)}</div>;
}

export function PlacementsTab({ college }: { college: CollegeDetail }) {
  const placement = college.placement;
  if (!placement) return <Empty title="Placement details unavailable" />;
  return <div className="space-y-4"><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Placement rate', placement.percentage ? `${placement.percentage}%` : '—'], ['Average package', money(placement.avg_package)], ['Median package', money(placement.median_package)], ['Highest package', money(placement.highest_package)]].map(([label, value], index) => <div key={label} className="rounded-2xl bg-lumina-card p-5 shadow-sm"><span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-lumina-info/10 text-lumina-info">{index === 0 ? <I.TrendingUp size={17} /> : <I.Briefcase size={17} />}</span><p className="text-2xl font-bold text-lumina-foreground">{value}</p><p className="mt-1 text-xs text-lumina-muted-foreground">{label}</p></div>)}</div><StudentCard className="p-6"><h2 className="text-2xl font-semibold">Recruiters</h2><p className="mt-4 text-sm leading-7 text-lumina-muted-foreground">{placement.recruiters?.join(', ') || 'No recruiters listed yet.'}</p></StudentCard></div>;
}

export function CampusTab({ college }: { college: CollegeDetail }) {
  const infra = college.infra;
  if (!infra) return <Empty title="Campus details unavailable" />;
  const facilities = [['Library', infra.library], ['Cafeteria', infra.cafeteria], ['Sports', infra.sports], ['Gym', infra.gym], ['Auditorium', infra.auditorium], ['Medical', infra.medical], ['Transport', infra.transport], ['Wi-Fi', infra.wifi], ['Accessibility', infra.accessibility], ['Parking', infra.parking]] as const;
  return <StudentCard className="p-6"><h2 className="text-2xl font-semibold">Campus & Facilities</h2>{infra.campus_area && <p className="mt-2 text-sm text-lumina-muted-foreground">Campus area: <span className="font-semibold text-lumina-foreground">{infra.campus_area}</span></p>}<div className="mt-5 flex flex-wrap gap-2">{facilities.map(([label, available]) => <StudentBadge key={label} variant={available ? 'success' : 'info'}>{label}: {available ? 'Available' : 'Not listed'}</StudentBadge>)}</div></StudentCard>;
}

export function ReviewsTab({ college }: { college: CollegeDetail }) {
  if (!college.reviews.length) return <Empty title="No reviews yet" />;
  return <div className="space-y-4">{college.reviews.map((review) => <StudentCard key={review.id} className="p-6"><div className="flex items-center gap-2 font-semibold"><span className="text-aarvethu-action"><I.Star size={14} fill="currentColor" /></span> {review.rating_academics || review.rating_value || '—'}/5</div><p className="mt-3 text-sm leading-7 text-lumina-muted-foreground">{review.text}</p>{review.college_response && <div className="mt-4 rounded-2xl bg-lumina-info/5 p-4 text-sm"><span className="font-semibold">College response:</span> {review.college_response}</div>}</StudentCard>)}</div>;
}

export function ScholarshipsTab({ college }: { college: CollegeDetail }) {
  return college.scholarships ? <StudentCard className="p-6"><h2 className="text-2xl font-semibold">Scholarships</h2><p className="mt-4 whitespace-pre-line text-sm leading-7 text-lumina-muted-foreground">{college.scholarships}</p></StudentCard> : <Empty title="Scholarship details unavailable" />;
}
