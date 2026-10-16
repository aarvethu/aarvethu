'use client';
// /partner — the public "Partner with us" hub (user-directed 2026-10-13).
//
// The page explains what AARVETHU is and why partners join, then offers four
// partner tracks through one deep-linkable tabbed section (?type=):
//   · college  — the real PartnerRegistrationForm (POST /auth/register role=college)
//   · guide / learning / career — a lightweight interest form that POSTs to the
//     new public /api/partner-requests intake (migration 080), triaged by the
//     Super Admin in the Partner Requests tab.
//
// The college track keeps the real onboarding path (single mutation path §3.5);
// the three lightweight tracks collect demand without creating accounts. All
// composition is the shared public block library (§6.1ar) + Lumina primitives.

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from 'next/navigation';
import { Btn, Field, TInput } from "@/components/ui";
import { I } from "@/components/ui/icons";
import {
  EdPage,
  EdHeading,
  EdSection,
  EdContainer,
  EdButton,
  EdDefinitions,
} from "@/components/editorial/kit";
import partnerArt from "@/assets/illustrations/partner.jpg";

import { PartnerRegistrationForm } from "@/components/partner-registration-form";
import { EmailOtpField } from "@/components/email-otp-field";
import { StudentCard } from "@/components/ui/student-card";
import { StudentInlineError } from "@/components/ui/student-feedback";
import { usePartnerRequest, type PartnerTrack } from "@/hooks/use-partner-request";
import { isEmailShape } from "@/lib/email";
import {
  isInstitutionalEmail,
  ORGANISATION_EMAIL_MESSAGE,
  ORGANISATION_EMAIL_SHORT_MESSAGE,
} from "@/lib/college-email";

const TRACK_IDS: PartnerTrack[] = ["college", "guide", "learning", "career"];

const TRACKS: { id: PartnerTrack; label: string; blurb: string; icon: React.ReactNode }[] = [
  {
    id: "college",
    label: "College Partner",
    blurb:
      "Register your institution, publish courses and seats, and manage applications end to end.",
    icon: <I.Building size={20} />,
  },
  {
    id: "guide",
    label: "Student Guide",
    blurb: "Support students with college choices and applications as an independent consultant.",
    icon: <I.Users size={20} />,
  },
  {
    id: "learning",
    label: "Learning Partner",
    blurb: "Bring your courses, coaching or skilling programs to students who are choosing a path.",
    icon: <I.BookOpen size={20} />,
  },
  {
    id: "career",
    label: "Career Partner",
    blurb: "Connect graduating students with internships, placements and career opportunities.",
    icon: <I.Briefcase size={20} />,
  },
];

export default function PartnerPage() {
  return (
    <EdPage>
      <Suspense fallback={null}>
        <PartnerHubBody />
      </Suspense>
    </EdPage>
  );
}

function PartnerHubBody() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = searchParams.get("type");
  const initial = TRACK_IDS.includes(raw as PartnerTrack) ? (raw as PartnerTrack) : "college";
  const [track, setTrack] = useState<PartnerTrack>(initial);

  const goToTrack = (t: PartnerTrack) => {
    setTrack(t);
    router.replace(`/partner?type=${t}`, { scroll: false });
    document
      .getElementById("partner-form")
      ?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
  };

  return (
    <>
      <div className="public-content">
        <EdHeading
          label="Education partnerships"
          title="Partner with AARVETHU."
          lead="Colleges, guides, learning organisations and career partners. Choose the path that fits your work with students."
        >
          <div className="flex flex-wrap gap-3">
            <EdButton onClick={() => goToTrack("college")}>
              Register your college <I.ArrowR size={16} />
            </EdButton>
            <EdButton variant="ghost" onClick={() => router.push("/partner/founding100")}>
              Founding 100+ <I.ArrowR size={16} />
            </EdButton>
          </div>
        </EdHeading>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.65fr_1.35fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">Partnership routes</p>
              <h2 className="mt-4 font-display text-3xl font-bold">Where do you fit?</h2>
              <div className="mt-6 flex flex-col items-stretch gap-2">
                {TRACKS.map((t) => (
                  <EdButton
                    key={t.id}
                    variant="secondary"
                    pressed={track === t.id}
                    className={`justify-between rounded-lg ${track === t.id ? "border-ed-blue bg-ed-sky text-ed-blue" : ""}`}
                    onClick={() => goToTrack(t.id)}
                  >
                    <span className="flex items-center gap-3">
                      {t.icon}
                      {t.label}
                    </span>
                    <I.ArrowR size={15} />
                  </EdButton>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-display text-3xl font-bold">
                {TRACKS.find((t) => t.id === track)?.label}
              </h3>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-ed-body">
                {TRACKS.find((t) => t.id === track)?.blurb}
              </p>
              <EdDefinitions
                items={
                  track === "college"
                    ? [
                        {
                          title: "Your public profile",
                          description:
                            "Publish courses, fees, seats and campus information after completing the required profile fields.",
                        },
                        {
                          title: "Your admissions workflow",
                          description:
                            "Review applications, request corrections and follow candidate decisions in your college console.",
                        },
                        {
                          title: "Getting started",
                          description:
                            "Register a college account below, verify your email and complete your institution profile.",
                        },
                      ]
                    : [
                        {
                          title: "Who this is for",
                          description:
                            track === "guide"
                              ? "Independent consultants supporting students with college choices and applications."
                              : track === "learning"
                                ? "Organisations offering courses, coaching or skill development."
                                : "Organisations connecting students with internships, placements and career opportunities.",
                        },
                        {
                          title: "The next step",
                          description:
                            "Submit your interest with a verified contact email. This request does not create an account.",
                        },
                        {
                          title: "Guide account",
                          description:
                            track === "guide"
                              ? "You can also create a guide account through the separate registration page."
                              : "Describe your organisation and the opportunities you would like to offer.",
                        },
                      ]
                }
              />
              <p className="mt-5 text-xs leading-relaxed text-ed-body">
                {track === "college"
                  ? "Paid sponsored placements remain labelled and do not change the AARVETHU Score."
                  : "Interest is submitted for review; it does not guarantee a listing or partnership."}
              </p>
            </div>
          </div>
        </EdSection>
        <EdContainer>
          <div className="grid items-center gap-8 border-y border-ed-line py-7 md:grid-cols-[1fr_1fr]">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">
                A connected education platform
              </p>
              <h2 className="mt-4 font-display text-2xl font-bold">
                Different roles. A shared student journey.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ed-body">
                College choices, learning and careers need different kinds of support. Start with
                the route that reflects what you offer.
              </p>
            </div>
            <img
              src={partnerArt.src}
              alt="A partnership connecting colleges, guidance, learning and careers"
              width={1200}
              height={1000}
              loading="lazy"
              className="aspect-[2/1] w-full object-cover"
            />
          </div>
        </EdContainer>
        <section id="partner-form" className="scroll-mt-28 py-16 md:py-24">
          <EdContainer>
            <div className="mx-auto max-w-3xl text-center">
              <h2 className="font-display text-3xl font-bold md:text-4xl">Tell us about you</h2>
              <p className="mt-3 text-ed-body">
                College registration creates an account. Other tracks submit interest for review.
              </p>
              <div className="mt-6 inline-flex flex-wrap justify-center gap-1 rounded-full border border-ed-line bg-ed-paper p-1">
                {TRACKS.map((t) => (
                  <EdButton
                    variant="secondary"
                    pressed={track === t.id}
                    key={t.id}
                    onClick={() => goToTrack(t.id)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                      track === t.id ? "bg-ed-sky text-ed-blue" : "text-ed-body hover:text-ed-ink"
                    }`}
                  >
                    {t.label}
                  </EdButton>
                ))}
              </div>
            </div>
            <div className="mt-10">
              {track === "college" ? (
                <PartnerRegistrationForm />
              ) : (
                <LightweightPartnerForm
                  kind={track}
                  onSeeFullGuide={() => router.push("/guide-register")}
                />
              )}
            </div>
          </EdContainer>
        </section>
      </div>
    </>
  );
}

function LightweightPartnerForm({
  kind,
  onSeeFullGuide,
}: {
  kind: Exclude<PartnerTrack, "college">;
  onSeeFullGuide: () => void;
}) {
  const request = usePartnerRequest();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [org, setOrg] = useState("");
  const [website, setWebsite] = useState("");
  const [message, setMessage] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const needsOrg = kind === "learning" || kind === "career";
  const heading =
    kind === "guide"
      ? "Register interest as a Student Guide"
      : needsOrg
        ? "Register your interest"
        : "Tell us about you";

  const submit = () => {
    setError("");
    if (!name.trim()) return setError("Please enter your name.");
    if (!isEmailShape(email)) return setError("Please enter a valid email.");
    // Learning / career partners represent an organisation, so their contact
    // email must be on the organisation's own domain (user-directed
    // 2026-10-16). The guide track is a person and stays free-mail friendly.
    if (needsOrg && !isInstitutionalEmail(email)) return setError(ORGANISATION_EMAIL_MESSAGE);
    if (!emailToken) return setError("Please verify your email before sending.");
    if (phone && !/^[6-9]\d{9}$/.test(phone))
      return setError("Enter a valid 10-digit mobile number.");
    if (needsOrg && !org.trim()) return setError("Please enter your organisation name.");
    request.mutate(
      {
        kind,
        name,
        email,
        phone,
        org,
        website,
        message,
        trap,
        emailVerificationToken: emailToken || undefined,
      },
      {
        onSuccess: () => setDone(true),
        onError: (e) => setError(e.message || "Something went wrong. Please try again."),
      },
    );
  };

  return (
    <StudentCard className="mx-auto max-w-3xl p-6 md:p-8">
      {done ? (
        <div className="space-y-4 text-center">
          <h2 className="text-2xl font-semibold text-lumina-foreground">Thank you</h2>
          <p className="text-sm leading-relaxed text-lumina-muted-foreground">
            We&apos;ve received your interest. Our partnerships team will reach out to you at{" "}
            <span className="font-medium text-lumina-foreground">{email}</span> shortly.
          </p>
          {kind === "guide" && <Btn onClick={onSeeFullGuide}>Create your guide account</Btn>}
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold text-lumina-foreground">{heading}</h2>
          <p className="text-sm leading-relaxed text-lumina-muted-foreground">
            Share a few details and our team will get in touch. No account is created yet.
          </p>
          {error && <StudentInlineError>{error}</StudentInlineError>}
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={needsOrg ? "Contact name" : "Your name"} required>
              <TInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </Field>
            <EmailOtpField
              label={needsOrg ? "Organisation email" : "Email"}
              value={email}
              onChange={setEmail}
              purpose="verify:partner-request"
              institutional={needsOrg}
              institutionalMessage={ORGANISATION_EMAIL_SHORT_MESSAGE}
              onVerified={setEmailToken}
              hint="We verify this so we can reach you"
            />
            <Field label="Mobile number">
              <TInput
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                maxLength={10}
                autoComplete="tel"
              />
            </Field>
            {needsOrg && (
              <Field
                label={kind === "learning" ? "Organisation / institute" : "Organisation"}
                required
              >
                <TInput value={org} onChange={(e) => setOrg(e.target.value)} />
              </Field>
            )}
            {needsOrg && (
              <Field label="Website">
                <TInput
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://"
                />
              </Field>
            )}
            <div className="md:col-span-2">
              <Field label="Message">
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  placeholder="Tell us what you'd like to offer on AARVETHU."
                />
              </Field>
            </div>
          </div>

          {/* Honeypot: hidden from humans, tempting to bots. Any value => server no-op. */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={trap}
            onChange={(e) => setTrap(e.target.value)}
            className="hidden"
          />

          <Btn full onClick={submit} disabled={request.isPending || !emailToken}>
            {request.isPending ? "Sending…" : "Send request"}
          </Btn>
          {kind === "guide" && (
            <button
              onClick={onSeeFullGuide}
              className="w-full text-center text-sm font-medium text-lumina-primary underline-offset-2 hover:underline"
            >
              Prefer to start now? Create your guide account →
            </button>
          )}
        </div>
      )}
    </StudentCard>
  );
}
