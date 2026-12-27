'use client';
// /partner — the public "Partner with us" hub (user-directed 2026-10-13).
//
// The page explains what AARVETHU is and why partners join, then offers four
// partner tracks through one deep-linkable tabbed section (?type=):
//   · college — the real PartnerRegistrationForm (POST /auth/register role=college)
//   · guide   — the real GuideRegistrationForm (POST /auth/register role=guide),
//     folded in from the retired /guide-register page (2026-10-18)
//   · learning / career — a lightweight interest form that POSTs to the
//     public /api/partner-requests intake (migration 080), triaged by the
//     Super Admin in the Partner Requests tab.
//
// The college and guide tracks create real accounts (single mutation path §3.5);
// the two lightweight tracks collect demand without creating accounts. A ?type=
// or ?loginEmail= deep link syncs the active tab and scrolls #partner-form into
// view (lib/partner-track.ts). All composition is the shared public block
// library (§6.1ar) + Lumina primitives.

import { Suspense, useCallback, useEffect, useState } from "react";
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
import { GuideRegistrationForm } from "@/components/guide-registration-form";
import { EmailOtpField } from "@/components/email-otp-field";
import { StudentCard } from "@/components/ui/student-card";
import { StudentInlineError } from "@/components/ui/student-feedback";
import { usePartnerRequest, type PartnerTrack } from "@/hooks/use-partner-request";
import {
  resolvePartnerTrack,
  shouldAutoScrollToPartnerForm,
} from "@/lib/partner-track";
import { isEmailShape } from "@/lib/email";
import {
  isInstitutionalEmail,
  ORGANISATION_EMAIL_MESSAGE,
  ORGANISATION_EMAIL_SHORT_MESSAGE,
} from "@/lib/college-email";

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
  const loginEmail = searchParams.get("loginEmail") ?? "";
  const [track, setTrack] = useState<PartnerTrack>(() => resolvePartnerTrack(raw));

  // Sync the active track whenever the URL param changes — a back/forward
  // navigation or a server redirect from the retired /guide-register must not
  // leave the previously-selected track active (useState's initial value only
  // runs once, which was the old deep-link bug).
  useEffect(() => {
    setTrack(resolvePartnerTrack(raw));
  }, [raw]);

  const scrollToForm = useCallback(() => {
    if (typeof window === "undefined") return;
    const el = document.getElementById("partner-form");
    if (!el) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    // Move focus to the form heading so keyboard/screen-reader users land with
    // the form, not mid-page. preventScroll keeps the smooth scroll above.
    document.getElementById("partner-form-heading")?.focus({ preventScroll: true });
  }, []);

  // A deep link (?type=…) or a post-registration handoff (?loginEmail=) intends
  // the form; scroll it into view after paint instead of stranding the visitor
  // at the hero.
  useEffect(() => {
    if (!shouldAutoScrollToPartnerForm(raw, loginEmail)) return;
    const raf = requestAnimationFrame(() => scrollToForm());
    return () => cancelAnimationFrame(raf);
    // Intentionally mount-only: later param changes are the user's own tab
    // clicks, which call scrollToForm directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToTrack = (t: PartnerTrack) => {
    setTrack(t);
    router.replace(`/partner?type=${t}`, { scroll: false });
    scrollToForm();
  };

  return (
    <>
      <div className="public-content">
        <EdHeading
          title="Partner with AARVETHU."
          lead="Colleges, guides, learning organisations and career partners. Choose the path that fits your work with students."
        >
          <div className="flex flex-wrap gap-3">
            <EdButton onClick={() => goToTrack("college")}>
              Register your college <I.ArrowR size={16} />
            </EdButton>
            <EdButton variant="ghost" onClick={() => router.push("/partner/apply")}>
              Full partner application <I.ArrowR size={16} />
            </EdButton>
            <EdButton variant="ghost" onClick={() => router.push("/partner/founding100")}>
              Founding 100+ <I.ArrowR size={16} />
            </EdButton>
          </div>
        </EdHeading>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.65fr_1.35fr] lg:gap-16">
            <div>
              <h2 className="font-display text-3xl font-bold">Where do you fit?</h2>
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
                            track === "guide"
                              ? "Verify your email and create your guide account right here — no separate page."
                              : "Submit your interest with a verified contact email. This request does not create an account.",
                        },
                        {
                          title: "Guide account",
                          description:
                            track === "guide"
                              ? "Sign in with a one-time code, then add your expertise and service details in your console."
                              : "Describe your organisation and the opportunities you would like to offer.",
                        },
                      ]
                }
              />
              <p className="mt-5 text-xs leading-relaxed text-ed-body">
                {track === "college"
                  ? "Paid sponsored placements remain labelled and do not change the AARVETHU Score."
                  : track === "guide"
                    ? "Creating a guide account is free. Your profile and listing are reviewed separately."
                    : "Interest is submitted for review; it does not guarantee a listing or partnership."}
              </p>
            </div>
          </div>
        </EdSection>
        <EdContainer>
          <div className="grid items-center gap-8 border-y border-ed-line py-7 md:grid-cols-[1fr_1fr]">
            <div>
              <h2 className="font-display text-2xl font-bold">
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
              <h2 id="partner-form-heading" tabIndex={-1} className="font-display text-3xl font-bold outline-none md:text-4xl">
                Tell us about you
              </h2>
              <p className="mt-3 text-ed-body">
                College and guide registration create an account. Learning and career tracks submit
                interest for review.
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
              ) : track === "guide" ? (
                <GuideRegistrationForm initialEmail={loginEmail} />
              ) : (
                <LightweightPartnerForm kind={track} />
              )}
            </div>
          </EdContainer>
        </section>
      </div>
    </>
  );
}

// LightweightPartnerForm collects organisation interest for the learning and
// career tracks only — those submit an inbound request and create no account
// (the guide track now owns a real account form, GuideRegistrationForm).
function LightweightPartnerForm({ kind }: { kind: "learning" | "career" }) {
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

  const heading = "Register your interest";

  const submit = () => {
    setError("");
    if (!name.trim()) return setError("Please enter your name.");
    if (!isEmailShape(email)) return setError("Please enter a valid email.");
    // Learning / career partners represent an organisation, so their contact
    // email must be on the organisation's own domain (user-directed 2026-10-16).
    if (!isInstitutionalEmail(email)) return setError(ORGANISATION_EMAIL_MESSAGE);
    if (!emailToken) return setError("Please verify your email before sending.");
    if (phone && !/^[6-9]\d{9}$/.test(phone))
      return setError("Enter a valid 10-digit mobile number.");
    if (!org.trim()) return setError("Please enter your organisation name.");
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
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold text-lumina-foreground">{heading}</h2>
          <p className="text-sm leading-relaxed text-lumina-muted-foreground">
            Share a few details and our team will get in touch. No account is created yet.
          </p>
          {error && <StudentInlineError>{error}</StudentInlineError>}
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Contact name" required>
              <TInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </Field>
            <EmailOtpField
              label="Organisation email"
              value={email}
              onChange={setEmail}
              purpose="verify:partner-request"
              institutional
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
            <Field label={kind === "learning" ? "Organisation / institute" : "Organisation"} required>
              <TInput value={org} onChange={(e) => setOrg(e.target.value)} />
            </Field>
            <Field label="Website">
              <TInput
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://"
              />
            </Field>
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
        </div>
      )}
    </StudentCard>
  );
}
