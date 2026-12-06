"use client";
// Assist Workspace (V4.0 Batch 1, ?tab=assist).
//
// The guide may prepare a student's application draft and document notes, but
// the student stays the actor: Submit, Accept Offer, Pay and Cancel are rendered
// disabled here and are never sent from this surface. Every write below uses
// the existing /guide/act-as/* draft paths and the CRM note endpoint — no new
// mutation route is introduced.
import { useMemo, useState } from "react";
import { Btn, EmptyState, TSelect } from "@/components/ui";
import { ApplyWizard, type ApplyWizardAdapter } from "@/components/apply-wizard";
import { useColleges } from "@/hooks/use-colleges";
import { I } from "@/components/ui/icons";
import {
  StudentCard,
  StudentCardContent,
  StudentCardHeader,
  StudentCardTitle,
} from "@/components/ui/student-card";
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
} from "@/components/ui/student-feedback";
import {
  useActAsDraft,
  useActAsEligibility,
  useAddCRMNote,
  useCRM,
  useCRMProfile,
  useCRMStudent,
} from "../hooks";

const ACTIVE_STAGES = new Set([
  "new",
  "contacted",
  "profile",
  "forms",
  "submitted",
  "payment_pending",
  "locked",
  "won",
]);

function accessLabel(expiresAt?: string): { text: string; warn: boolean } {
  if (!expiresAt) return { text: "No assist access window", warn: true };
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return { text: "Assist access active", warn: false };
  const daysLeft = Math.ceil((end - Date.now()) / 86_400_000);
  if (daysLeft < 0) return { text: "Assist access expired", warn: true };
  return {
    text: daysLeft === 0 ? "Assist access ends today" : `Assist access — ${daysLeft} day${daysLeft === 1 ? "" : "s"} left`,
    warn: daysLeft <= 1,
  };
}

export function AssistTab() {
  const list = useCRM();
  const note = useAddCRMNote();
  const draft = useActAsDraft();
  const eligibility = useActAsEligibility();
  const colleges = useColleges({ limit: 100 });
  const [selected, setSelected] = useState<string>();
  const [collegeId, setCollegeId] = useState("");
  const [docDraft, setDocDraft] = useState("");
  const detail = useCRMStudent(selected);
  const profile = useCRMProfile(selected);
  const current = detail.data?.student;

  const active = useMemo(
    () => (list.data?.students || []).filter((s) => ACTIVE_STAGES.has(s.stage)),
    [list.data],
  );

  const saveDraft = draft.mutateAsync;
  const checkEligibility = eligibility.mutateAsync;

  const wizardAdapter = useMemo<ApplyWizardAdapter | undefined>(() => {
    if (!current || !collegeId) return undefined;
    const profileValue = profile.data?.profile as ApplyWizardAdapter["profile"] | undefined;
    return {
      student: { name: current.student_name, email: current.student_email },
      collegeId,
      profile: profileValue,
      embedded: true,
      // Submission and payment belong to the student; the wizard's final action
      // is disabled and this adapter function is never reached.
      draftOnly: true,
      saveDraft: ({ collegeId: selectedCollege, courseId, step, data }) =>
        saveDraft({
          studentId: current.student_id,
          collegeId: selectedCollege,
          courseId,
          step,
          data: { ...data },
        }),
      checkEligibility: ({ collegeId: selectedCollege, courseId }) =>
        checkEligibility({ studentId: current.student_id, collegeId: selectedCollege, courseId }),
      submit: () => {
        throw new Error("The student submits their own application.");
      },
    };
  }, [checkEligibility, collegeId, current, profile.data, saveDraft]);

  if (list.isLoading) return <StudentSkeleton className="h-96 rounded-[32px]" />;
  if (!active.length)
    return (
      <EmptyState
        title="No active students yet"
        description="Accept a guidance request to start an assist workspace."
        icon={<I.Columns size={28} />}
      />
    );

  const error = list.error || note.error || draft.error || eligibility.error;
  const window = current ? accessLabel(current.access_expires_at) : undefined;

  return (
    <div className="space-y-5">
      {error && <StudentInlineError>{error.message}</StudentInlineError>}

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <StudentCard>
          <StudentCardHeader>
            <StudentCardTitle>Active students</StudentCardTitle>
          </StudentCardHeader>
          <StudentCardContent className="space-y-2">
            {active.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s.student_id)}
                className="w-full rounded-xl border border-lumina-border bg-lumina-surface p-3 text-left transition-colors hover:border-lumina-primary"
                style={selected === s.student_id ? { borderColor: "var(--lumina-primary)" } : undefined}
              >
                <p className="text-sm font-semibold text-lumina-foreground">{s.student_name}</p>
                <p className="mt-0.5 text-xs text-lumina-muted-foreground">
                  {s.stage.replace(/_/g, " ")}
                </p>
              </button>
            ))}
          </StudentCardContent>
        </StudentCard>

        <div className="space-y-4">
          {!current ? (
            <StudentCard>
              <StudentCardContent>
                <p className="text-sm text-lumina-muted-foreground">
                  Select a student to open their assist workspace.
                </p>
              </StudentCardContent>
            </StudentCard>
          ) : (
            <>
              <StudentCard>
                <StudentCardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <StudentCardTitle>{current.student_name}</StudentCardTitle>
                  {window && (
                    <StudentBadge variant={window.warn ? "warning" : "info"}>{window.text}</StudentBadge>
                  )}
                </StudentCardHeader>
                <StudentCardContent className="space-y-3">
                  <p className="text-xs text-lumina-muted-foreground">
                    You can fill and save the application draft and record document notes. The
                    student submits, accepts an offer, pays and cancels on their own account.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="ghost" disabled title="Only the student can submit.">
                      Submit — student only
                    </Btn>
                    <Btn variant="ghost" disabled title="Only the student can accept an offer.">
                      Accept Offer — student only
                    </Btn>
                    <Btn variant="ghost" disabled title="Only the student can pay.">
                      Pay — student only
                    </Btn>
                    <Btn variant="ghost" disabled title="Only the student can cancel.">
                      Cancel — student only
                    </Btn>
                  </div>
                </StudentCardContent>
              </StudentCard>

              <StudentCard>
                <StudentCardHeader>
                  <StudentCardTitle>Document draft</StudentCardTitle>
                </StudentCardHeader>
                <StudentCardContent className="space-y-3">
                  <textarea
                    value={docDraft}
                    onChange={(e) => setDocDraft(e.target.value)}
                    rows={4}
                    placeholder="Checklist, missing documents, notes for the student…"
                    className="w-full rounded-xl border border-lumina-border bg-lumina-surface p-3 text-sm text-lumina-foreground"
                  />
                  <Btn
                    disabled={!docDraft.trim() || note.isPending}
                    onClick={() =>
                      note.mutate(
                        { id: current.id, text: `Document draft: ${docDraft.trim()}` },
                        { onSuccess: () => setDocDraft("") },
                      )
                    }
                  >
                    {note.isPending ? "Saving…" : "Save document note"}
                  </Btn>
                </StudentCardContent>
              </StudentCard>

              <StudentCard>
                <StudentCardHeader>
                  <StudentCardTitle>Application draft</StudentCardTitle>
                </StudentCardHeader>
                <StudentCardContent className="space-y-3">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-lumina-muted-foreground">
                    College
                  </label>
                  <TSelect value={collegeId} onChange={(e) => setCollegeId(e.target.value)}>
                    <option value="">Select a college</option>
                    {(colleges.data?.colleges || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </TSelect>
                  {wizardAdapter ? (
                    <ApplyWizard adapter={wizardAdapter} />
                  ) : (
                    <p className="text-sm text-lumina-muted-foreground">
                      Choose the mapped college to open the draft.
                    </p>
                  )}
                </StudentCardContent>
              </StudentCard>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
