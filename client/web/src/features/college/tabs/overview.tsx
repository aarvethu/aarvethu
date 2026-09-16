// features/college/tabs/overview.tsx — the college portal Overview tab
// (image-ditto rebuild, §6.1l).
//
// Read-only landing view of the portal. Every number is derived from real
// college data (§3.4): feature chips are EARNED from flags, ROI is COMPUTED
// (avg_package / course total), recent-update rows are DERIVED from
// admission_open / has_open_drive / approved reviews — nothing is fabricated.
// Deep links ride the ?tab= param (§3.7), so rows/buttons push to their tab
// with scroll:false.
'use client';
import { useRouter } from 'next/navigation';
import { Card, Pill, Unavailable } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { T, C } from '@/lib/tokens';
import {
  COLLEGE_STATUS_COLOR,
  COLLEGE_STATUS_LABEL,
  fmtMoney,
  fmtDateShort,
} from '@/lib/admissions-constants';
import { downloadPDF } from '@/lib/pdf';
import { useToast } from '@/lib/toast-context';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const VIOLET = '#7C3AED';
const NAVY = '#1E3A8A';

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: T.ink }}>
      <span className="text-[15px]" style={{ color: T.trust }}>{icon}</span>
      {children}
    </h3>
  );
}

// OverviewHero — the white identity card (D12). No bg photo, no tagline quote
// (column dropped in migration 032 — never fabricated). The eyebrow + navy name
// + MapPin/ID line + data-driven pills + the real partner-status badge.
function OverviewHero({ c }: { c: CollegeDetail }) {
  const pills: { text: string; color: string; icon: keyof typeof I }[] = [];
  if (c.institution_type) pills.push({ text: c.institution_type, color: T.trust, icon: 'GraduationCap' });
  if (c.ownership) pills.push({ text: c.ownership, color: T.trust, icon: 'Building' });
  if (c.legal?.aicte) pills.push({ text: `AICTE ${c.legal.aicte}`, color: T.growth, icon: 'ShieldCheck' });
  if (c.legal?.naac) pills.push({ text: `NAAC ${c.legal.naac}`, color: T.growth, icon: 'CheckCircle' });

  const status = c.partner_status || 'draft';
  const statusColor = COLLEGE_STATUS_COLOR[status] || C.muted;
  const statusLabel = COLLEGE_STATUS_LABEL[status] || status;
  const verified = status === 'verified';

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <p className="text-[11px] font-bold tracking-wide uppercase" style={{ color: T.trust }}>
          Welcome to your college portal
        </p>
        {verified ? (
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full"
            style={{ background: `${T.growth}1f`, color: T.growth }}
          >
            <I.ShieldCheck size={13} />
            Verified College
          </span>
        ) : (
          <Pill color={statusColor}>{statusLabel}</Pill>
        )}
      </div>

      <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight mt-2" style={{ color: NAVY }}>
        {c.name}
      </h2>

      <div className="flex items-center gap-2 mt-1.5 text-xs flex-wrap" style={{ color: C.body }}>
        <I.MapPin size={13} style={{ color: T.trust }} />
        <span className="min-w-0">{[c.city, c.state].filter(Boolean).join(', ') || '—'}</span>
        <span style={{ color: C.muted }}>·</span>
        <span className="font-mono min-w-0">{c.college_code}</span>
      </div>

      <div className="flex flex-wrap gap-2 mt-3">
        {pills.map((p) => {
          const IconComp = I[p.icon];
          return (
            <span
              key={p.text}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
              style={{ background: `${p.color}14`, color: p.color }}
            >
              <IconComp size={13} />
              {p.text}
            </span>
          );
        })}
      </div>
    </Card>
  );
}

// FactTile — pastel tile with white icon square (the 4-fact row).
function FactTile({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  accent: string;
}) {
  return (
    <Card className="p-4" style={{ background: `${accent}0f`, borderColor: `${accent}26` }}>
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: accent, color: '#fff' }}>
          {icon}
        </div>
        <p className="text-[11px] font-medium" style={{ color: C.body }}>{label}</p>
      </div>
      <p className="text-lg font-extrabold" style={{ color: T.ink }}>{value}</p>
    </Card>
  );
}

// Earned feature chips (D15) — each maps to real data; an empty college shows none.
function AboutCollege({ c }: { c: CollegeDetail }) {
  const chips: { label: string; icon: keyof typeof I }[] = [];
  if (c.legal?.naac || c.legal?.nba) chips.push({ label: 'Quality Education', icon: 'BadgeCheck' });
  const career = c.career_flags || {};
  const industry = c.industry_flags || {};
  if (career.internshipAssistance || career.industryProjects || industry.corporateVisits || industry.guestLectures) {
    chips.push({ label: 'Industry Exposure', icon: 'Briefcase' });
  }
  const infra = c.infra;
  if (infra && (infra.library || infra.labs || infra.wifi || infra.auditorium)) {
    chips.push({ label: 'Modern Infrastructure', icon: 'Landmark' });
  }
  if (c.placement && c.placement.percentage != null && c.placement.percentage >= 75) {
    chips.push({ label: 'Strong Placements', icon: 'Rocket' });
  }

  return (
    <Card className="p-5">
      <SectionTitle icon={<I.Building size={16} />}>About this college</SectionTitle>
      {c.description ? (
        <p className="text-xs leading-relaxed mt-3" style={{ color: C.body }}>{c.description}</p>
      ) : (
        <div className="mt-3">
          <Unavailable label="A description isn't available yet. Add one under Profile → Basic Information." />
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {chips.map((chip) => {
            const IconComp = I[chip.icon];
            return (
              <span
                key={chip.label}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full"
                style={{ background: `${T.growth}14`, color: T.growth }}
              >
                <IconComp size={12} />
                {chip.label}
              </span>
            );
          })}
        </div>
      )}
    </Card>
  );
}

// QuickActions (D14) — every row is real. Web/photo/address only render when
// the backing data exists; otherwise they surface an honest toast.
function QuickActions({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const hasPhotos = !!(c.image_url && c.image_url.trim()) || (c.panorama_scenes || []).length > 0;
  const address = [c.address, c.city, c.state].filter(Boolean).join(', ');

  function downloadProspectus() {
    downloadPDF(
      `${c.name.replace(/\s+/g, '_')}_Prospectus.pdf`,
      `${c.name} — Prospectus (Demo/Sandbox)`,
      [
        `Institution type: ${c.institution_type || '—'}`,
        `Ownership: ${c.ownership || '—'}`,
        `Established: ${c.established_year ?? '—'}`,
        `Location: ${[c.city, c.state].filter(Boolean).join(', ') || '—'}`,
        '',
        'Courses:',
        ...(c.courses || []).map((co) => `  • ${co.name} — ${fmtMoney(co.fees.tuition)}/yr`),
        '',
        'This prospectus is generated from AARVETHU sandbox data for demonstration purposes.',
      ],
    );
  }

  const rows: { icon: keyof typeof I; label: string; hint: string; onClick?: () => void; href?: string }[] = [
    {
      icon: 'File',
      label: 'Download Prospectus',
      hint: 'Demo/sandbox summary compiled from listed college data.',
      onClick: downloadProspectus,
    },
    c.website
      ? {
          icon: 'Globe',
          label: 'Visit College Website',
          hint: c.website,
          href: `https://${c.website}`,
        }
      : {
          icon: 'Globe',
          label: 'Visit College Website',
          hint: 'Website not provided yet.',
          onClick: () => notify('Add your website under Profile → Basic Information.'),
        },
    hasPhotos
      ? {
          icon: 'Camera',
          label: 'View Photo Gallery',
          hint: `${(c.panorama_scenes || []).length || 1} photo${(c.panorama_scenes || []).length === 1 ? '' : 's'}`,
          onClick: () => notify('Photo gallery is shown on your public profile.'),
        }
      : {
          icon: 'Camera',
          label: 'View Photo Gallery',
          hint: 'No photos uploaded yet.',
          onClick: () => notify('Upload a building photo under Profile → Documents & Media.'),
        },
    address
      ? {
          icon: 'MapPin',
          label: 'Get Directions',
          hint: 'Open in Google Maps',
          href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
        }
      : {
          icon: 'MapPin',
          label: 'Get Directions',
          hint: 'Address not provided yet.',
          onClick: () => notify('Add your address under Profile → Contact & Location.'),
        },
  ];

  return (
    <Card className="p-5">
      <SectionTitle icon={<I.Zap size={16} />}>Quick actions</SectionTitle>
      <div className="mt-3 divide-y" style={{ borderColor: C.border }}>
        {rows.map((r) => {
          const IconComp = I[r.icon];
          const content = (
            <>
              <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${T.trust}14`, color: T.trust }}>
                <IconComp size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold" style={{ color: T.ink }}>{r.label}</span>
                <span className="block text-[11px] mt-0.5 truncate" style={{ color: C.muted }}>{r.hint}</span>
              </span>
              <I.ChevronRight size={16} className="shrink-0" style={{ color: C.muted }} />
            </>
          );
          const cls = "w-full flex items-center gap-3 py-3 text-left transition-opacity hover:opacity-75";
          return r.href ? (
            <a key={r.label} href={r.href} target="_blank" rel="noreferrer" className={cls}>
              {content}
            </a>
          ) : (
            <button key={r.label} onClick={r.onClick} className={cls}>
              {content}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

// KeyInfo — 2-col, 10 hairline rows of real facts.
function KeyInfo({ c }: { c: CollegeDetail }) {
  const rows: [string, string][] = [
    ['Established', c.established_year ? String(c.established_year) : '—'],
    ['Location', [c.city, c.state].filter(Boolean).join(', ') || '—'],
    ['Ownership', c.ownership || '—'],
    ['Affiliation', c.legal?.affiliation_number || '—'],
    ['Approved by', c.legal?.aicte || '—'],
  ];
  const totalCourses = (c.courses || []).length;
  rows.push(['Total courses', totalCourses ? String(totalCourses) : '—']);
  rows.push(['Average package', fmtMoney(c.placement?.avg_package)]);
  rows.push(['Highest package', fmtMoney(c.placement?.highest_package)]);
  rows.push(['Placement rate', c.placement?.percentage != null ? `${Math.round(c.placement.percentage)}%` : '—']);
  rows.push(['Campus size', c.infra?.campus_area || '—']);

  return (
    <Card className="p-5">
      <SectionTitle icon={<I.Clipboard size={16} />}>Key information</SectionTitle>
      <div className="mt-3 grid sm:grid-cols-2 gap-x-8 gap-y-0">
        {rows.map(([k, v]) => (
          <div
            key={k}
            className="flex items-baseline justify-between gap-3 py-2.5"
            style={{ borderBottom: `1px solid ${C.border}` }}
          >
            <span className="text-xs" style={{ color: C.muted }}>{k}</span>
            <span className="text-xs font-semibold text-right" style={{ color: T.ink }}>{v}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ValueInsight — honest cost-vs-outcome sentence + computed ROI tile. ROI is
// avg_package / first course total, shown to 1 decimal, only when both exist.
function ValueInsight({ c }: { c: CollegeDetail }) {
  const avg = c.placement?.avg_package;
  const courseTotal = c.courses?.[0]?.fees?.total;
  const roi = avg && courseTotal && courseTotal > 0 ? avg / courseTotal : null;

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 flex-wrap">
        <SectionTitle icon={<I.BarChart size={16} />}>AARVETHU Value Insight</SectionTitle>
        <Pill color={T.action}>Not a ranking</Pill>
      </div>
      {avg ? (
        <>
          <p className="text-xs leading-relaxed mt-3" style={{ color: C.body }}>
            Estimated total course cost of {fmtMoney(courseTotal)}, against a verified average
            placement package of {fmtMoney(avg)}. This does not guarantee employment or return on
            investment.
          </p>
          {roi ? (
            <div className="mt-4 inline-flex items-center gap-3 rounded-xl px-4 py-3"
              style={{ background: `${T.growth}0f`, border: `1px solid ${T.growth}26` }}>
              <div>
                <p className="text-[11px] font-medium" style={{ color: C.body }}>Estimated return on investment</p>
                <p className="text-2xl font-extrabold" style={{ color: T.growth }}>
                  {roi.toFixed(1)}x
                  <span className="text-xs font-medium ml-1.5" style={{ color: C.muted }}>avg package vs 1-yr course cost</span>
                </p>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-3">
          <Unavailable label="Not enough verified cost and outcome data yet to compute a Value Insight." />
        </div>
      )}
    </Card>
  );
}

// RecentUpdates (D13) — derived rows only, never fabricated. Each deep-links to
// its owning tab. Honest EmptyState when nothing is available.
function RecentUpdates({ c }: { c: CollegeDetail }) {
  const router = useRouter();
  type Row = { label: string; hint: string; dot: string; to: string };
  const rows: Row[] = [];

  const openCourses = (c.courses || []).filter((co) => co.admission_open);
  const openWithDeadline = openCourses
    .map((co) => ({ co, deadline: co.app_deadline }))
    .filter((x) => x.deadline)
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
  if (openCourses.length > 0) {
    const earliest = openWithDeadline[0]?.deadline;
    rows.push({
      label: `Admissions ${(earliest ? new Date(earliest) : new Date()).getFullYear()} Open`,
      hint: earliest
        ? `Apply by ${fmtDateShort(earliest)}`
        : `${openCourses.length} course${openCourses.length === 1 ? '' : 's'} accepting applications`,
      dot: T.growth,
      to: 'courses',
    });
  }

  if (c.has_open_drive) {
    const topRecruiter = c.placement?.recruiters?.[0];
    rows.push({
      label: topRecruiter ? `Placement drive by ${topRecruiter}` : 'Placement drive open',
      hint: 'Campus recruitment drive active',
      dot: T.trust,
      to: 'placement',
    });
  }

  const latestReview = (c.reviews || []).filter((r) => r.status === 'approved').slice(-1)[0];
  if (latestReview) {
    rows.push({
      label: 'New student review',
      hint: latestReview.date ? fmtDateShort(latestReview.date) : 'Recently added',
      dot: VIOLET,
      to: 'reviews',
    });
  }

  if (rows.length === 0) {
    return (
      <Card className="p-5">
        <SectionTitle icon={<I.Bell size={16} />}>Recent updates</SectionTitle>
        <div className="mt-3">
          <Unavailable label="No recent updates yet — they appear as admissions open, drives launch, or reviews arrive." />
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <SectionTitle icon={<I.Bell size={16} />}>Recent updates</SectionTitle>
      <div className="mt-3 space-y-1">
        {rows.map((r) => (
          <button
            key={r.label}
            onClick={() => router.push(`?tab=${r.to}`, { scroll: false })}
            className="w-full flex items-center gap-3 py-2.5 text-left rounded-lg hover:opacity-75"
          >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: r.dot }} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold" style={{ color: T.ink }}>{r.label}</span>
              <span className="block text-[11px] mt-0.5" style={{ color: C.muted }}>{r.hint}</span>
            </span>
            <I.ChevronRight size={16} className="shrink-0" style={{ color: C.muted }} />
          </button>
        ))}
      </div>
    </Card>
  );
}

export function OverviewTab({ c }: { c: CollegeDetail }) {
  const hostel = c.infra?.hostel_boys || c.infra?.hostel_girls;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-4 lg:items-start">
      {/* LEFT — scrollable content column */}
      <div className="space-y-4">
        <OverviewHero c={c} />

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <FactTile icon={<I.GraduationCap size={17} />} label="Institution type" value={c.institution_type || '—'} accent={T.trust} />
          <FactTile icon={<I.BadgeCheck size={17} />} label="Accreditation NAAC" value={c.legal?.naac || '—'} accent={T.growth} />
          <FactTile icon={<I.BarChart size={17} />} label="AARVETHU Score" value={`${c.score}/100`} accent={T.action} />
          <FactTile icon={<I.Bed size={17} />} label="Hostel facility" value={hostel ? 'Available' : 'Not available'} accent={VIOLET} />
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <AboutCollege c={c} />
          <QuickActions c={c} />
        </div>

        <KeyInfo c={c} />
      </div>

      {/* RIGHT — fixed sidebar (sticky, scrolls as one unit) */}
      <div className="space-y-4 mt-4 lg:mt-0 lg:sticky lg:top-6 lg:order-2">
        <ValueInsight c={c} />
        <RecentUpdates c={c} />
      </div>
    </div>
  );
}
