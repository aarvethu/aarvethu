// features/student/compare.tsx — student "Compare Colleges" page (redesign §6.1g).
// A DITTO of the reference compare image: a back link + title header with
// "Add another college" / "Download Report" actions, per-college header cards
// (campus photo + name + verified badge + pills + ✕ remove), a parameter column
// with muted icons, rich cells (amber rating star, AARVETHU Score progress bar,
// green NAAC / Hostel pills), per-column "View College Profile" + "Remove" CTAs,
// and a bottom "Get Recommendation" banner.
//
// Everything is REAL (AGENTS.md §3.4): colleges come from compare_list →
// GET /colleges/:id, the score bar color is a deterministic rule, and the
// verified badge is gated on partner_status='verified'. The single mutation
// path (§3.5) is preserved — removing a college goes through useToggleCompare.
//
// One deliberate deviation: the image drops *Startup support* and *Career
// support* from the screen, but the downloadable PDF report keeps them so no
// data is lost when a student exports the comparison.
'use client';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useQueries } from '@tanstack/react-query';
import { T, C } from '@/lib/tokens';
import { Btn, EmptyState } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useStudentProfile, useToggleCompare } from '@/features/student/hooks';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { useToast } from '@/lib/toast-context';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { downloadPDF } from '@/lib/pdf';
import { fmtMoney } from '@/lib/admissions-constants';
import { collegeImage } from '@/lib/campus-photo';
import { api } from '@/lib/api-client';

const NA = 'Information not available yet.';

// Score-bar color rule (documented, deterministic): ≥90 → growth green,
// else trust blue. Derived from the reference image (84→blue, 91→green).
function scoreColor(score: number): string {
  return score >= 90 ? T.growth : T.trust;
}

function feeText(c: CollegeDetail): string {
  const minTuition = c.min_tuition;
  if (minTuition != null && minTuition > 0) return fmtMoney(minTuition);
  const courseFees = c.courses.map((x) => x.fees.tuition).filter((f) => f > 0);
  if (courseFees.length) return fmtMoney(Math.min(...courseFees));
  return NA;
}

// One row definition drives BOTH the table and the PDF report.
type CompareRow = {
  label: string;
  icon: React.ReactNode;
  text: (c: CollegeDetail) => string;
  node?: (c: CollegeDetail) => React.ReactNode;
};

const ROW_ICONS: Record<string, React.ReactNode> = {
  'Institution type': <I.Landmark size={18} color={T.muted} />,
  Ownership: <I.Building size={18} color={T.muted} />,
  'Fees (per year)': <I.IndianRupee size={18} color={T.muted} />,
  Rating: <I.Star size={18} color={T.muted} />,
  'AARVETHU Score': <I.BarChart size={18} color={T.muted} />,
  Accreditation: <I.Award size={18} color={T.muted} />,
  'Placement rate': <I.TrendingUp size={18} color={T.muted} />,
  'Average package': <I.Briefcase size={18} color={T.muted} />,
  'Highest package': <I.Briefcase size={18} color={T.muted} />,
  Hostel: <I.Bed size={18} color={T.muted} />,
  Location: <I.MapPin size={18} color={T.muted} />,
  Established: <I.Calendar size={18} color={T.muted} />,
};

// Screen rows — image order. Startup/Career support are intentionally dropped
// from the screen (see file header) but kept in the PDF (PDF_ROWS below).
const DISPLAY_ROWS: CompareRow[] = [
  {
    label: 'Institution type',
    icon: ROW_ICONS['Institution type'],
    text: (c) => c.institution_type || NA,
  },
  {
    label: 'Ownership',
    icon: ROW_ICONS['Ownership'],
    text: (c) => c.ownership || NA,
  },
  {
    label: 'Fees (per year)',
    icon: ROW_ICONS['Fees (per year)'],
    text: feeText,
  },
  {
    label: 'Rating',
    icon: ROW_ICONS['Rating'],
    text: (c) => (c.rating ? `${c.rating} ★ (${c.reviews_count})` : NA),
    node: (c) =>
      c.rating ? (
        <span className="flex items-center gap-1 font-bold" style={{ color: T.ink }}>
          {c.rating}
          <I.Star size={14} fill="#F59E0B" color="#F59E0B" />
          <span className="font-normal" style={{ color: C.body }}>
            ({c.reviews_count} reviews)
          </span>
        </span>
      ) : (
        <span style={{ color: C.muted }}>{NA}</span>
      ),
  },
  {
    label: 'AARVETHU Score',
    icon: ROW_ICONS['AARVETHU Score'],
    text: (c) => `${c.score}/100`,
    node: (c) => (
      <div>
        <p className="font-bold text-sm" style={{ color: T.ink }}>
          {c.score} / 100
        </p>
        <div className="mt-1.5 h-1.5 w-24 rounded-full" style={{ background: C.bubble }}>
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(0, Math.min(100, c.score))}%`, background: scoreColor(c.score) }}
          />
        </div>
      </div>
    ),
  },
  {
    label: 'Accreditation',
    icon: ROW_ICONS['Accreditation'],
    text: (c) => c.legal?.naac || NA,
    node: (c) =>
      c.legal?.naac ? (
        <StudentBadge variant="success">{c.legal.naac}</StudentBadge>
      ) : (
        <span style={{ color: C.muted }}>{NA}</span>
      ),
  },
  {
    label: 'Placement rate',
    icon: ROW_ICONS['Placement rate'],
    text: (c) => (c.placement?.percentage ? `${c.placement.percentage}%` : NA),
    node: (c) =>
      c.placement?.percentage ? (
        <span className="font-bold" style={{ color: T.ink }}>{c.placement.percentage}%</span>
      ) : (
        <span style={{ color: C.muted }}>{NA}</span>
      ),
  },
  {
    label: 'Average package',
    icon: ROW_ICONS['Average package'],
    text: (c) => (c.placement?.avg_package ? fmtMoney(c.placement.avg_package) : NA),
    node: (c) =>
      c.placement?.avg_package ? (
        <span className="font-bold" style={{ color: T.ink }}>{fmtMoney(c.placement.avg_package)}</span>
      ) : (
        <span style={{ color: C.muted }}>{NA}</span>
      ),
  },
  {
    label: 'Highest package',
    icon: ROW_ICONS['Highest package'],
    text: (c) => (c.placement?.highest_package ? fmtMoney(c.placement.highest_package) : NA),
    node: (c) =>
      c.placement?.highest_package ? (
        <span className="font-bold" style={{ color: T.ink }}>{fmtMoney(c.placement.highest_package)}</span>
      ) : (
        <span style={{ color: C.muted }}>{NA}</span>
      ),
  },
  {
    label: 'Hostel',
    icon: ROW_ICONS['Hostel'],
    text: (c) => (c.infra?.hostel_boys || c.infra?.hostel_girls ? 'Available' : 'Not available'),
    node: (c) => {
      const avail = c.infra?.hostel_boys || c.infra?.hostel_girls;
      return avail ? (
        <span className="flex items-center gap-1.5 font-medium" style={{ color: T.growth }}>
          <I.CheckCircle size={14} color={T.growth} /> Available
        </span>
      ) : (
        <span className="flex items-center gap-1.5" style={{ color: C.muted }}>
          <I.X size={14} /> Not available
        </span>
      );
    },
  },
  {
    label: 'Location',
    icon: ROW_ICONS['Location'],
    text: (c) => `${c.city}, ${c.state}`,
    node: (c) => (
      <span className="flex items-center gap-1.5">
        <I.MapPin size={13} color={T.trust} />
        {c.city}, {c.state}
      </span>
    ),
  },
  {
    label: 'Established',
    icon: ROW_ICONS['Established'],
    text: (c) => (c.established_year ? String(c.established_year) : NA),
    node: (c) =>
      c.established_year ? (
        <span className="font-bold" style={{ color: T.ink }}>{c.established_year}</span>
      ) : (
        <span style={{ color: C.muted }}>{NA}</span>
      ),
  },
];

// PDF keeps the two extra data rows the image drops — no data is lost on export.
const PDF_ROWS: [string, (c: CollegeDetail) => string][] = [
  ...DISPLAY_ROWS.map((r) => [r.label, r.text] as [string, (c: CollegeDetail) => string]),
  [
    'Startup support',
    (c) => {
      const v = (c.startup_flags?.available as string) || '';
      if (v === 'available') return 'Available';
      if (v === 'not_available') return 'Not available';
      return NA;
    },
  ],
  [
    'Career support',
    (c) => (c.career_flags && Object.values(c.career_flags).some((v) => v) ? 'Available' : NA),
  ],
];

function CollegeHeaderCard({ c, onRemove }: { c: CollegeDetail; onRemove: () => void }) {
  return (
    <div className="relative rounded-xl border p-3" style={{ borderColor: C.border, background: T.surface }}>
      <button
        onClick={onRemove}
        aria-label={`Remove ${c.name} from comparison`}
        className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center hover:opacity-80"
        style={{ background: C.bubble, color: C.muted }}
      >
        <I.X size={14} />
      </button>
      <div className="flex gap-3">
        <div className="relative h-16 w-[88px] shrink-0 rounded-lg overflow-hidden">
          <Image
            src={collegeImage(c.id, c.image_url)}
            alt={c.name}
            fill
            sizes="88px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-sm leading-tight flex items-center gap-1">
            <span className="truncate">{c.name}</span>
            {c.partner_status === 'verified' && (
              <I.BadgeCheck size={15} color={T.trust} />
            )}
          </p>
          <p className="text-[11px] mt-0.5 truncate" style={{ color: C.body }}>
            {c.city}, {c.state}
          </p>
          <div className="flex flex-wrap gap-1 mt-1.5">
            {c.ownership && <StudentBadge variant="info">{c.ownership}</StudentBadge>}
            {c.legal?.naac && <StudentBadge variant="success">NAAC {c.legal.naac}</StudentBadge>}
          </div>
        </div>
      </div>
    </div>
  );
}

function CompareBody() {
  const router = useRouter();
  const { data: profileData, isLoading } = useStudentProfile();
  const toggleCompare = useToggleCompare();
  const { notify } = useToast();

  const compareList = profileData?.compare_list || [];

  const collegeQueries = useQueries({
    queries: compareList.map((id) => ({
      queryKey: ['college', id],
      queryFn: async () => {
        const res = await api<{ college: CollegeDetail }>(`/colleges/${encodeURIComponent(id)}`);
        return res.college;
      },
    })),
  });
  const colleges = collegeQueries
    .map((q) => q.data)
    .filter((c): c is CollegeDetail => !!c);
  const loadingColleges = collegeQueries.filter((q) => q.isLoading);

  function remove(id: string) {
    toggleCompare.mutate(id, { onSuccess: () => notify('Removed from comparison.') });
  }

  function downloadReport() {
    const lines = ['AARVETHU — College Comparison Report (Demo/Sandbox)', ''];
    colleges.forEach((c) => {
      lines.push(`${c.name} (${c.city}, ${c.state})`);
      PDF_ROWS.forEach(([label, fn]) => {
        lines.push(`  ${label}: ${fn(c)}`);
      });
      lines.push('');
    });
    downloadPDF('AARVETHU_Comparison_Report.pdf', 'AARVETHU — Comparison Report', lines);
  }

  if (isLoading) {
    return (
      <StudentPageShell>
        <StudentSkeleton className="h-5 w-40 mb-6" />
        <div className="flex items-end justify-between mb-5 flex-wrap gap-3">
          <div className="space-y-2">
            <StudentSkeleton className="h-9 w-64" />
            <StudentSkeleton className="h-4 w-72" />
          </div>
          <div className="flex gap-2">
            <StudentSkeleton className="h-11 w-44" />
            <StudentSkeleton className="h-11 w-36" />
          </div>
        </div>
        <StudentSkeleton className="h-72 w-full" />
      </StudentPageShell>
    );
  }

  if (compareList.length === 0) {
    return (
      <StudentPageShell>
        <EmptyState
          title="Nothing to compare yet"
          description="Add up to 5 colleges from search to compare them side by side."
          icon={<I.Columns size={28} />}
          action={
            <Btn tone="trust" onClick={() => router.push('/search')}>
              Add college
            </Btn>
          }
        />
      </StudentPageShell>
    );
  }

  return (
    <StudentPageShell className="space-y-6">
      {/* Back link */}
      <button
        onClick={() => router.push('/search')}
        className="flex items-center gap-1 text-xs font-medium"
        style={{ color: C.body }}
      >
        <I.ArrowL size={13} /> Back to search
      </button>

      {/* Header block */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-lumina-foreground sm:text-3xl">
            Compare Colleges
          </h1>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Side-by-side comparison to help you choose better.
          </p>
          <p className="text-xs mt-1" style={{ color: C.muted }}>
            {colleges.length} of 5 colleges
          </p>
        </div>
        <div className="aur-action-group md:flex-row flex-wrap">
          <Btn variant="outline" tone="trust" onClick={() => router.push('/search')}>
            <I.Plus size={14} className="inline mr-1" /> Add another college
          </Btn>
          <Btn tone="trust" onClick={downloadReport}>
            <I.Download size={14} className="inline mr-1" /> Download Report
          </Btn>
        </div>
      </div>

      {/* Mobile horizontal-scroll affordance (hidden on md+) */}
      <div className="md:hidden flex items-center gap-1.5 text-xs font-medium" style={{ color: C.muted }}>
        <I.Columns size={13} /> Swipe to compare all colleges →
      </div>

      {/* Comparison table — a deliberate bounded horizontal-scroll surface.
          Minimum width lives inside the scroller only, never on the page root,
          so the document never widens. A hint is shown on phones. */}
      <div className="overflow-x-auto aur-scroll-x aur-scroll-fade">
        <table className="w-full text-sm border-separate" style={{ borderSpacing: 0, minWidth: '720px' }}>
          <thead>
            <tr>
              <th
                className="text-left sticky left-0 z-20 min-w-[140px]"
                style={{ background: C.bubble, borderTopLeftRadius: 12, borderBottomLeftRadius: 12 }}
              >
                <div className="px-4 py-4 font-bold text-xs uppercase tracking-wide" style={{ color: C.body }}>
                  Parameter
                </div>
              </th>
              {colleges.map((c) => (
                <th key={c.id} className="p-2 align-top min-w-[300px]">
                  <CollegeHeaderCard c={c} onRemove={() => remove(c.id)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DISPLAY_ROWS.map((row) => (
              <tr key={row.label}>
                <td
                  className="sticky left-0 z-10 p-3 text-[13px] font-medium min-w-[140px]"
                  style={{ background: C.bubble, color: T.body, borderBottom: `1px solid ${C.border}` }}
                >
                  <span className="flex items-center gap-2">
                    {row.icon}
                    {row.label}
                  </span>
                </td>
                {colleges.map((c) => (
                  <td
                    key={c.id}
                    className="p-3"
                    style={{ borderBottom: `1px solid ${C.border}` }}
                  >
                    {row.node ? row.node(c) : row.text(c)}
                  </td>
                ))}
              </tr>
            ))}
            {/* Action row */}
            <tr>
              <td className="sticky left-0 z-10" style={{ background: C.bubble, borderBottomLeftRadius: 12 }} />
              {colleges.map((c) => (
                <td key={c.id} className="p-3 align-bottom">
                  <div className="flex flex-col gap-2">
                    <Btn tone="trust" full onClick={() => router.push(`/colleges/${c.id}`)}>
                      View College Profile →
                    </Btn>
                    <Btn
                      variant="outline"
                      tone="danger"
                      full
                      onClick={() => remove(c.id)}
                    >
                      <I.Trash2 size={14} className="inline mr-1" /> Remove from comparison
                    </Btn>
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        {loadingColleges.length > 0 && (
          <div className="mt-3">
            <StudentSkeleton className="h-10 w-full" />
          </div>
        )}
      </div>

      {/* Bottom recommendation banner */}
      <div
        className="rounded-2xl p-5 flex items-center justify-between gap-4 flex-wrap"
        style={{ background: 'rgba(0,82,204,0.06)', border: `1px solid ${T.trust}2e` }}
      >
        <div className="flex items-start gap-3">
          <span
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{ background: `${T.trust}14`, color: T.trust }}
          >
            <I.Lightbulb size={18} />
          </span>
          <div>
            <p className="font-bold" style={{ color: T.ink }}>Not sure which one to choose?</p>
            <p className="text-sm mt-0.5" style={{ color: C.body }}>
              See personalized recommendations based on your profile and preferences.
            </p>
          </div>
        </div>
        <div className="aur-action-group md:flex-row w-full md:w-auto">
          <Btn variant="outline" tone="trust" onClick={() => router.push('/dashboard')}>
            Get Recommendation →
          </Btn>
        </div>
      </div>
    </StudentPageShell>
  );
}

export function StudentCompare() {
  return <CompareBody />;
}
