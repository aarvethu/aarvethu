"use client";
// features/admin/guide-verifications-panel.tsx — AARVETHU leg of the guide
// three-way review loop (migration 098). Reads are admin/support; a decision is
// super-admin only (the API enforces it — this screen does not invent policy).
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Btn } from "@/components/ui";
import { StatusBadge } from "@/components/ui/status-badge";
import { api, apiErrorMessage } from "@/lib/api-client";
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

type VerdictSummary = {
  aarvethu: string;
  college: string;
  student: string;
  consolidated: string;
};
type GuideRow = {
  guide_id: string;
  name: string;
  email: string;
  headline: string;
  verification_status: string;
  verification_status_at: string;
  verification_reason: string;
  verified: boolean;
  agreement_version: string;
  agreement_accepted: boolean;
  has_current_kyc: boolean;
  home_based: boolean;
  manual_review_requested: boolean;
  has_office_location: boolean;
  office_latitude?: number;
  office_longitude?: number;
  office_accuracy_m?: number;
  office_photo_file_name?: string;
  selfie_uploaded: boolean;
  verdicts: VerdictSummary;
};
type GuideDetail = GuideRow & {
  correction_note?: string;
  documents: {
    id: string;
    document_type: string;
    file_name: string;
    file_size: number;
    is_current: boolean;
    is_verified: boolean;
    created_at: string;
    url?: string;
  }[];
  verdicts: VerdictSummary;
  history: {
    id: string;
    reviewer_role: string;
    reviewer_name?: string;
    verdict: string;
    notes: string;
    created_at: string;
  }[];
};

export function GuideVerificationsPanel({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const queue = useQuery<{ guides: GuideRow[]; count: number }>({
    queryKey: ["admin-guide-verifications"],
    queryFn: () => api("/admin/guide-verifications"),
    enabled,
  });
  const detail = useQuery<GuideDetail>({
    queryKey: ["admin-guide-verification", selected],
    queryFn: () => api(`/admin/guide-verifications/${selected}`),
    enabled: enabled && !!selected,
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: string }) =>
      api(`/admin/guide-verifications/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, reason }),
      }),
    onSuccess: () => {
      setError("");
      setReason("");
      qc.invalidateQueries({ queryKey: ["admin-guide-verifications"] });
      if (selected)
        qc.invalidateQueries({
          queryKey: ["admin-guide-verification", selected],
        });
    },
    onError: (e) => setError(apiErrorMessage(e, "Could not save the decision.")),
  });

  if (queue.isLoading) return <StudentSkeleton className="h-80" />;
  if (queue.isError)
    return (
      <StudentInlineError>
        {apiErrorMessage(queue.error, "Could not load guide verifications.")}
      </StudentInlineError>
    );

  return (
    <div className="space-y-4">
      <StudentCard>
        <StudentCardHeader>
          <StudentCardTitle>
            Guide verification queue ({queue.data?.count ?? 0})
          </StudentCardTitle>
        </StudentCardHeader>
        <StudentCardContent className="space-y-2">
          {(queue.data?.guides ?? []).length === 0 && (
            <p className="text-sm text-lumina-muted-foreground">
              No guides have registered yet.
            </p>
          )}
          {(queue.data?.guides ?? []).map((g) => (
            <button
              key={g.guide_id}
              type="button"
              onClick={() => {
                setSelected(g.guide_id);
                setError("");
                setReason("");
              }}
              className={`flex min-h-[48px] w-full flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-left transition ${
                selected === g.guide_id
                  ? "bg-lumina-primary/10"
                  : "bg-lumina-secondary hover:bg-lumina-muted"
              }`}
            >
              <span>
                <span className="block font-semibold">{g.name}</span>
                <span className="text-[11px] text-lumina-muted-foreground">
                  {g.email}
                  {g.headline ? ` · ${g.headline}` : ""}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {!g.agreement_accepted && (
                  <StudentBadge variant="warning">no agreement</StudentBadge>
                )}
                {!g.has_current_kyc && (
                  <StudentBadge variant="warning">no KYC</StudentBadge>
                )}
                <StatusBadge status={g.verification_status} />
                <StatusBadge status={g.verdicts.consolidated} />
              </span>
            </button>
          ))}
        </StudentCardContent>
      </StudentCard>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Guide verification review"
        >
          <button
            type="button"
            aria-label="Close review drawer"
            className="absolute inset-0 bg-black/40"
            onClick={() => {
              setSelected(null);
              setError("");
              setReason("");
            }}
          />
          <aside className="relative flex h-full w-full max-w-xl flex-col gap-4 overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-lumina-foreground">
                  {detail.data ? detail.data.name : "Loading guide…"}
                </h2>
                {detail.data && (
                  <p className="text-xs text-lumina-muted-foreground">
                    {detail.data.email}
                    {detail.data.headline ? ` · ${detail.data.headline}` : ""}
                  </p>
                )}
              </div>
              <Btn
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSelected(null);
                  setError("");
                  setReason("");
                }}
              >
                Close
              </Btn>
            </div>

            {detail.isLoading && <StudentSkeleton className="h-40" />}
            {detail.isError && (
              <StudentInlineError>
                {apiErrorMessage(detail.error, "Could not load this guide.")}
              </StudentInlineError>
            )}
            {detail.data && (
              <>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      ["AARVETHU", detail.data.verdicts.aarvethu],
                      ["College", detail.data.verdicts.college],
                      ["Student", detail.data.verdicts.student],
                    ] as const
                  ).map(([label, verdict]) => (
                    <div
                      key={label}
                      className="rounded-2xl bg-lumina-secondary p-3"
                    >
                      <p className="text-[10px] font-medium text-lumina-muted-foreground">
                        {label}
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {verdict || "none"}
                      </p>
                    </div>
                  ))}
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-medium text-lumina-muted-foreground">
                    Partner agreement
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lumina-secondary p-3 text-sm">
                    <span>
                      Version:{" "}
                      <span className="font-semibold">
                        {detail.data.agreement_version || "none recorded"}
                      </span>
                    </span>
                    <StudentBadge
                      variant={detail.data.agreement_accepted ? "success" : "warning"}
                    >
                      {detail.data.agreement_accepted ? "accepted" : "not accepted"}
                    </StudentBadge>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-medium text-lumina-muted-foreground">
                    Documents
                  </p>
                  <div className="space-y-2">
                    {detail.data.documents.length === 0 && (
                      <p className="text-sm text-lumina-muted-foreground">
                        No documents uploaded.
                      </p>
                    )}
                    {detail.data.documents.map((d) => (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lumina-secondary p-3"
                      >
                        <span className="text-sm">
                          <span className="font-semibold">
                            {d.document_type.replaceAll("_", " ")}
                          </span>
                          {d.is_current ? "" : " (superseded)"}
                          <span className="block text-[11px] text-lumina-muted-foreground">
                            {d.file_name} · {Math.round(d.file_size / 1024)} KB
                          </span>
                        </span>
                        <span className="flex items-center gap-2">
                          {d.url && (
                            <a
                              href={d.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[40px] items-center text-sm font-semibold underline"
                            >
                              Open
                            </a>
                          )}
                          <StudentBadge
                            variant={d.is_verified ? "success" : "warning"}
                          >
                            {d.is_verified ? "verified" : "pending"}
                          </StudentBadge>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-medium text-lumina-muted-foreground">
                    Location &amp; selfie
                  </p>
                  <div className="space-y-1 rounded-2xl bg-lumina-secondary p-3 text-sm">
                    <p>
                      Selfie:{" "}
                      <span className="font-semibold">
                        {detail.data.selfie_uploaded ? "uploaded" : "missing"}
                      </span>
                    </p>
                    {detail.data.home_based ? (
                      <p>
                        Home-based / independent
                        {detail.data.manual_review_requested ? " · manual review requested" : ""}
                      </p>
                    ) : detail.data.has_office_location ? (
                      <p>
                        Office {detail.data.office_latitude?.toFixed(5)},{" "}
                        {detail.data.office_longitude?.toFixed(5)} · ±
                        {detail.data.office_accuracy_m ?? 0} m
                      </p>
                    ) : (
                      <p className="text-lumina-muted-foreground">No GPS captured.</p>
                    )}
                    {detail.data.office_photo_file_name && (
                      <p className="text-[11px] text-lumina-muted-foreground">
                        {detail.data.office_photo_file_name}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-medium text-lumina-muted-foreground">
                    Current correction note
                  </p>
                  <div className="rounded-2xl bg-lumina-secondary p-3 text-sm">
                    {detail.data.correction_note ? (
                      <span className="whitespace-pre-line">{detail.data.correction_note}</span>
                    ) : (
                      <span className="text-lumina-muted-foreground">No open correction note.</span>
                    )}
                  </div>
                </div>

                <label className="block text-sm">
                  <span className="mb-1 block text-[11px] font-medium text-lumina-muted-foreground">
                    Decision note (required to reject or suspend)
                  </span>
                  <textarea
                    className="min-h-20 w-full rounded-xl border border-lumina-border px-3 py-2"
                    value={reason}
                    maxLength={2000}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                {error && <StudentInlineError>{error}</StudentInlineError>}
                <div className="flex flex-wrap gap-2">
                  <Btn
                    type="button"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({ id: detail.data!.guide_id, decision: "approve" })
                    }
                  >
                    Approve
                  </Btn>
                  <Btn
                    type="button"
                    variant="outline"
                    disabled={decide.isPending || !reason.trim()}
                    onClick={() =>
                      decide.mutate({ id: detail.data!.guide_id, decision: "correction" })
                    }
                  >
                    Request correction
                  </Btn>
                  <Btn
                    type="button"
                    variant="outline"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({ id: detail.data!.guide_id, decision: "reject" })
                    }
                  >
                    Reject
                  </Btn>
                  <Btn
                    type="button"
                    variant="outline"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({
                        id: detail.data!.guide_id,
                        decision: "suspend",
                      })
                    }
                  >
                    Suspend
                  </Btn>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-medium text-lumina-muted-foreground">
                    Verdict history
                  </p>
                  {detail.data.history.length === 0 && (
                    <p className="text-sm text-lumina-muted-foreground">
                      No verdicts yet.
                    </p>
                  )}
                  {detail.data.history.map((v) => (
                    <div
                      key={v.id}
                      className="mb-2 rounded-2xl bg-lumina-secondary p-3 text-sm"
                    >
                      <span className="font-semibold capitalize">
                        {v.reviewer_role}
                      </span>{" "}
                      · {v.verdict}
                      {v.reviewer_name ? ` · ${v.reviewer_name}` : ""}
                      {v.notes && (
                        <span className="block text-[11px] text-lumina-muted-foreground">
                          {v.notes}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
