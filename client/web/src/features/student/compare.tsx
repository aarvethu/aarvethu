// features/student/compare.tsx — student comparison builder (§6.1s).
// A DITTO of the reference compare image: a back link + title header with
// "Add another college" / "Download Report" actions, per-college header cards
// (campus photo + name + verified badge + pills + ✕ remove), a parameter column
// with muted icons, rich cells (amber rating star, AARVETHU Score progress bar,
// green NAAC / Hostel pills), per-column "View College Profile" + "Remove" CTAs,
// inside a continuous picker → selection → comparison workflow.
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
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useQueries } from '@tanstack/react-query';
import { T, C } from '@/lib/tokens';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
} from '@/components/ui/student-feedback';
import {
  useStudentProfile,
  useToggleCompare,
  type ProfileResponse,
} from '@/features/student/hooks';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { useToast } from '@/lib/toast-context';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { CompareCollegePicker } from '@/features/student/compare-picker';
import {
  CompareBottomBar,
  CompareSelectionTray,
} from '@/features/student/compare-tray';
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

function CompareBuilder({ profileData }: { profileData: ProfileResponse }) {
  const router = useRouter();
  const toggleCompare = useToggleCompare();
  const { notify } = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);
  // The "Choose colleges" picker is the initial default UI at every selection
  // count (user-directed 2026-10-08): the old load-collapsed-for-2+ state made
  // the page open short and then expand vertically on the first "+", which read
  // as inconsistent. It stays expanded; the compact collapsed branch is no
  // longer reachable from this page.
  const [pickerExpanded, setPickerExpanded] = useState(true);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const compareList = profileData.compare_list;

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
  const firstSelected = colleges.find((college) => college.id === compareList[0]);
  const pendingId = toggleCompare.isPending ? toggleCompare.variables : null;

  function mutationMessage(error: unknown): string {
    return error instanceof Error
      ? error.message
      : 'Could not update your comparison. Please try again.';
  }

  function addOrRemove(id: string) {
    const removing = compareList.includes(id);
    setMutationError(null);
    toggleCompare.mutate(id, {
      onSuccess: (result) => {
        if ('full' in result && result.full) {
          notify('Up to 5 colleges can be compared.');
        } else if (removing) {
          // Undo re-adds through the same single mutation path.
          notify('Removed from comparison.', 'info', {
            actionLabel: 'Undo',
            onAction: () =>
              toggleCompare.mutate(id, {
                onSuccess: () => notify('Restored to comparison.', 'success'),
                onError: () => notify('Could not restore the college.'),
              }),
          });
        } else {
          notify('Added to comparison.');
        }
      },
      onError: (error) => {
        setMutationError(mutationMessage(error));
        notify('Could not update your comparison.');
      },
    });
  }

  function remove(id: string) {
    if (compareList.length <= 2) setPickerExpanded(true);
    addOrRemove(id);
  }

  function expandPicker() {
    setPickerExpanded(true);
    window.requestAnimationFrame(() => {
      searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      searchInputRef.current?.focus({ preventScroll: true });
    });
  }

  function scrollToComparison() {
    document.getElementById('compare-table')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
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

      {/* Header block — always visible, including the zero-selection state. */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-lumina-foreground sm:text-3xl">
            Compare colleges
          </h1>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Choose 2 colleges to start. You can add up to 5.
          </p>
          <p className="mt-1 text-xs text-lumina-muted-foreground">
            {compareList.length} of 5 colleges
          </p>
        </div>
        <div className="aur-action-group md:flex-row flex-wrap">
          {compareList.length >= 2 ? (
            <Btn
              variant="outline"
              tone="trust"
              className="hidden md:inline-flex"
              onClick={expandPicker}
            >
              <I.Plus size={14} className="inline mr-1" /> Add another college
            </Btn>
          ) : null}
          {colleges.length >= 2 ? (
            <Btn tone="trust" onClick={downloadReport}>
              <I.Download size={14} className="inline mr-1" /> Download Report
            </Btn>
          ) : null}
        </div>
      </div>

      <div className="lg:hidden">
        <CompareSelectionTray
          compact
          selectedIds={compareList}
          colleges={colleges}
          onRemove={remove}
          onChoose={expandPicker}
          onCompare={scrollToComparison}
        />
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        <CompareCollegePicker
          ref={searchInputRef}
          selected={compareList}
          firstSelected={firstSelected}
          addDisabled={compareList.length >= 5}
          onAdd={addOrRemove}
          mutationError={mutationError}
          pendingId={pendingId}
          expanded={pickerExpanded}
          onExpand={expandPicker}
        />
        <aside className="sticky top-4 hidden lg:block">
          <CompareSelectionTray
            selectedIds={compareList}
            colleges={colleges}
            onRemove={remove}
            onChoose={expandPicker}
            onCompare={scrollToComparison}
          />
        </aside>
      </div>

      {compareList.length >= 2 ? (
        <section id="compare-table" className="scroll-mt-24 space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-lumina-foreground">
                Side-by-side comparison
              </h2>
              <p className="mt-1 text-sm text-lumina-muted-foreground">
                {compareList.length} colleges selected
              </p>
            </div>
            <div className="hidden items-center gap-1.5 text-xs font-medium text-lumina-muted-foreground md:flex">
              <I.Columns size={13} /> Scroll to compare all colleges →
            </div>
          </div>

          {/* Comparison table — the §6.1g DITTO region is unchanged. */}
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
            {loadingColleges.length > 0 ? (
              <div className="mt-3">
                <StudentSkeleton className="h-10 w-full" />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <CompareBottomBar count={compareList.length} onCompare={scrollToComparison} />
    </StudentPageShell>
  );
}

function CompareBody() {
  const { data: profileData, isLoading, isError, refetch } = useStudentProfile();

  if (isError) {
    return (
      <StudentPageShell>
        <StudentInlineError>
          <div className="flex items-center justify-between gap-3">
            <span>Couldn&apos;t load your comparison.</span>
            <button type="button" onClick={() => void refetch()} className="min-h-[32px] font-semibold underline">
              Retry
            </button>
          </div>
        </StudentInlineError>
      </StudentPageShell>
    );
  }

  if (isLoading || !profileData) {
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
        <StudentSkeleton className="h-72 w-full rounded-[32px]" />
      </StudentPageShell>
    );
  }

  return <CompareBuilder profileData={profileData} />;
}

export function StudentCompare() {
  return <CompareBody />;
}
