"use client";
import { useMemo, useState } from "react";
import { Btn, EmptyState, TInput, TSelect } from "@/components/ui";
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
import { useToast } from "@/lib/toast-context";
import { PipelineColumn } from "../crm/pipeline-column";
import { StudentLeadRow } from "../crm/student-lead-row";
import {
  CRMStage,
  useActAsDraft,
  useActAsEligibility,
  useActAsSubmit,
  useActAsProfile,
  useAddCRMNote,
  useCRM,
  useCRMProfile,
  useCRMStudent,
  useMoveStage,
  useNotifyPayment,
  useCompleteRequest,
} from "../hooks";

const stages: CRMStage[] = [
  "new",
  "contacted",
  "profile",
  "forms",
  "submitted",
  "payment_pending",
  "locked",
  "won",
  "lost",
];
const next: Partial<Record<CRMStage, CRMStage>> = {
  new: "contacted",
  contacted: "profile",
  profile: "forms",
  submitted: "payment_pending",
  payment_pending: "locked",
  locked: "won",
};

export function CRMTab() {
  const list = useCRM(),
    move = useMoveStage(),
    note = useAddCRMNote(),
    notify = useNotifyPayment(),
    complete = useCompleteRequest(),
    edit = useActAsProfile(),
    draft = useActAsDraft(),
    eligibility = useActAsEligibility(),
    actAsSubmit = useActAsSubmit(),
    colleges = useColleges({ limit: 100 });
  const [selected, setSelected] = useState<string>();
  // Board drag state (user-directed 2026-12-14): `dragId` + `overStage` drive a
  // live preview group, so framer-motion `layout` slides sibling cards into
  // their new slots before the drop commits.
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<CRMStage | null>(null);
  const { notify: toast } = useToast();
  const detail = useCRMStudent(selected);
  const profile = useCRMProfile(selected);
  const [text, setText] = useState(""),
    [city, setCity] = useState(""),
    [address, setAddress] = useState(""),
    [collegeId, setCollegeId] = useState("");
  const current = detail.data?.student;
  const saveDraft = draft.mutateAsync;
  const checkEligibility = eligibility.mutateAsync;
  const submitApplication = actAsSubmit.mutateAsync;
  const students = useMemo(() => list.data?.students ?? [], [list.data]);
  const dragFrom = dragId ? students.find((s) => s.id === dragId)?.stage : undefined;
  // Only the documented forward transition is a valid drop target.
  const previewStage: CRMStage | null =
    dragId && overStage && dragFrom && dragFrom !== overStage && next[dragFrom] === overStage
      ? overStage
      : null;
  const grouped = useMemo(
    () =>
      Object.fromEntries(
        stages.map((s) => [
          s,
          students.filter((v) =>
            v.id === dragId
              ? s === (previewStage ?? dragFrom ?? v.stage)
              : v.stage === s,
          ),
        ]),
      ),
    [students, dragId, dragFrom, previewStage],
  );
  // One stage-move path: every move (drag, button) can be taken back.
  const moveTo = (id: string, to: CRMStage, from?: CRMStage) => {
    if (!from || from === to) return;
    move.mutate(
      { id, stage: to },
      {
        onSuccess: () =>
          toast(`Lead moved to ${to.replaceAll("_", " ")}.`, "success", {
            actionLabel: "Undo",
            onAction: () => move.mutate({ id, stage: from }),
          }),
        onError: () => toast("Could not move the lead.", "error"),
      },
    );
  };
  const wizardAdapter = useMemo<ApplyWizardAdapter | undefined>(() => {
    if (!current || !collegeId) return undefined;
    const profileValue = profile.data?.profile as ApplyWizardAdapter["profile"] | undefined;
    return {
      student: { name: current.student_name, email: current.student_email },
      collegeId,
      profile: profileValue,
      embedded: true,
      saveDraft: ({ collegeId: selectedCollege, courseId, step, data }) =>
        saveDraft({ studentId: current.student_id, collegeId: selectedCollege, courseId, step, data: { ...data } }),
      checkEligibility: ({ collegeId: selectedCollege, courseId }) =>
        checkEligibility({ studentId: current.student_id, collegeId: selectedCollege, courseId }),
      submit: ({ draftId, data }) =>
        submitApplication({ studentId: current.student_id, draftId, formData: { ...data } }),
    };
  }, [checkEligibility, collegeId, current, profile.data, saveDraft, submitApplication]);
  if (list.isLoading)
    return <StudentSkeleton className="h-96 rounded-[32px]" />;
  if (!list.data?.students.length)
    return (
      <EmptyState
        title="Your CRM is empty"
        description="Accept a guidance request to enroll the student here."
        icon={<I.Columns size={28} />}
      />
    );
  const error =
    list.error ||
    move.error ||
    note.error ||
    notify.error ||
    complete.error ||
    edit.error ||
    draft.error ||
    eligibility.error ||
    actAsSubmit.error;
  return (
    <div className="space-y-5">
      {error && <StudentInlineError>{error.message}</StudentInlineError>}
      <div className="overflow-x-auto pb-3">
        <div className="flex min-w-max gap-3">
          {stages.map((stage) => (
            <PipelineColumn
              key={stage}
              stage={stage}
              isOver={previewStage === stage}
              onHover={setOverStage}
              onLeave={(s) => setOverStage((cur) => (cur === s ? null : cur))}
              onDrop={(to, id) => {
                const item = students.find((s) => s.id === id);
                setDragId(null);
                setOverStage(null);
                if (item && next[item.stage] === to) moveTo(id, to, item.stage);
              }}
            >
              {grouped[stage].map((s) => (
                <StudentLeadRow
                  key={s.id}
                  student={s}
                  dragging={dragId === s.id}
                  onDragStart={() => setDragId(s.id)}
                  onDragEnd={() => {
                    setDragId(null);
                    setOverStage(null);
                  }}
                  onOpen={() => setSelected(s.id)}
                />
              ))}
            </PipelineColumn>
          ))}
        </div>
      </div>
      {current && (
        <StudentCard>
          <StudentCardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <StudentCardTitle>{current.student_name}</StudentCardTitle>
                <p className="mt-1 text-sm text-lumina-muted-foreground">
                  {current.student_email}
                </p>
              </div>
              <StudentBadge
                variant={current.access_granted ? "success" : "warning"}
              >
                {current.access_granted
                  ? `Assist access (7-day window${current.access_expires_at ? ` to ${current.access_expires_at.slice(0, 10)}` : ""})`
                  : "Read-only enrollment view"}
              </StudentBadge>
            </div>
          </StudentCardHeader>
          <StudentCardContent className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {next[current.stage] && (
                <Btn
                  onClick={() => moveTo(current.id, next[current.stage]!, current.stage)}
                >
                  Move to {next[current.stage]!.replaceAll("_", " ")}
                </Btn>
              )}
              <Btn
                variant="outline"
                tone="danger"
                onClick={() => moveTo(current.id, "lost", current.stage)}
              >
                Mark lost
              </Btn>
            </div>
            {current.access_granted && (
              <div className="space-y-5">
                <div>
                  <h3 className="mb-2 text-sm font-bold uppercase tracking-wide">
                    Student profile
                  </h3>
                  {profile.data?.profile && (
                    <pre className="mb-3 max-h-52 overflow-auto whitespace-pre-wrap rounded-2xl bg-lumina-secondary p-4 text-xs">
                      {JSON.stringify(profile.data.profile, null, 2)}
                    </pre>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <TInput
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                    />
                    <TInput
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Address"
                    />
                  </div>
                  <Btn
                    className="mt-2"
                    onClick={() =>
                      edit.mutate({
                        studentId: current.student_id,
                        section: "personal",
                        data: { city, address },
                      })
                    }
                  >
                    Save profile fields
                  </Btn>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-bold uppercase tracking-wide">
                    Application wizard
                  </h3>
                  <TSelect value={collegeId} onChange={(event) => setCollegeId(event.target.value)}>
                    <option value="">Select a college</option>
                    {colleges.data?.colleges.map((college) => (
                      <option key={college.id} value={college.id}>{college.name}</option>
                    ))}
                  </TSelect>
                  {wizardAdapter && <div className="mt-4"><ApplyWizard key={collegeId} adapter={wizardAdapter} /></div>}
                </div>
              </div>
            )}
            <div>
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide">
                Activity note
              </h3>
              <div className="flex gap-2">
                <TInput
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Add an append-only note"
                />
                <Btn
                  disabled={!text.trim()}
                  onClick={() =>
                    note.mutate(
                      { id: current.id, text },
                      { onSuccess: () => setText("") },
                    )
                  }
                >
                  Add
                </Btn>
              </div>
              <div className="mt-3 space-y-2">
                {detail.data?.notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-2xl bg-lumina-secondary p-3 text-sm"
                  >
                    <p>{n.text}</p>
                    <p className="mt-1 text-[10px] text-lumina-muted-foreground">
                      {n.author_email} ·{" "}
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            {current.stage === "submitted" && (
              <div>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wide">
                  Payment handback
                </h3>
                <p className="mb-2 text-sm text-lumina-muted-foreground">
                  {current.active_application_number || "The bound application"}
                </p>
                <div className="flex gap-2">
                  <Btn
                    disabled={!current.active_application_id}
                    onClick={() =>
                      notify.mutate({ id: current.id, applicationId: current.active_application_id || "" })
                    }
                  >
                    Notify student
                  </Btn>
                </div>
              </div>
            )}
            {["submitted", "payment_pending", "locked", "won"].includes(current.stage) && (
              <Btn variant="outline" disabled={complete.isPending} onClick={() => complete.mutate(current.id)}>
                Complete & capture fee
              </Btn>
            )}
          </StudentCardContent>
        </StudentCard>
      )}
    </div>
  );
}
