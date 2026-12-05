import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { scoreZoneFromScore, scoreZoneLabel } from '@/components/ui/score-gauge';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const money = (value?: number) => value ? `₹${Number(value).toLocaleString('en-IN')}` : '—';

export function ProfileSidebar({ college, onApply, onCompare, onSave, onSupport }: {
  college: CollegeDetail;
  onApply: () => void;
  onCompare: () => void;
  onSave: () => void;
  onSupport: () => void;
}) {
  const hostel = !!(
    college.hostel?.boys_available ||
    college.hostel?.girls_available ||
    college.infra?.hostel_boys ||
    college.infra?.hostel_girls
  );
  const open = college.courses.some((course) => course.admission_open);
  const rows = [
    { icon: <I.IndianRupee size={15} />, label: 'Tuition (starting)', value: college.min_tuition ? `${money(college.min_tuition)} / yr` : '—' },
    { icon: <I.TrendingUp size={15} />, label: 'Placement rate', value: college.placement?.percentage ? `${college.placement.percentage}%` : 'See details' },
    { icon: <I.Home size={15} />, label: 'Hostel facility', value: hostel ? 'Available' : '—' },
    { icon: <I.CheckCircle size={15} />, label: 'Admission status', value: open ? 'Open now' : 'Check college', positive: open },
    { icon: <I.MapPin size={15} />, label: 'Location', value: `${college.city}, ${college.state}` },
  ];

  return (
    <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
      <StudentCard className="p-4 sm:p-5">
        <h2 className="text-2xl font-semibold text-lumina-foreground">Your decision snapshot</h2>
        <p className="mt-1 text-xs text-lumina-muted-foreground">Key information at a glance</p>

        <div className="mt-4 grid overflow-hidden rounded-2xl bg-lumina-info/10 sm:grid-cols-[1.05fr_0.95fr] lg:grid-cols-1 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="bg-aarvethu-trust p-4 text-white">
            <p className="flex items-center gap-1.5 text-xs font-medium"><I.Award size={14} /> AARVETHU Score</p>
            <p className="mt-1 flex items-center gap-1.5">
              <I.Shield size={24} color="#FFFFFF" />
              <span className="text-3xl font-bold leading-none">{college.score}<span className="text-lg">/100</span></span>
              <I.Info size={14} className="inline" />
            </p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-white/80">
              {scoreZoneLabel(scoreZoneFromScore(college.score))}
            </p>
          </div>
          <p className="p-4 text-[11px] leading-4 text-lumina-muted-foreground">A trusted, transparent score to help you compare. Not a paid ranking.</p>
        </div>

        <dl className="mt-2 divide-y divide-lumina-border">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2 py-2.5 text-xs">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lumina-info/10 text-lumina-info">{row.icon}</span>
              <dt className="text-lumina-muted-foreground">{row.label}</dt>
              <dd className={`max-w-36 text-right font-bold ${row.positive ? 'text-lumina-success' : 'text-lumina-foreground'}`}>{row.value}</dd>
            </div>
          ))}
        </dl>

        <Btn tone="action" full className="mt-3" onClick={college.listing_type === 'information_listing' ? onSupport : onApply}>
          {college.listing_type === 'information_listing' ? 'Get Free Guidance' : 'Apply Now'}
          <span className="ml-2" aria-hidden>→</span>
        </Btn>
        {college.listing_type === 'information_listing' && (
          <p className="mt-2 text-center text-[11px] leading-snug text-lumina-muted-foreground">
            Direct online admission unavailable
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Btn variant="outline" tone="trust" onClick={onCompare}><I.Columns size={14} className="mr-2 inline" />Compare</Btn>
          <Btn variant="outline" tone="trust" onClick={onSave}><I.Bookmark size={14} className="mr-2 inline" />Save</Btn>
        </div>
      </StudentCard>

      <StudentCard className="bg-lumina-success/10 p-4">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lumina-success text-white"><I.Award size={17} /></span>
          <div>
            <h3 className="text-sm font-bold text-lumina-foreground">Shortlist and compare to find your best fit</h3>
            <p className="mt-1 text-xs leading-5 text-lumina-muted-foreground">Compare this college with others to make a confident decision.</p>
            <button type="button" onClick={onCompare} className="mt-2 min-h-9 rounded-xl border border-aarvethu-trust px-3 text-xs font-bold text-aarvethu-trust">Compare Colleges →</button>
          </div>
        </div>
      </StudentCard>

      <StudentCard className="bg-lumina-info/5 p-4">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lumina-success text-white"><I.Chat size={17} /></span>
          <div>
            <h3 className="text-sm font-bold text-lumina-foreground">Need help deciding?</h3>
            <p className="mt-1 text-xs leading-5 text-lumina-muted-foreground">Get guidance on admissions, eligibility, colleges and more.</p>
            <button type="button" onClick={onSupport} className="mt-2 min-h-9 rounded-xl border border-aarvethu-trust px-3 text-xs font-bold text-aarvethu-trust">Talk to an Expert →</button>
          </div>
        </div>
      </StudentCard>
    </aside>
  );
}
