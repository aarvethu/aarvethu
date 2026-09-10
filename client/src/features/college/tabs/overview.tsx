// features/college/tabs/overview.tsx — the college portal Overview tab.
// Ported from reference CollegeArea overview (aarvethu-app-v8.html:1254).
'use client';
import { Btn, Card, Pill, Unavailable } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { T } from '@/lib/tokens';
import { COLLEGE_STATUS_COLOR, COLLEGE_STATUS_LABEL, fmtMoney } from '@/lib/admissions-constants';
import { downloadPDF } from '@/lib/pdf';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import type { PortalAnalytics } from '@/features/college/hooks';

export function OverviewTab({ c, analytics }: { c: CollegeDetail; analytics: PortalAnalytics }) {
  const hostel = c.infra?.hostel_boys || c.infra?.hostel_girls;
  const legalNaac = c.legal?.naac || 'Not available';

  function downloadProspectus() {
    downloadPDF(
      `${c.name.replace(/\s+/g, '_')}_Prospectus.pdf`,
      `${c.name} — Prospectus (Demo/Sandbox)`,
      [
        `Institution type: ${c.institution_type}`,
        `Ownership: ${c.ownership}`,
        `Established: ${c.established_year ?? '—'}`,
        `Location: ${c.city}, ${c.state}`,
        '',
        'Courses:',
        ...(c.courses || []).map((co) => `  • ${co.name} — ${fmtMoney(co.fees.tuition)}/yr`),
        '',
        'This prospectus is generated from AARVETHU sandbox data for demonstration purposes.',
      ],
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <p className="text-xs" style={{ color: '#475569' }}>Type</p>
          <p className="font-semibold text-sm">{c.institution_type}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs" style={{ color: '#475569' }}>Accreditation</p>
          <p className="font-semibold text-sm">{legalNaac}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs" style={{ color: '#475569' }}>AARVETHU Score</p>
          <p className="font-semibold text-sm">{c.score}/100</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs" style={{ color: '#475569' }}>Hostel</p>
          <p className="font-semibold text-sm">{hostel ? 'Available' : 'Not available'}</p>
        </Card>
      </div>

      <Card className="p-4">
        <p className="font-semibold text-sm mb-2 flex items-center gap-1.5">
          AARVETHU Value Insight
          <Pill color={T.action}>Not a ranking</Pill>
        </p>
        {c.placement?.avg_package ? (
          <p className="text-xs" style={{ color: '#475569' }}>
            Estimated total course cost of {fmtMoney(c.courses?.[0]?.fees.total)}, against a verified average
            placement package of {fmtMoney(c.placement.avg_package)}. This does not guarantee employment or
            return on investment.
          </p>
        ) : (
          <Unavailable label="Not enough verified cost and outcome data yet to compute a Value Insight." />
        )}
      </Card>

      <Card className="p-4 flex items-center justify-between flex-wrap gap-2">
        <div>
          <p className="font-semibold text-sm">Prospectus</p>
          <p className="text-xs" style={{ color: '#94A3B8' }}>
            Demo/sandbox summary compiled from listed college data.
          </p>
        </div>
        <Btn variant="outline" tone="jade" className="!text-xs" onClick={downloadProspectus}>
          <I.Download size={12} className="inline mr-1" />
          Download prospectus
        </Btn>
      </Card>
    </div>
  );
}
