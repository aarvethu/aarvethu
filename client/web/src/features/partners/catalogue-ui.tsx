"use client";
// catalogue-ui.tsx — public cards, filters and lead dialogs shared by the
// learning (/learning) and career (/careers) partner surfaces.
//
// Leads are a sandbox: submitting shows a reference and contacts nobody. The
// partner lead APIs will replace submitLead/ submitApplication with api() calls.

import { useId, useMemo, useState } from "react";
import { EdButton } from "@/components/editorial/kit";
import { Modal } from "@/components/ui";
import { I } from "@/components/ui/icons";
import { isEmailShape } from "@/lib/email";
import {
  companyById,
  inr,
  type CareerOpportunity,
  type LearningProgramme,
} from "@/lib/partner-catalogue";

const FIELD =
  "h-12 w-full rounded-xl border border-ed-line bg-ed-paper px-4 text-sm text-ed-ink placeholder:text-ed-muted outline-none transition-colors focus-visible:border-ed-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ed-blue";

const CHIP =
  "inline-flex h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ed-blue";

function Chip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`${CHIP} ${
        active
          ? "border-ed-ink bg-ed-ink text-ed-paper"
          : "border-ed-line bg-ed-paper text-ed-body hover:border-ed-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function FilterGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ed-muted">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => (
          <Chip key={option} active={value === option} onClick={() => onChange(option)}>
            {option}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  label: string;
}) {
  const id = useId();
  return (
    <div className="relative w-full md:max-w-sm">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <I.Search
        size={18}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ed-muted"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${FIELD} pl-11`}
      />
    </div>
  );
}

export function CountLine({ shown, total, noun }: { shown: number; total: number; noun: string }) {
  return (
    <p className="text-sm text-ed-muted" aria-live="polite">
      <span className="font-semibold tabular-nums text-ed-ink">{shown}</span> of{" "}
      <span className="tabular-nums">{total}</span> {noun}
    </p>
  );
}

/* ---------------------------------------------------------------- learning */

export function LearningCard({
  programme,
  onOpen,
}: {
  programme: LearningProgramme;
  onOpen: () => void;
}) {
  return (
    <article className="flex flex-col rounded-2xl border border-ed-line bg-ed-paper p-5 transition-colors hover:border-ed-ink/30">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-ed-blue">
            {programme.provider}
          </p>
          <h3 className="mt-2 text-lg font-bold leading-snug text-ed-ink">{programme.title}</h3>
        </div>
        {programme.fee === 0 && (
          <span className="shrink-0 rounded-full bg-ed-mint px-3 py-1 text-xs font-semibold text-ed-mint-ink">
            Free
          </span>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-ed-line pt-4 text-sm">
        <div>
          <dt className="text-xs text-ed-muted">Mode</dt>
          <dd className="font-medium text-ed-ink">{programme.mode}</dd>
        </div>
        <div>
          <dt className="text-xs text-ed-muted">Duration</dt>
          <dd className="font-medium text-ed-ink">{programme.duration}</dd>
        </div>
        <div>
          <dt className="text-xs text-ed-muted">Category</dt>
          <dd className="font-medium text-ed-ink">{programme.category}</dd>
        </div>
        <div>
          <dt className="text-xs text-ed-muted">Next batch</dt>
          <dd className="font-medium text-ed-ink">{programme.batch}</dd>
        </div>
      </dl>

      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <p>
          <span className="text-xl font-bold tabular-nums text-ed-ink">{inr(programme.fee)}</span>
          {programme.concessionFee !== undefined && (
            <span className="ml-2 text-xs text-ed-muted line-through tabular-nums">
              {inr(programme.concessionFee)}
            </span>
          )}
        </p>
        <EdButton variant="secondary" className="h-11 px-5" onClick={onOpen}>
          View details
        </EdButton>
      </div>
    </article>
  );
}

type LeadKind = "learning" | "career";

function LeadForm({
  kind,
  context,
  onSent,
}: {
  kind: LeadKind;
  context: string;
  onSent: (reference: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [resume, setResume] = useState("");
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);

  const errors = useMemo(() => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Enter your full name.";
    if (kind === "career" && !isEmailShape(email)) next.email = "Enter a valid email.";
    if (!/^[6-9]\d{9}$/.test(mobile.replace(/\D/g, "").slice(-10)))
      next.mobile = "Enter a 10-digit mobile number.";
    if (kind === "career" && resume.trim() && !/^https?:\/\//i.test(resume.trim()))
      next.resume = "Start the link with https://";
    if (!consent) next.consent = "Consent is required.";
    return next;
  }, [name, email, mobile, resume, consent, kind]);

  const show = (field: string) => (touched[field] ? errors[field] : undefined);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ name: true, email: true, mobile: true, resume: true, consent: true });
    if (Object.keys(errors).length > 0) return;
    setSending(true);
    window.setTimeout(() => {
      setSending(false);
      onSent(`ARV-${kind === "learning" ? "LEAD" : "APP"}-${Math.floor(1000 + Math.random() * 9000)}`);
    }, 700);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-ed-body">{context}</p>

      <div>
        <label htmlFor="lead-name" className="mb-1.5 block text-sm font-medium text-ed-ink">
          Full name
        </label>
        <input
          id="lead-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, name: true }))}
          autoComplete="name"
          className={FIELD}
          aria-invalid={!!show("name")}
        />
        {show("name") && <p className="mt-1 text-xs text-red-600">{show("name")}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {kind === "career" && (
          <div>
            <label htmlFor="lead-email" className="mb-1.5 block text-sm font-medium text-ed-ink">
              Email
            </label>
            <input
              id="lead-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              autoComplete="email"
              className={FIELD}
              aria-invalid={!!show("email")}
            />
            {show("email") && <p className="mt-1 text-xs text-red-600">{show("email")}</p>}
          </div>
        )}
        <div>
          <label htmlFor="lead-mobile" className="mb-1.5 block text-sm font-medium text-ed-ink">
            Mobile
          </label>
          <input
            id="lead-mobile"
            type="tel"
            inputMode="numeric"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, mobile: true }))}
            autoComplete="tel-national"
            placeholder="10-digit number"
            className={FIELD}
            aria-invalid={!!show("mobile")}
          />
          {show("mobile") && <p className="mt-1 text-xs text-red-600">{show("mobile")}</p>}
        </div>
      </div>

      {kind === "career" && (
        <div>
          <label htmlFor="lead-resume" className="mb-1.5 block text-sm font-medium text-ed-ink">
            Portfolio or résumé link <span className="font-normal text-ed-muted">(optional)</span>
          </label>
          <input
            id="lead-resume"
            value={resume}
            onChange={(e) => setResume(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, resume: true }))}
            placeholder="https://"
            className={FIELD}
            aria-invalid={!!show("resume")}
          />
          {show("resume") && <p className="mt-1 text-xs text-red-600">{show("resume")}</p>}
        </div>
      )}

      <label className="flex items-start gap-3 text-sm text-ed-body">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          onBlur={() => setTouched((t) => ({ ...t, consent: true }))}
          className="mt-0.5 h-5 w-5 shrink-0 rounded border-ed-line accent-ed-blue"
          aria-invalid={!!show("consent")}
        />
        <span>
          I agree to be contacted about this {kind === "learning" ? "programme" : "role"}.
        </span>
      </label>
      {show("consent") && <p className="-mt-2 text-xs text-red-600">{show("consent")}</p>}

      <EdButton type="submit" className="w-full" disabled={sending}>
        {sending ? "Sending…" : kind === "learning" ? "Request details" : "Submit application"}
      </EdButton>
      <p className="text-center text-xs text-ed-muted">
        Sandbox — no message is sent and no payment is taken.
      </p>
    </form>
  );
}

export function LearningDialog({
  programme,
  onClose,
}: {
  programme: LearningProgramme | null;
  onClose: () => void;
}) {
  const [reference, setReference] = useState<string | null>(null);

  const close = () => {
    setReference(null);
    onClose();
  };

  return (
    <Modal open={!!programme} onClose={close} title={programme?.title ?? "Programme"} wide>
      {programme && !reference && (
        <div className="space-y-5">
          <p className="text-sm text-ed-body">
            {programme.provider} · {programme.providerCity}
          </p>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
            {[
              ["Mode", programme.mode],
              ["Duration", programme.duration],
              ["Language", programme.language],
              ["Next batch", programme.batch],
              ["Seats", String(programme.seats)],
              ["Fee", inr(programme.fee)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-ed-muted">{label}</dt>
                <dd className="font-medium text-ed-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ed-muted">Eligibility</p>
            <p className="mt-1 text-sm text-ed-ink">{programme.eligibility}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ed-muted">Syllabus</p>
            <ul className="mt-2 grid gap-1.5 text-sm text-ed-body sm:grid-cols-2">
              {programme.syllabus.map((item) => (
                <li key={item} className="flex gap-2">
                  <I.Check size={16} className="mt-0.5 shrink-0 text-ed-mint-ink" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-ed-sand p-4 text-sm text-ed-body">
            <p className="font-semibold text-ed-ink">Certificate</p>
            <p className="mt-1">Issued by {programme.certificateIssuer} on completion.</p>
            <p className="mt-2 font-semibold text-ed-ink">Refunds</p>
            <p className="mt-1">{programme.refund}</p>
          </div>

          <LeadForm
            kind="learning"
            context="Share your details and the partner will send the batch plan and fee link."
            onSent={setReference}
          />
        </div>
      )}

      {programme && reference && (
        <div className="py-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ed-mint text-ed-mint-ink">
            <I.CheckCircle size={28} />
          </div>
          <h3 className="mt-4 text-lg font-bold text-ed-ink">Request recorded</h3>
          <p className="mt-2 text-sm text-ed-body">
            Reference <span className="font-semibold tabular-nums text-ed-ink">{reference}</span>
          </p>
          <EdButton variant="secondary" className="mt-5" onClick={close}>
            Close
          </EdButton>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ career */

export function OpportunityCard({
  opportunity,
  onApply,
}: {
  opportunity: CareerOpportunity;
  onApply: () => void;
}) {
  const company = companyById(opportunity.companyId);
  return (
    <article className="flex flex-col rounded-2xl border border-ed-line bg-ed-paper p-5 transition-colors hover:border-ed-ink/30">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-ed-blue">
            {company?.name ?? "Partner"}
          </p>
          <h3 className="mt-2 text-lg font-bold leading-snug text-ed-ink">{opportunity.title}</h3>
        </div>
        <span className="shrink-0 rounded-full bg-ed-sky px-3 py-1 text-xs font-semibold text-ed-blue-deep">
          {opportunity.type}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {opportunity.skills.map((skill) => (
          <span key={skill} className="rounded-full bg-ed-sand px-2.5 py-1 text-xs text-ed-body">
            {skill}
          </span>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-ed-line pt-4 text-sm">
        <div>
          <dt className="text-xs text-ed-muted">Location</dt>
          <dd className="font-medium text-ed-ink">
            {opportunity.location} · {opportunity.mode}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ed-muted">Duration</dt>
          <dd className="font-medium text-ed-ink">{opportunity.duration}</dd>
        </div>
        <div>
          <dt className="text-xs text-ed-muted">Stipend / pay</dt>
          <dd className="font-medium tabular-nums text-ed-ink">{opportunity.stipend}</dd>
        </div>
        <div>
          <dt className="text-xs text-ed-muted">Apply by</dt>
          <dd className="font-medium text-ed-ink">{opportunity.deadline}</dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <p className="text-xs text-ed-muted tabular-nums">
          {opportunity.vacancies} {opportunity.vacancies === 1 ? "vacancy" : "vacancies"}
        </p>
        <EdButton className="h-11 px-5" onClick={onApply}>
          Apply
        </EdButton>
      </div>
    </article>
  );
}

export function CareerDialog({
  opportunity,
  onClose,
}: {
  opportunity: CareerOpportunity | null;
  onClose: () => void;
}) {
  const [reference, setReference] = useState<string | null>(null);
  const company = opportunity ? companyById(opportunity.companyId) : undefined;

  const close = () => {
    setReference(null);
    onClose();
  };

  return (
    <Modal open={!!opportunity} onClose={close} title={opportunity?.title ?? "Role"} wide>
      {opportunity && !reference && (
        <div className="space-y-5">
          <p className="text-sm text-ed-body">
            {company?.name} · {company?.industry} · {opportunity.location}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ed-muted">Eligibility</p>
              <p className="mt-1 text-sm text-ed-ink">{opportunity.eligibility}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ed-muted">Degrees</p>
              <p className="mt-1 text-sm text-ed-ink">{opportunity.degrees.join(", ")}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ed-muted">Selection</p>
            <ol className="mt-2 flex flex-wrap gap-2">
              {opportunity.process.map((step, index) => (
                <li
                  key={step}
                  className="rounded-full border border-ed-line px-3 py-1.5 text-xs text-ed-body"
                >
                  {index + 1}. {step}
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl bg-ed-sand p-4 text-sm text-ed-body">
            No fee is charged to students for applying.
          </div>

          <LeadForm
            kind="career"
            context={`Apply to ${company?.name ?? "the partner"} — the team reviews and replies by email.`}
            onSent={setReference}
          />
        </div>
      )}

      {opportunity && reference && (
        <div className="py-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ed-mint text-ed-mint-ink">
            <I.CheckCircle size={28} />
          </div>
          <h3 className="mt-4 text-lg font-bold text-ed-ink">Application received</h3>
          <p className="mt-2 text-sm text-ed-body">
            Reference <span className="font-semibold tabular-nums text-ed-ink">{reference}</span>
          </p>
          <EdButton variant="secondary" className="mt-5" onClick={close}>
            Close
          </EdButton>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ states */

export function CatalogueSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-ed-line bg-ed-paper p-5">
          <div className="h-3 w-24 animate-pulse rounded bg-ed-sand" />
          <div className="mt-3 h-5 w-3/4 animate-pulse rounded bg-ed-sand" />
          <div className="mt-6 space-y-3">
            <div className="h-3 w-full animate-pulse rounded bg-ed-sand" />
            <div className="h-3 w-5/6 animate-pulse rounded bg-ed-sand" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-ed-sand" />
          </div>
          <div className="mt-6 flex items-center justify-between">
            <div className="h-6 w-20 animate-pulse rounded bg-ed-sand" />
            <div className="h-11 w-28 animate-pulse rounded-full bg-ed-sand" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogueError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-ed-line bg-ed-paper p-10 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ed-peach text-ed-orange-deep">
        <I.Alert size={26} />
      </div>
      <p className="mt-4 font-bold text-ed-ink">Could not load the catalogue</p>
      <p className="mt-1 text-sm text-ed-body">Check your connection and try again.</p>
      <EdButton variant="secondary" className="mt-5" onClick={onRetry}>
        Try again
      </EdButton>
    </div>
  );
}

export function CatalogueEmpty({
  title,
  action,
  onAction,
}: {
  title: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="rounded-2xl border border-ed-line bg-ed-paper p-10 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ed-sand text-ed-body">
        <I.Search size={26} />
      </div>
      <p className="mt-4 font-bold text-ed-ink">{title}</p>
      <p className="mt-1 text-sm text-ed-body">Try a different category or clear the filters.</p>
      <EdButton variant="secondary" className="mt-5" onClick={onAction}>
        {action}
      </EdButton>
    </div>
  );
}
