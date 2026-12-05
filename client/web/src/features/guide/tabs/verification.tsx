"use client";
// Guide onboarding & verification (migration 098, V4.0 §02/§07).
// One screen: lifecycle status, the versioned agreement, KYC documents and the
// three-way review verdicts. Uploads ride apiUpload() so CSRF, 401 refresh and
// progress behave like every other upload in the console.
import { useRef, useState } from "react";
import { Btn } from "@/components/ui";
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
  useAcceptGuideAgreement,
  useGuideOnboarding,
  useSaveGuideLocation,
  useSubmitGuideForReview,
  useUploadGuideKYC,
  useUploadGuideLocationPhoto,
} from "../hooks";
import type { GuideOnboarding } from "../hooks";
import { SelfieLocationCapture } from "./verification-capture";

const DOC_TYPES = [
  { value: "aadhaar", label: "Aadhaar card" },
  { value: "pan", label: "PAN card" },
  { value: "passport", label: "Passport" },
  { value: "degree_certificate", label: "Degree certificate" },
  { value: "experience_proof", label: "Experience proof" },
  { value: "other", label: "Other document" },
];

const STATUS_COPY: Record<string, string> = {
  pending_kyc: "Upload your documents to start verification.",
  in_review: "Your documents are with the AARVETHU review team.",
  approved: "You are a verified AARVETHU Student Guide.",
  rejected: "Verification was rejected. Fix the reason below and resubmit.",
  suspended: "This guide account is suspended.",
};

export function VerificationTab() {
  const onboarding = useGuideOnboarding();
  const upload = useUploadGuideKYC();
  const accept = useAcceptGuideAgreement();
  const submit = useSubmitGuideForReview();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState("aadhaar");

  if (onboarding.isLoading)
    return <StudentSkeleton className="h-72 rounded-[32px]" />;
  if (onboarding.isError || !onboarding.data)
    return (
      <StudentInlineError>
        {onboarding.error?.message || "Could not load your verification status."}
      </StudentInlineError>
    );

  const o = onboarding.data;
  const mutationError = upload.error || accept.error || submit.error;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.55fr)]">
      <div className="space-y-5">
        <StudentCard>
          <StudentCardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StudentCardTitle>Verification status</StudentCardTitle>
              <StudentBadge
                variant={
                  o.verification_status === "approved"
                    ? "success"
                    : o.verification_status === "rejected"
                      ? "warning"
                      : "info"
                }
              >
                {o.verification_status.replaceAll("_", " ")}
              </StudentBadge>
            </div>
          </StudentCardHeader>
          <StudentCardContent className="space-y-3">
            <p className="text-sm text-lumina-muted-foreground">
              {STATUS_COPY[o.verification_status]}
            </p>
            {o.verification_reason && (
              <p className="rounded-2xl bg-lumina-secondary p-3 text-sm">
                <span className="font-semibold">Reviewer note: </span>
                {o.verification_reason}
              </p>
            )}
            {o.verification_status === "pending_kyc" && (
                <p className="text-[11px] text-lumina-muted-foreground">
                  Required before approval:{" "}
                  {o.required_documents
                    .map((d) => d.replaceAll("_", " "))
                    .join(", ")}
                  .
                </p>
              )}
            {mutationError && (
              <StudentInlineError>{mutationError.message}</StudentInlineError>
            )}
          </StudentCardContent>
        </StudentCard>

        <StudentCard>
          <StudentCardHeader>
            <StudentCardTitle>Selfie &amp; office location</StudentCardTitle>
          </StudentCardHeader>
          <StudentCardContent className="space-y-4">
            <SelfieLocationCapture o={o} />
          </StudentCardContent>
        </StudentCard>

        <StudentCard>
          <StudentCardHeader>
            <StudentCardTitle>KYC documents</StudentCardTitle>
          </StudentCardHeader>
          <StudentCardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block flex-1 text-sm">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">
                  Document type
                </span>
                <select
                  className="w-full rounded-xl border border-lumina-border bg-white px-3 py-2"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                >
                  {DOC_TYPES.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) upload.mutate({ documentType: docType, file });
                  e.target.value = "";
                }}
              />
              <Btn
                type="button"
                
                disabled={upload.isPending}
                onClick={() => fileRef.current?.click()}
              >
                {upload.isPending ? "Uploading…" : "Upload PDF / image"}
              </Btn>
            </div>
            <p className="text-[11px] text-lumina-muted-foreground">
              PDF, JPG, PNG or WEBP · up to 10 MB. Re-uploading the same type
              replaces the document under review; older versions stay on record.
            </p>

            <div className="space-y-2">
              {o.documents.length === 0 && (
                <p className="text-sm text-lumina-muted-foreground">
                  No documents uploaded yet.
                </p>
              )}
              {o.documents.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-4"
                >
                  <div>
                    <p className="font-semibold">
                      {d.document_type.replaceAll("_", " ")}
                      {d.is_current ? "" : " (superseded)"}
                    </p>
                    <p className="text-[11px] text-lumina-muted-foreground">
                      {d.file_name} · {Math.round(d.file_size / 1024)} KB ·{" "}
                      {new Date(d.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {d.url && (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-semibold text-lumina-primary underline"
                      >
                        View
                      </a>
                    )}
                    <StudentBadge
                      variant={d.is_verified ? "success" : "warning"}
                    >
                      {d.is_verified ? "verified" : "not verified"}
                    </StudentBadge>
                  </div>
                </div>
              ))}
            </div>
          </StudentCardContent>
        </StudentCard>

        <StudentCard>
          <StudentCardHeader>
            <StudentCardTitle>Three-way review</StudentCardTitle>
          </StudentCardHeader>
          <StudentCardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  ["AARVETHU", o.summary.aarvethu],
                  ["College", o.summary.college],
                  ["Student", o.summary.student],
                ] as const
              ).map(([label, verdict]) => (
                <div key={label} className="rounded-2xl bg-lumina-secondary p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">
                    {label}
                  </p>
                  <p className="mt-1 text-sm font-semibold">
                    {verdict || "no verdict yet"}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-sm">
              Consolidated:{" "}
              <span className="font-semibold">{o.summary.consolidated}</span>
            </p>
            {o.verdicts.slice(0, 8).map((v) => (
              <div key={v.id} className="rounded-2xl bg-lumina-secondary p-3">
                <p className="text-sm">
                  <span className="font-semibold capitalize">
                    {v.reviewer_role}
                  </span>{" "}
                  · {v.verdict}
                  {v.reviewer_name ? ` · ${v.reviewer_name}` : ""}
                </p>
                {v.notes && (
                  <p className="mt-1 text-[11px] text-lumina-muted-foreground">
                    {v.notes}
                  </p>
                )}
              </div>
            ))}
          </StudentCardContent>
        </StudentCard>
      </div>

      <StudentCard>
        <StudentCardHeader>
          <StudentCardTitle>Guide agreement</StudentCardTitle>
        </StudentCardHeader>
        <StudentCardContent className="space-y-3">
          <p className="whitespace-pre-line text-sm text-lumina-muted-foreground">
            {o.agreement_text}
          </p>
          <p className="text-[11px] text-lumina-muted-foreground">
            Version {o.agreement_required}
            {o.agreement_current ? " · accepted" : " · not yet accepted"}
          </p>
          <Btn
            type="button"
            
            disabled={accept.isPending || o.agreement_current}
            onClick={() => accept.mutate(o.agreement_required)}
          >
            {o.agreement_current
              ? "Agreement accepted"
              : accept.isPending
                ? "Saving…"
                : "Accept agreement"}
          </Btn>
          <Btn
            type="button"
            variant="outline"
            disabled={submit.isPending || !o.can_submit_for_review}
            onClick={() => submit.mutate()}
          >
            {submit.isPending ? "Submitting…" : "Submit for review"}
          </Btn>
          {!o.can_submit_for_review && (
            <p className="text-[11px] text-lumina-muted-foreground">
              Upload a current KYC document and accept the agreement to submit.
            </p>
          )}
        </StudentCardContent>
      </StudentCard>
    </div>
  );
}
