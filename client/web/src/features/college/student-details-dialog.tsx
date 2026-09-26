// features/college/student-details-dialog.tsx — the "View details" applicant
// popup (user-directed plan 2026-09-26).
//
// Lazy per-application profile (GET /college/applications/{id}/student, 058)
// plus the full status pipeline, so the card face can stay minimal. College-
// specific, so it lives in features/college (not shared/). Outer content cards
// use StudentCard (32px); inner sections are rounded-2xl tiles (§3.8b).
'use client';
import { useState } from 'react';
import { useToast } from '@/lib/toast-context';
import { useCollegeApplicantProfile, useRevealCollegeContact, type CollegeApplication } from '@/features/admissions/hooks';
import { useChangeApplicationStatus } from '@/features/college/hooks';
import { Btn, Modal } from '@/components/ui';
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
  studentStatusVariant,
} from '@/components/ui/student-feedback';
import { I } from '@/components/ui/icons';
import { STATUS_LABEL, fmtDateShort, maskMobile } from '@/lib/admissions-constants';

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-xs text-lumina-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium text-lumina-foreground">
        {value && value.trim() ? value : '—'}
      </span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-lumina-secondary p-4">
      <p className="mb-2 text-sm font-bold uppercase tracking-wide text-lumina-foreground">{title}</p>
      {children}
    </section>
  );
}

function EmptySection({ title }: { title: string }) {
  return (
    <Section title={title}>
      <p className="text-sm text-lumina-muted-foreground">This student has not filled this section yet.</p>
    </Section>
  );
}

export function StudentDetailsDialog({
  app,
  open,
  onClose,
}: {
  app: CollegeApplication | null;
  open: boolean;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const id = app?.id || '';
  const { data, isLoading, error } = useCollegeApplicantProfile(id, open);
  const reveal = useRevealCollegeContact();
  const change = useChangeApplicationStatus();
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState('');

  if (!app) return null;

  const sla = app.sla;
  const latest = app.latest_timeline;

  function transition(status: string, noteText?: string) {
    change.mutate(
      { id: app!.id, status, note: noteText },
      {
        onSuccess: () => {
          notify(`Application updated to ${STATUS_LABEL[status]}.`);
          setNoteFor(null);
          setNote('');
        },
      },
    );
  }

  const canReject = !['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(app.status);
  const personal = data?.personal;
  const academic = data?.academic;
  const prefs = data?.preferences;
  const hasPersonal = !!personal && Object.values(personal).some((v) => v && String(v).trim());
  const hasAcademic = !!academic && Object.values(academic).some((v) => v && String(v).trim());
  const hasPrefs = !!prefs && (
    Object.entries(prefs).some(([k, v]) => k !== 'states' && k !== 'cities' && v && String(v).trim()) ||
    (prefs.states && prefs.states.length > 0) ||
    (prefs.cities && prefs.cities.length > 0)
  );

  return (
    <Modal open={open} onClose={onClose} wide title={app.student_name || 'Applicant details'}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StudentBadge variant={studentStatusVariant(app.status)}>{STATUS_LABEL[app.status] || app.status}</StudentBadge>
          {sla && (
            <StudentBadge variant={sla.overdue ? 'danger' : 'warning'}>
              {sla.overdue ? `SLA overdue · ${sla.hours_elapsed}h` : `${Math.max(0, sla.hours_remaining)}h to review`}
            </StudentBadge>
          )}
          {app.admission_number && <StudentBadge variant="info">{app.admission_number}</StudentBadge>}
        </div>

        {change.error && (
          <StudentInlineError>
            {change.error instanceof Error ? change.error.message : 'The application could not be updated.'}
          </StudentInlineError>
        )}

        <Section title="Application">
          <Row label="Application no." value={app.app_number} />
          <Row label="Course" value={app.course_name} />
          {app.course_degree && <Row label="Degree" value={app.course_degree} />}
          <Row label="Submitted" value={fmtDateShort(app.created_at)} />
          {app.offer_accepted_at && <Row label="Offer accepted" value={fmtDateShort(app.offer_accepted_at)} />}
          {app.admission_number && <Row label="Admission no." value={app.admission_number} />}
          {app.application_fee_amount ? (
            <Row
              label="Application fee"
              value={`₹${app.application_fee_college || 0} college · ₹${app.application_fee_platform || 0} platform`}
            />
          ) : (
            <Row label="Application fee" value="Not paid" />
          )}
          {app.payment_txn_id && <Row label="Transaction" value={`${app.payment_method || ''} ${app.payment_txn_id}`.trim()} />}
          {latest && (
            <div className="mt-2 border-t border-lumina-border pt-2">
              <p className="text-xs text-lumina-muted-foreground">Latest activity</p>
              <p className="text-sm font-medium text-lumina-foreground">
                {STATUS_LABEL[latest.status] || latest.status} · {fmtDateShort(latest.created_at)}
              </p>
              {latest.note && <p className="mt-0.5 text-xs text-lumina-muted-foreground">{latest.note}</p>}
            </div>
          )}
        </Section>

        <Section title="Contact">
          <Row label="Email" value={app.student_email} />
          <Row label="Student code" value={data?.student_code || '—'} />
          <div className="flex items-center justify-between gap-4 py-1.5">
            <span className="text-xs text-lumina-muted-foreground">Mobile</span>
            <span className="flex items-center gap-2">
              {data?.mobile_revealed && data.mobile ? (
                <StudentBadge variant="success">{data.mobile}</StudentBadge>
              ) : (
                <>
                  <span className="text-sm font-medium text-lumina-foreground">
                    {app.mobile_revealed ? (app.student_mobile || '—') : maskMobile(app.student_mobile || '')}
                  </span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-lumina-primary underline-offset-2 hover:underline disabled:opacity-60"
                    disabled={reveal.isPending}
                    onClick={() => reveal.mutate(app.id, { onSuccess: () => notify('Contact revealed.') })}
                  >
                    Reveal for 100 credits
                  </button>
                </>
              )}
            </span>
          </div>
          {reveal.error && (
            <StudentInlineError className="mt-2">
              {reveal.error instanceof Error ? reveal.error.message : 'The contact could not be revealed.'}
            </StudentInlineError>
          )}
        </Section>

        {isLoading ? (
          <>
            <StudentSkeleton className="h-28 rounded-2xl" />
            <StudentSkeleton className="h-28 rounded-2xl" />
          </>
        ) : error ? (
          <StudentInlineError>
            {error instanceof Error ? error.message : 'Unable to load the applicant profile.'}
          </StudentInlineError>
        ) : (
          <>
            {!hasAcademic ? (
              <EmptySection title="Academic" />
            ) : (
              <Section title="Academic">
                <Row label="10th %" value={academic?.tenth} />
                <Row label="10th year" value={academic?.tenth_year} />
                <Row label="12th %" value={academic?.twelfth} />
                <Row label="12th year" value={academic?.twelfth_year} />
                <Row label="Diploma" value={academic?.diploma} />
                <Row label="Degree" value={academic?.degree} />
                <Row label="Entrance exam" value={academic?.entrance_exam} />
                <Row label="Marks" value={academic?.marks} />
              </Section>
            )}

            {!hasPersonal ? (
              <EmptySection title="Personal" />
            ) : (
              <Section title="Personal">
                <Row label="Date of birth" value={personal?.dob} />
                <Row label="Gender" value={personal?.gender} />
                <Row label="Address" value={personal?.address} />
                <Row label="State" value={personal?.state} />
                <Row label="District" value={personal?.district} />
                <Row label="City" value={personal?.city} />
                <Row label="PIN" value={personal?.pin} />
              </Section>
            )}

            {!hasPrefs ? (
              <EmptySection title="Preferences" />
            ) : (
              <Section title="Preferences">
                <Row label="Course" value={prefs?.course} />
                <Row label="Stream" value={prefs?.stream} />
                <Row label="Degree" value={prefs?.degree} />
                <Row label="Interest course" value={prefs?.interest_course} />
                <Row label="Preferred states" value={prefs?.states?.join(', ')} />
                <Row label="Preferred cities" value={prefs?.cities?.join(', ')} />
                <Row label="Budget" value={prefs?.budget} />
                <Row label="Hostel" value={prefs?.hostel} />
                <Row label="Placement" value={prefs?.placement} />
                <Row label="Study mode" value={prefs?.study_mode} />
                <Row label="Career interests" value={prefs?.career_interests} />
              </Section>
            )}
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-lumina-border pt-4 sm:flex-row sm:flex-wrap">
          {app.status === 'submitted' && (
            <Btn size="sm" disabled={change.isPending} onClick={() => transition('under_review')}>Start review</Btn>
          )}
          {app.status === 'under_review' && (
            <>
              <Btn size="sm" disabled={change.isPending} onClick={() => transition('shortlisted')}>Shortlist</Btn>
              <Btn variant="outline" size="sm" disabled={change.isPending} onClick={() => { setNoteFor('correction_required'); setNote(''); }}>
                Request correction
              </Btn>
            </>
          )}
          {app.status === 'correction_required' && (
            <Btn size="sm" disabled={change.isPending} onClick={() => transition('under_review')}>Mark corrected</Btn>
          )}
          {app.status === 'shortlisted' && (
            <Btn size="sm" disabled={change.isPending} onClick={() => { setNoteFor('offer'); setNote(''); }}>Issue offer</Btn>
          )}
          {canReject && (
            <Btn variant="outline" tone="danger" size="sm" disabled={change.isPending} onClick={() => transition('rejected')}>Reject</Btn>
          )}
        </div>
      </div>

      <Modal
        open={noteFor !== null}
        onClose={() => { setNoteFor(null); setNote(''); }}
        title={noteFor === 'offer' ? 'Issue offer' : 'Request a correction'}
      >
        <label htmlFor="status-note" className="text-sm font-semibold text-lumina-foreground">
          {noteFor === 'offer' ? 'Joining instructions (optional)' : 'What should the student update?'}
        </label>
        <textarea
          id="status-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={4}
          maxLength={1000}
          className="aur-input mt-2 w-full rounded-xl px-3 py-2.5 text-sm outline-none"
          placeholder={noteFor === 'offer' ? 'For example: Report to the campus by 30 August with your marksheets.' : 'For example: Please update your 12th percentage.'}
        />
        <p className="mt-2 text-xs text-lumina-muted-foreground">This note appears in the student&apos;s timeline.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn variant="ghost" size="sm" onClick={() => { setNoteFor(null); setNote(''); }}>Cancel</Btn>
          <Btn
            size="sm"
            disabled={change.isPending || (noteFor === 'correction_required' && !note.trim())}
            onClick={() => noteFor && transition(noteFor, note.trim())}
          >
            {change.isPending ? 'Sending...' : noteFor === 'offer' ? 'Issue offer' : 'Send request'}
          </Btn>
        </div>
      </Modal>
    </Modal>
  );
}