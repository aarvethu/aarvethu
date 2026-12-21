"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Btn, TInput, TSelect } from "@/components/ui";
import { ApplyWizard, type ApplyWizardAdapter } from "@/components/apply-wizard";
import { useColleges } from "@/hooks/use-colleges";
import { StudentCard, StudentCardContent } from "@/components/ui/student-card";
import { StudentBadge, StudentInlineError, StudentSkeleton } from "@/components/ui/student-feedback";
import { I } from "@/components/ui/icons";
import { useToast } from "@/lib/toast-context";
import {
  useActAsDraft,
  useActAsEligibility,
  useActAsProfile,
  useActAsSubmit,
  useAddCRMNote,
  useCompleteRequest,
  useCRMProfile,
  useCRMStudent,
  useCRMTimeline,
  useMoveStage,
  useNotifyPayment,
  useSetFollowUp,
  type CRMStage,
  type CRMTimelineEntry,
} from "../hooks";
import {
  NEXT_STAGES,
  PHASES,
  STAGE_LABEL,
  dueInfo,
  formatDay,
  phaseOf,
  quickFollowUp,
  relativeTime,
} from "./helpers";

const CHIP_VARIANT: Record<CRMStage, "info" | "warning" | "success" | "danger"> = {
  new: "info",
  contacted: "info",
  profile: "info",
  forms: "warning",
  submitted: "warning",
  payment_pending: "warning",
  locked: "success",
  won: "success",
  lost: "danger",
};

function TimelineIcon({ kind }: { kind: CRMTimelineEntry["kind"] }) {
  const cls = "mt-0.5 shrink-0 text-lumina-muted-foreground";
  if (kind === "call") return <I.Phone size={16} aria-hidden="true" className={cls} />;
  if (kind === "stage") return <I.Trend size={16} aria-hidden="true" className={cls} />;
  if (kind === "application") return <I.File size={16} aria-hidden="true" className={cls} />;
  return <I.Chat size={16} aria-hidden="true" className={cls} />;
}

function ProfileSummary({
  student,
  profile,
}: {
  student: { student_name: string; student_id: string; active_application_number?: string; stage: CRMStage };
  profile: Record<string, Record<string, string>>;
}) {
  const sectionLabels: Record<string, string> = {
    personal: "Personal",
    academic: "Academics",
    preferences: "Preferences",
    kyc: "Documents",
    documents: "Documents",
    status: "Status",
  };
  const sections = Object.entries(profile).filter(
    ([, fields]) => fields && Object.keys(fields).length > 0,
  );
  return (
    <div className="mb-3 space-y-3 rounded-xl bg-lumina-secondary p-3 text-xs">
      <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-x-2 gap-y-1">
        <dt className="text-lumina-muted-foreground">Name</dt>
        <dd className="break-words text-lumina-foreground">{student.student_name}</dd>
        <dt className="text-lumina-muted-foreground">Code</dt>
        <dd className="break-words text-lumina-foreground">
          {student.active_application_number || student.student_id}
        </dd>
        <dt className="text-lumina-muted-foreground">Status</dt>
        <dd className="text-lumina-foreground">{STAGE_LABEL[student.stage]}</dd>
      </dl>
      {sections.length === 0 ? (
        <p className="text-lumina-muted-foreground">No saved profile yet.</p>
      ) : (
        sections.map(([section, fields]) => (
          <div key={section}>
            <p className="font-semibold text-lumina-foreground">
              {sectionLabels[section] || section.replaceAll("_", " ")}
            </p>
            <dl className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-x-2 gap-y-1">
              {Object.entries(fields)
                .filter(([, value]) => value !== "" && value != null)
                .map(([key, value]) => (
                  <div key={key} className="contents">
                    <dt className="break-words text-lumina-muted-foreground">
                      {key.replaceAll("_", " ")}
                    </dt>
                    <dd className="break-words text-lumina-foreground">{String(value)}</dd>
                  </div>
                ))}
            </dl>
          </div>
        ))
      )}
    </div>
  );
}

export function StudentDetail({ studentId, onBack }: { studentId: string; onBack: () => void }) {
  const { notify: toast } = useToast();
  const detail = useCRMStudent(studentId);
  const profile = useCRMProfile(studentId);
  const timeline = useCRMTimeline(studentId);
  const move = useMoveStage();
  const followUp = useSetFollowUp();
  const addNote = useAddCRMNote();
  const notify = useNotifyPayment();
  const complete = useCompleteRequest();
  const edit = useActAsProfile();
  const draft = useActAsDraft();
  const eligibility = useActAsEligibility();
  const actAsSubmit = useActAsSubmit();
  const colleges = useColleges({ limit: 100 });

  const current = detail.data?.student;
  const [noteText, setNoteText] = useState("");
  const [reason, setReason] = useState("");
  const [reasonFor, setReasonFor] = useState<string>();
  const [customDate, setCustomDate] = useState("");
  const [nextSel, setNextSel] = useState<CRMStage | "">("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [collegeId, setCollegeId] = useState("");
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!current || reasonFor === current.id) return;
    setReason(current.next_follow_up_reason ?? "");
    setReasonFor(current.id);
    setNoteText("");
    setCustomDate("");
    setCity("");
    setAddress("");
    setCollegeId("");
  }, [current, reasonFor]);

  useEffect(() => {
    if (!current) return;
    const options = NEXT_STAGES[current.stage];
    setNextSel(options[0] ?? "");
  }, [current]);

  const wizardAdapter = useMemo<ApplyWizardAdapter | undefined>(() => {
    if (!current || !collegeId) return undefined;
    const profileValue = profile.data?.profile as ApplyWizardAdapter["profile"] | undefined;
    return {
      student: { name: current.student_name, email: current.student_email },
      collegeId,
      profile: profileValue,
      embedded: true,
      saveDraft: ({ collegeId: selectedCollege, courseId, step, data }) =>
        draft.mutateAsync({
          studentId: current.student_id,
          collegeId: selectedCollege,
          courseId,
          step,
          data: { ...data },
        }),
      checkEligibility: ({ collegeId: selectedCollege, courseId }) =>
        eligibility.mutateAsync({ studentId: current.student_id, collegeId: selectedCollege, courseId }),
      submit: ({ draftId, data }) =>
        actAsSubmit.mutateAsync({ studentId: current.student_id, draftId, formData: { ...data } }),
    };
  }, [actAsSubmit, current, collegeId, draft, eligibility, profile.data]);

  if (detail.isLoading || !current) {
    if (detail.error) {
      return (
        <div className="space-y-3">
          <StudentInlineError>Could not load this student. {detail.error.message}</StudentInlineError>
          <div className="flex gap-2">
            <Btn variant="outline" onClick={() => detail.refetch()}>
              <I.Rotate size={16} aria-hidden="true" /> Retry
            </Btn>
            <Btn variant="ghost" onClick={onBack}>
              Back to students
            </Btn>
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-4" aria-label="Loading student" aria-busy="true">
        <StudentSkeleton className="h-8 w-56" />
        <StudentCard>
          <StudentCardContent className="space-y-3 pt-[var(--aur-s-6)]">
            <StudentSkeleton className="h-5 w-40" />
            <StudentSkeleton className="h-24 w-full" />
            <StudentSkeleton className="h-16 w-full" />
          </StudentCardContent>
        </StudentCard>
      </div>
    );
  }

  const due = dueInfo(current);
  const phase = phaseOf(current.stage);
  const nextStages = NEXT_STAGES[current.stage];
  const actionError =
    move.error || followUp.error || addNote.error || notify.error || complete.error || edit.error || draft.error || eligibility.error || actAsSubmit.error;

  const saveFollowUp = (iso: string) => {
    followUp.mutate(
      { id: current.id, next_follow_up_at: iso, reason },
      {
        onSuccess: (s) =>
          toast(s.next_follow_up_at ? `Follow-up set for ${formatDay(s.next_follow_up_at)}.` : "Follow-up cleared.", "success"),
        onError: (e) => toast(e instanceof Error ? e.message : "Could not save the follow-up.", "error"),
      },
    );
  };

  const applyCustomDate = () => {
    if (!customDate) return;
    const [y, m, d] = customDate.split("-").map(Number);
    if (!y || !m || !d) return;
    saveFollowUp(new Date(y, m - 1, d, 10, 0, 0).toISOString());
  };

  const moveTo = (to: CRMStage | "") => {
    if (!to || !NEXT_STAGES[current.stage].includes(to)) return;
    move.mutate(
      { id: current.id, stage: to, reason: reason.trim() || undefined },
      {
        onSuccess: (s) => {
          if (to === "won" || to === "lost") {
            toast(`Marked ${STAGE_LABEL[to]}.`, "success");
          } else {
            toast(`Moved to ${STAGE_LABEL[to]} · follow-up set for ${formatDay(s.next_follow_up_at)}`, "success", {
              actionLabel: "Change",
              onAction: () => document.getElementById("crm-follow-reason")?.focus(),
            });
          }
        },
        onError: (e) => toast(e instanceof Error ? e.message : "Could not move the student.", "error"),
      },
    );
  };

  const submitNote = (kind: "note" | "call") => {
    const text = noteText.trim() || (kind === "call" ? "Call logged" : "");
    if (!text) return;
    addNote.mutate(
      { id: current.id, text, kind },
      {
        onSuccess: () => {
          setNoteText("");
          toast(kind === "call" ? "Call logged." : "Note added.", "success");
        },
        onError: (e) => toast(e instanceof Error ? e.message : "Could not save the note.", "error"),
      },
    );
  };

  const noteErrorText = addNote.error instanceof Error ? addNote.error.message : "";
  const followErrorText = followUp.error instanceof Error ? followUp.error.message : "";

  return (
    <article className="space-y-5">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-1 text-sm font-medium text-lumina-muted-foreground hover:text-lumina-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary xl:hidden"
        >
          <I.ArrowL size={16} aria-hidden="true" /> All students
        </button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-lumina-foreground">{current.student_name}</h1>
              <StudentBadge variant={CHIP_VARIANT[current.stage]}>{STAGE_LABEL[current.stage]}</StudentBadge>
            </div>
            <p className="mt-1 text-sm text-lumina-muted-foreground">{current.student_email}</p>
          </div>
          <StudentBadge variant={current.access_granted ? "success" : "warning"}>
            {current.access_granted
              ? `Assist access${current.access_expires_at ? ` to ${current.access_expires_at.slice(0, 10)}` : ""}`
              : "Read-only enrollment"}
          </StudentBadge>
        </div>
        <ol className="mt-4 flex flex-wrap gap-2" aria-label="Guidance progress">
          {PHASES.map((p, i) => {
            const state = p.key === phase ? "current" : PHASES.findIndex((x) => x.key === phase) > i ? "done" : "todo";
            return (
              <li
                key={p.key}
                aria-current={state === "current" ? "step" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  state === "current"
                    ? "border-lumina-primary bg-lumina-primary text-white"
                    : state === "done"
                      ? "border-lumina-border bg-lumina-secondary text-lumina-foreground"
                      : "border-lumina-border bg-lumina-card text-lumina-muted-foreground"
                }`}
              >
                {i + 1}. {p.label}
              </li>
            );
          })}
        </ol>
      </div>

      {actionError && (
        <StudentInlineError>
          {actionError instanceof Error ? actionError.message : "Something went wrong. Try again."}
        </StudentInlineError>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <StudentCard>
            <StudentCardContent className="space-y-4 pt-[var(--aur-s-6)]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-lumina-foreground">Next step</h2>
                  <p className="mt-0.5 text-sm text-lumina-muted-foreground">
                    {due.text}
                    {current.next_follow_up_at && !due.text.startsWith("Due ") ? ` · ${formatDay(current.next_follow_up_at)}` : ""}
                  </p>
                </div>
                {current.next_follow_up_at && (
                  <Btn variant="ghost" size="sm" disabled={followUp.isPending} onClick={() => saveFollowUp("")}>
                    Clear
                  </Btn>
                )}
              </div>
              <div>
                <label htmlFor="crm-follow-reason" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
                  What is this follow-up about?
                </label>
                <TInput
                  id="crm-follow-reason"
                  value={reason}
                  maxLength={280}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Confirm NEET score and shortlist colleges"
                />
                {followErrorText && (
                  <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">
                    {followErrorText}
                  </p>
                )}
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-lumina-muted-foreground">Set the date</p>
                <div className="flex flex-wrap gap-2">
                  {[quickFollowUp("Tomorrow", 1), quickFollowUp("In 2 days", 2), quickFollowUp("In 3 days", 3), quickFollowUp("In 1 week", 7)].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      disabled={followUp.isPending}
                      onClick={() => saveFollowUp(q.iso)}
                      className="min-h-[44px] rounded-xl border border-lumina-border bg-lumina-card px-3 py-2 text-sm font-medium text-lumina-foreground transition-colors duration-150 hover:bg-lumina-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary disabled:opacity-50 motion-reduce:transition-none"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div>
                    <label htmlFor="crm-follow-custom" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
                      Custom date
                    </label>
                    <TInput
                      id="crm-follow-custom"
                      type="date"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                    />
                  </div>
                  <Btn variant="outline" disabled={!customDate || followUp.isPending} onClick={applyCustomDate}>
                    Save date
                  </Btn>
                </div>
              </div>
            </StudentCardContent>
          </StudentCard>

          <StudentCard>
            <StudentCardContent className="space-y-4 pt-[var(--aur-s-6)]">
              <h2 className="text-base font-semibold text-lumina-foreground">Log work</h2>
              <div>
                <label htmlFor="crm-note" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
                  Note or call summary
                </label>
                <textarea
                  id="crm-note"
                  ref={noteRef}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="What did you discuss? What did they agree to?"
                  className="w-full rounded-xl border border-lumina-border bg-lumina-card px-3 py-2 text-sm text-lumina-foreground placeholder:text-lumina-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary"
                />
                {noteErrorText && (
                  <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">
                    {noteErrorText}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn disabled={!noteText.trim() || addNote.isPending} onClick={() => submitNote("note")}>
                  Add note
                </Btn>
                <Btn variant="outline" disabled={addNote.isPending} onClick={() => submitNote("call")}>
                  <I.Phone size={16} aria-hidden="true" /> Log call
                </Btn>
                <Link
                  href="/guide/dashboard?tab=assist"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-lumina-foreground underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary"
                >
                  Open in Assist <I.ExternalLink size={14} aria-hidden="true" />
                </Link>
              </div>
            </StudentCardContent>
          </StudentCard>

          <section aria-labelledby="crm-timeline-heading">
            <h2 id="crm-timeline-heading" className="mb-2 text-base font-semibold text-lumina-foreground">
              Timeline
            </h2>
            {timeline.isLoading ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading timeline">
                <StudentSkeleton className="h-14 w-full rounded-2xl" />
                <StudentSkeleton className="h-14 w-full rounded-2xl" />
              </div>
            ) : timeline.error ? (
              <div className="space-y-2">
                <StudentInlineError>Could not load the timeline. {timeline.error.message}</StudentInlineError>
                <Btn variant="outline" onClick={() => timeline.refetch()}>
                  <I.Rotate size={16} aria-hidden="true" /> Retry
                </Btn>
              </div>
            ) : !timeline.data?.entries.length ? (
              <p className="rounded-2xl border border-dashed border-lumina-border bg-lumina-card px-4 py-6 text-sm text-lumina-muted-foreground">
                Nothing here yet. Log a call or add a note and it will appear on this timeline.
              </p>
            ) : (
              <ol className="space-y-2">
                {timeline.data.entries.map((e) => (
                  <li key={e.id} className="flex gap-3 rounded-2xl border border-lumina-border bg-lumina-card px-4 py-3">
                    <TimelineIcon kind={e.kind} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-lumina-foreground">{e.label}</p>
                      {e.detail && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-lumina-muted-foreground">{e.detail}</p>}
                      <p className="mt-1 text-xs text-lumina-muted-foreground" title={new Date(e.at).toLocaleString()}>
                        {relativeTime(e.at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-5">
          <StudentCard>
            <StudentCardContent className="space-y-3 pt-[var(--aur-s-6)]">
              <h2 className="text-base font-semibold text-lumina-foreground">Move stage</h2>
              {nextStages.length === 0 ? (
                <p className="text-sm text-lumina-muted-foreground">This student&apos;s guidance is closed.</p>
              ) : (
                <>
                  <label htmlFor="crm-next-stage" className="block text-xs font-medium text-lumina-muted-foreground">
                    Move to
                  </label>
                  <TSelect
                    id="crm-next-stage"
                    value={nextSel}
                    onChange={(e) => setNextSel(e.target.value as CRMStage)}
                  >
                    {nextStages.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_LABEL[s]}
                      </option>
                    ))}
                  </TSelect>
                  <p className="text-xs text-lumina-muted-foreground">
                    Open stages get a follow-up date two days from now; Won and Lost close the follow-up.
                  </p>
                  <Btn className="w-full" disabled={!nextSel || move.isPending} onClick={() => moveTo(nextSel)}>
                    {move.isPending ? "Moving…" : `Move to ${nextSel ? STAGE_LABEL[nextSel] : ""}`}
                  </Btn>
                </>
              )}
            </StudentCardContent>
          </StudentCard>

          {current.access_granted && (
            <StudentCard>
              <StudentCardContent className="space-y-5 pt-[var(--aur-s-6)]">
                <div>
                  <h2 className="mb-2 text-base font-semibold text-lumina-foreground">Student profile</h2>
                  {current && (
                    <ProfileSummary
                      student={{
                        student_name: current.student_name,
                        student_id: current.student_id,
                        active_application_number: current.active_application_number,
                        stage: current.stage,
                      }}
                      profile={profile.data?.profile ?? {}}
                    />
                  )}
                  <div className="space-y-2">
                    <div>
                      <label htmlFor="crm-city" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
                        City
                      </label>
                      <TInput id="crm-city" value={city} onChange={(e) => setCity(e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor="crm-address" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
                        Address
                      </label>
                      <TInput id="crm-address" value={address} onChange={(e) => setAddress(e.target.value)} />
                    </div>
                  </div>
                  <Btn
                    className="mt-2 w-full"
                    variant="outline"
                    disabled={(!city.trim() && !address.trim()) || edit.isPending}
                    onClick={() =>
                      edit.mutate(
                        { studentId: current.student_id, section: "personal", data: { city, address } },
                        {
                          onSuccess: () => toast("Profile fields saved.", "success"),
                          onError: (e) => toast(e instanceof Error ? e.message : "Could not save profile fields.", "error"),
                        },
                      )
                    }
                  >
                    Save profile fields
                  </Btn>
                </div>
                <div>
                  <h2 className="mb-2 text-base font-semibold text-lumina-foreground">Application wizard</h2>
                  <label htmlFor="crm-college" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
                    College
                  </label>
                  <TSelect id="crm-college" value={collegeId} onChange={(event) => setCollegeId(event.target.value)}>
                    <option value="">Select a college</option>
                    {colleges.data?.colleges.map((college) => (
                      <option key={college.id} value={college.id}>
                        {college.name}
                      </option>
                    ))}
                  </TSelect>
                  {wizardAdapter && (
                    <div className="mt-3">
                      <ApplyWizard key={collegeId} adapter={wizardAdapter} />
                    </div>
                  )}
                </div>
              </StudentCardContent>
            </StudentCard>
          )}

          {(current.stage === "submitted" || ["payment_pending", "locked", "won"].includes(current.stage)) && (
            <StudentCard>
              <StudentCardContent className="space-y-3 pt-[var(--aur-s-6)]">
                <h2 className="text-base font-semibold text-lumina-foreground">Application</h2>
                {current.stage === "submitted" && (
                  <>
                    <p className="text-sm text-lumina-muted-foreground">
                      {current.active_application_number || "The bound application"} is submitted. Notify the student to complete the payment handover.
                    </p>
                    <Btn
                      className="w-full"
                      disabled={!current.active_application_id || notify.isPending}
                      onClick={() =>
                        notify.mutate(
                          { id: current.id, applicationId: current.active_application_id || "" },
                          {
                            onSuccess: () => toast("Student notified for payment handover.", "success"),
                            onError: (e) => toast(e instanceof Error ? e.message : "Could not notify the student.", "error"),
                          },
                        )
                      }
                    >
                      Notify student
                    </Btn>
                  </>
                )}
                {["payment_pending", "locked", "won"].includes(current.stage) && (
                  <Btn
                    className="w-full"
                    variant="outline"
                    disabled={complete.isPending}
                    onClick={() =>
                      complete.mutate(current.id, {
                        onSuccess: () => toast("Guidance completed.", "success"),
                        onError: (e) => toast(e instanceof Error ? e.message : "Could not complete guidance.", "error"),
                      })
                    }
                  >
                    Complete guidance
                  </Btn>
                )}
              </StudentCardContent>
            </StudentCard>
          )}
        </aside>
      </div>
    </article>
  );
}
