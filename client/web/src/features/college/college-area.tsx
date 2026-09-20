// features/college/college-area.tsx — the college partner portal (CollegeArea).
//
// Ported from reference CollegeArea (aarvethu-app-v8.html:1225–1374). Backed by
// the real server API: GET /college/portal (detail + completion + ARV +
// analytics), PATCH /college/{section}, PATCH /college/profile, PUT
// /college/food-menu/{day}, POST /college/submit-verification, course CRUD,
// seats, review reply, GET /college/applications + status transitions, chats,
// and document view.
//
// College-role only. Each tab lives in features/college/tabs/*.tsx — this file
// is the thin orchestrator: status banner + tab switch driven by ?tab=.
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

import { OverviewTab } from './tabs/overview';
import { ProfileTab } from './tabs/profile';
import { CoursesTab } from './tabs/courses';
import { SectionEditorTab } from './tabs/admission';
import { PlacementTab } from './tabs/placement';
import { StartupTab } from './tabs/startup';
import { CareerTab } from './tabs/career';
import { HostelTab } from './tabs/hostel';
import { FoodTab } from './tabs/food';
import { InfraTab } from './tabs/infrastructure';
import { ApplicationsTab } from './tabs/applications';
import { SeatsTab } from './tabs/seats';
import { ReviewsTab } from './tabs/reviews';
import { QuestionsTab } from './tabs/questions';
import { DocumentsTab } from './tabs/documents';
import { AnalyticsTab } from './tabs/analytics';

const TABS = [
  'overview', 'profile', 'courses', 'admission', 'placement', 'startup', 'career',
  'hostel', 'food', 'infrastructure', 'applications', 'seats', 'reviews',
  'questions', 'documents', 'analytics',
] as const;

export function CollegeArea() {
  const { notify } = useToast();
  const { data, isLoading, error } = useCollegePortal();
  const submit = useSubmitVerification();
  const { active: tab } = useTabParam(TABS, 'overview');
  const [submitting, setSubmitting] = useState(false);

  if (isLoading) {
    return (
      <LuminaPageShell>
        <p className="text-sm" style={{ color: C.faint }}>Loading your portal…</p>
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

  return (
    <LuminaPageShell>
      {notVerified && (
        <Card
          className="p-4 mb-5 flex items-center justify-between flex-wrap gap-3"
          style={{ background: `${T.action}14`, borderColor: T.action }}
        >
          <div>
            <p className="text-sm font-medium">Profile completion: {data.completion.percent}%</p>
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
            tone="copper"
            className="!text-xs"
            onClick={handleSubmit}
            disabled={submitting || submit.isPending}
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
      {tab === 'profile' && <ProfileTab c={c} />}
      {tab === 'courses' && <CoursesTab c={c} notify={notify} />}
      {tab === 'admission' && <SectionEditorTab c={c} section="admission" title="Admission process" />}
      {tab === 'placement' && <PlacementTab c={c} />}
      {tab === 'startup' && <StartupTab c={c} />}
      {tab === 'career' && <CareerTab c={c} />}
      {tab === 'hostel' && <HostelTab c={c} />}
      {tab === 'food' && <FoodTab c={c} />}
      {tab === 'infrastructure' && <InfraTab c={c} />}
      {tab === 'applications' && <ApplicationsTab />}
      {tab === 'seats' && <SeatsTab c={c} />}
      {tab === 'reviews' && <ReviewsTab c={c} notify={notify} />}
      {tab === 'questions' && <QuestionsTab />}
      {tab === 'documents' && <DocumentsTab />}
      {tab === 'analytics' && <AnalyticsTab analytics={analytics} notify={notify} />}
    </LuminaPageShell>
  );
}
