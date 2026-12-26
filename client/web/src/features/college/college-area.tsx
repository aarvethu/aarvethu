// features/college/college-area.tsx — the college partner portal (CollegeArea).
//
// Ported from reference CollegeArea (aarvethu-app-v8.html:1225–1374). Backed by
// the real server API: GET /college/portal (detail + completion + ARV +
// analytics), PATCH /college/{section}, PATCH /college/profile, PUT
// /college/food-menu/{day}, POST /college/submit-verification, course CRUD,
// seats, review reply, GET /college/applications + status transitions, chats,
// and application review.
//
// College-role only. Each tab lives in features/college/tabs/*.tsx — this file
// is the thin orchestrator: status banner + tab switch driven by ?tab=.
// Overview is the default landing tab (Wave 1); analytics stays one tab away.
'use client';
import { useState } from 'react';
import { T, C } from '@/lib/tokens';
import { Btn, Card } from '@/components/ui';
import { useCollegePortal, useSubmitVerification } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { useTabParam } from '@/lib/use-tab-param';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import type { PortalAnalytics } from '@/features/college/hooks';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { FlowGuide } from '@/components/flow-guide';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { useRoleGate } from '@/components/need-login';
import { hasSessionCookie } from '@/lib/session-cookie';

import { OverviewTab } from './tabs/overview';
import { CollegeProfileEditorPage } from './profile/profile-editor-page';
import { ApplicationsTab } from './tabs/applications';
import { AdmissionsTab } from './tabs/admissions';
import { SeatsTab } from './tabs/seats';
import { ReviewsTab } from './tabs/reviews';
import { QuestionsTab } from './tabs/questions';
import { AnalyticsTab } from './tabs/analytics';
import { GrowthTab } from './tabs/growth';
import { SponsorTab } from './tabs/sponsor';
import { BillingTab } from './tabs/billing';
import { ComplianceTab, RefundCentreTab, WaitingListTab, CertificateReturnsTab } from './compliance-panel';
import { CollegeLeadsTab, ComplianceEvidenceSection } from './wave3-college-panels';
import { CollegeGrievancesTab } from './wave4-college-grievances';
import { CollegeSlaTab } from './wave5-sla-tab';
import { GuideOffersTab } from './tabs/guide-offers';
import { GuideRequestsTab } from './tabs/guide-requests';
import { ExternalAdmissionsTab } from '@/features/guide/tabs/connect';
import { I } from '@/components/ui/icons';

const TABS = [
  'overview', 'profile', 'applications', 'admissions', 'seats', 'reviews', 'questions', 'guide-offers', 'guide-requests', 'external-admissions', 'analytics', 'growth', 'sponsor', 'billing', 'compliance', 'grievances', 'refund-centre', 'waiting-list', 'certificate-returns', 'lead-requests',
] as const;

export function CollegeArea() {
  const { notify } = useToast();
  const gate = useRoleGate('college');
  const { data, isLoading, error } = useCollegePortal(
    hasSessionCookie() && (gate.user?.role === 'college' || gate.checking),
  );
  const submit = useSubmitVerification();
  const { active: tab } = useTabParam(TABS, 'overview');
  const [submitting, setSubmitting] = useState(false);

  if (!gate.ready && !gate.checking) return gate.gateNode;

  if (gate.checking || isLoading) {
    return (
      <LuminaPageShell className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((item) => <StudentSkeleton key={item} className="h-28 rounded-2xl" />)}</div>
        <StudentSkeleton className="h-[420px] rounded-[32px]" />
      </LuminaPageShell>
    );
  }

  if (error || !data) {
    return (
      <LuminaPageShell>
        <Card className="p-6">
          <p className="font-bold mb-2" style={{ color: T.trust }}>Unable to load your college portal</p>
          <p className="text-sm mb-4" style={{ color: C.body }}>
            {error instanceof Error ? error.message : 'Please try again.'}
          </p>
          <Btn onClick={() => window.location.reload()}>Retry</Btn>
        </Card>
      </LuminaPageShell>
    );
  }

  const c: CollegeDetail = data.college;
  const analytics: PortalAnalytics = data.analytics;
  const status = c.partner_status;
  const notVerified = status !== 'verified';
  const missing = data.completion.missing_sections || [];

  function handleSubmit() {
    setSubmitting(true);
    submit.mutate(undefined, {
      onSuccess: () => notify('Submitted for AARVETHU verification.'),
      onSettled: () => setSubmitting(false),
    });
  }

  const suspended = status === 'suspended';

  return (
    <LuminaPageShell className="college-canvas">
      <FlowGuide scene="college" className="mb-4" />
      {suspended && (
        <Card className="mb-5 border border-red-200 bg-red-50 p-4 text-red-700">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <I.Alert size={16} /> Your college is suspended
          </p>
          <p className="mt-1 text-xs">
            {c.suspend_reason || 'Your listing has been suspended by the AARVETHU trust engine.'}
          </p>
          {data.scoring_rules?.support && (
            <p className="mt-2 text-xs">
              Contact support: {data.scoring_rules.support.email} · {data.scoring_rules.support.phone}
            </p>
          )}
        </Card>
      )}

      {notVerified && !suspended && tab !== 'profile' && (
        <Card
          className="mb-5 flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ background: `${T.action}14`, borderColor: T.action }}
        >
          <div>
            <p className="text-sm font-medium">
              Profile completion: {data.completion.percent}%
              {data.completion.percent < 100 && (
                <span className="ml-2 text-red-700">Complete your profile to 100% — currently your college won&apos;t show for students.</span>
              )}
            </p>
            {missing.length > 0 && (
              <p className="text-xs mt-1" style={{ color: '#475569' }}>
                Missing: {missing.join(', ')}
              </p>
            )}
            {c.correction_note && (
              <p className="text-xs mt-1" style={{ color: '#E11D48' }}>
                Correction requested: {c.correction_note}
              </p>
            )}
          </div>
          <Btn
            tone="trust"
            className="w-full !text-xs sm:w-auto"
            onClick={handleSubmit}
            disabled={submitting || submit.isPending || data.completion.percent < 100}
            title={data.completion.percent < 100 ? 'Complete all required profile sections first' : undefined}
          >
            {submitting || submit.isPending
              ? 'Submitting…'
              : status === 'correction_required'
                ? 'Resubmit for verification'
                : 'Submit for verification'}
          </Btn>
        </Card>
      )}

      {tab === 'overview' && <OverviewTab c={c} />}
      {tab === 'profile' && (
        <CollegeProfileEditorPage
          college={c}
          completion={data.completion}
          arv={data.arv}
          categories={data.categories}
          verificationAction={notVerified && !suspended ? (
            <Btn tone="trust" variant={data.completion.percent === 100 ? 'solid' : 'outline'} className="w-full !text-xs sm:w-auto" onClick={handleSubmit} disabled={submitting || submit.isPending || data.completion.percent < 100} title={data.completion.percent < 100 ? 'Complete all required profile sections first' : undefined}>
              {submitting || submit.isPending ? 'Submitting…' : status === 'correction_required' ? 'Resubmit for verification' : 'Submit for verification'}
            </Btn>
          ) : undefined}
        />
      )}
      {tab === 'applications' && <ApplicationsTab />}
      {tab === 'admissions' && <AdmissionsTab />}
      {tab === 'seats' && <SeatsTab c={c} health={data.seat_update_health} readOnly={suspended} />}
      {tab === 'reviews' && <ReviewsTab c={c} notify={notify} />}
      {tab === 'questions' && <QuestionsTab />}
      {tab === 'guide-offers' && <GuideOffersTab notify={notify} />}
      {tab === 'guide-requests' && <GuideRequestsTab notify={notify} />}
      {tab === 'external-admissions' && <ExternalAdmissionsTab role="college" />}
      {tab === 'analytics' && (
        <AnalyticsTab
          analytics={analytics}
          health={data.score_health}
          rules={data.scoring_rules}
          earnings={data.earnings}
        />
      )}
      {tab === 'growth' && <GrowthTab growth={data.growth} />}
      {tab === 'sponsor' && <SponsorTab />}
      {tab === 'billing' && <BillingTab />}
      {tab === 'compliance' && (
        <div className="space-y-4">
          <ComplianceTab />
          <ComplianceEvidenceSection />
        </div>
      )}
      {tab === 'lead-requests' && <CollegeLeadsTab />}
      {tab === 'grievances' && <CollegeGrievancesTab />}
      {tab === 'sla' && <CollegeSlaTab />}
      {tab === 'refund-centre' && <RefundCentreTab />}
      {tab === 'waiting-list' && <WaitingListTab />}
      {tab === 'certificate-returns' && <CertificateReturnsTab />}
    </LuminaPageShell>
  );
}
