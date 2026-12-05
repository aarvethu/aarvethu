// /guide-register — minimal public guide onboarding (user-directed 2026-10-11).
// Reached only from the /login Guide tab when the email is not yet registered.
// Creates platform.users(role=guide) + a guide profile stub, then sends the
// guide to the email-OTP sign-in. Kept intentionally small (email + name);
// richer guide details are completed later from the console. There is no
// password — the guide signs in by emailed one-time code.

import { useState, useEffect } from "react";
import { useRouter } from "@/compat/next-navigation";
import Link from "@/compat/next-link";
import Image from "@/compat/next-image";
import { EdButton } from "@/components/editorial/kit";
import { Field, TInput } from "@/components/ui";
import { I } from "@/components/ui/icons";
import { useAuth } from "@/lib/auth-context";
import { ApiTransportError, RateLimitError } from "@/lib/api-client";
import logoUrl from "@/assets/logo.webp";
import loginImageUrl from "@/assets/login-illustration.jpg";
import { StudentInlineError } from "@/components/ui/student-feedback";
import { EmailOtpField } from "@/components/email-otp-field";
import { isEmailShape } from "@/lib/email";

function requestError(error: unknown, fallback: string): string {
  if (error instanceof ApiTransportError) {
    return error.kind === "timeout"
      ? "The service took too long to respond. Please try again."
      : "The service is unavailable. Check your connection and try again.";
  }
  if (error instanceof RateLimitError) {
    const seconds = Math.ceil((error.retryAfterMs || 0) / 1000);
    return seconds > 0
      ? `Too many requests — please wait ~${seconds}s and try again.`
      : "Too many requests — please wait a moment and try again.";
  }
  const msg = (error as { body?: { error?: string } })?.body?.error;
  return msg || fallback;
}

export default function GuideRegisterPage() {
  const router = useRouter();
  const { user, loading, register } = useAuth();
  const [email, setEmail] = useState("");
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const prefill = new URLSearchParams(window.location.search).get("loginEmail");
    if (prefill) setEmail(prefill);
  }, []);

  useEffect(() => {
    if (!loading && user) router.replace("/guide/dashboard");
  }, [loading, user, router]);

  if (!loading && user) return null;

  const submit = async () => {
    setError("");
    if (!isEmailShape(email)) return setError("Enter a valid email address.");
    if (!emailToken) return setError("Please verify your email before continuing.");
    if (!name.trim()) return setError("Enter your name.");
    if (!consent) return setError("Please accept the terms to continue.");
    setBusy(true);
    try {
      await register({
        role: "guide",
        email,
        name: name.trim(),
        consent,
        emailVerificationToken: emailToken,
      });
      // No session is minted by registration — send the guide to the OTP
      // sign-in with the email prefilled.
      router.replace(`/login?email=${encodeURIComponent(email)}&tab=guide`);
    } catch (e) {
      setError(requestError(e, "Registration failed"));
      setBusy(false);
    }
  };

  return (
    <div className="public-content min-h-screen bg-ed-cream text-ed-ink grid relative md:grid-cols-[1.1fr_0.9fr]">
      <div className="absolute top-5 left-5 z-10">
        <Image
          src={logoUrl}
          alt="AARVETHU"
          width={160}
          height={44}
          className="h-11 w-auto object-contain"
        />
      </div>

      <div className="flex items-center justify-center px-5 pt-28 pb-12 md:px-12">
        <div className="w-full max-w-md">
          <EdButton variant="ghost" onClick={() => router.push("/login")} className="mb-8 px-0">
            <I.ArrowL size={16} />
            Back to login
          </EdButton>
          <p className="mb-3 text-xs font-semibold uppercase text-ed-blue">Admissions guidance</p>
          <h1 className="font-display text-4xl font-bold leading-tight text-ed-ink">
            Become a guide
          </h1>
          <p className="text-sm leading-relaxed mt-4 mb-6 text-ed-body">
            Create your account with a verified email. Complete your guide details later in your
            console.
          </p>

          <div className="border-y border-ed-line py-4 text-xs text-ed-blue mb-6">
            You&apos;ll sign in with a one-time code we email you.
          </div>

          {error && (
            <StudentInlineError className="mb-3 text-center text-xs">{error}</StudentInlineError>
          )}

          <div className="space-y-4">
            <Field label="Full name">
              <TInput
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
              />
            </Field>
            <EmailOtpField
              label="Email"
              value={email}
              onChange={setEmail}
              purpose="verify:guide-register"
              onVerified={setEmailToken}
            />
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span className="min-w-0 leading-relaxed">
                I agree to the{" "}
                <Link
                  href="/terms"
                  className="font-medium text-ed-blue underline-offset-2 hover:underline"
                >
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link
                  href="/refund-policy"
                  className="font-medium text-ed-blue underline-offset-2 hover:underline"
                >
                  Refund Policy
                </Link>
                .
              </span>
            </label>
            <EdButton className="w-full" onClick={submit} disabled={busy || !emailToken}>
              {busy ? "Creating account…" : "Create guide account"}
            </EdButton>
          </div>
        </div>
      </div>

      <div className="relative hidden md:block border-l border-ed-line">
        <Image
          src={loginImageUrl}
          alt="Student with a laptop and verified phone"
          fill
          priority
          sizes="45vw"
          className="object-cover"
        />
      </div>
    </div>
  );
}
