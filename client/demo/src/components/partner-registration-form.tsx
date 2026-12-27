// partner-registration-form.tsx — the reusable college-partner registration
// form (single mutation path §3.5). Shared by /partner (general registration)
// and /partner/founding100 (the temporary "Founding 100+" campaign) so the two
// routes never duplicate validation or mutation logic.
//
// The page owns the surrounding header/hero + benefits strip; this component
// owns the 19-field form, its validation, the real register() mutation, the
// submit button and the post-registration redirect to the email-OTP sign-in
// (registration mints no session). The
// "Institution type" field is a single-select dropdown sourced from the
// admin-authored category taxonomy (GET /colleges/categories, migration 074);
// the selected category id is submitted as a one-element categoryIds array.
// No new API, no database table, no mock submission path — it calls the same
// POST /auth/register with role=college as /partner always has.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Btn, Card, Field, TInput, TSelect, SearchSelect, SectionHeader } from '@/components/ui';
import { EmailOtpField } from '@/components/email-otp-field';
import { C, T } from '@/lib/tokens';
import { INDIA_STATES, DISTRICTS_BY_STATE, PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import { isEmailShape } from '@/lib/email';
import { isInstitutionalEmail, INSTITUTIONAL_EMAIL_MESSAGE } from '@/lib/college-email';

/** Button label shown while submitting. Defaults to 'Register institution'. */
export function PartnerRegistrationForm({
  submitLabel = 'Register institution',
  initialLoginEmail,
  onSuccess,
}: {
  submitLabel?: string;
  initialLoginEmail?: string;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const { register } = useAuth();
  const { notify } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [consent, setConsent] = useState(false);
  // Admin-authored taxonomy (migration 074). The "Institution type" dropdown
  // reads the same 26 seeded names the old hardcoded list used; the stored
  // value is the category id (server derives institution_type as its mirror).
  const { data: categoryData } = useCollegeCategories();
  const categories = categoryData ?? [];

  const blank = {
    institutionType: '',
    ownership: '',
    name: '',
    shortName: '',
    establishedYear: '',
    website: '',
    officialEmail: '',
    officialPhone: '',
    repName: '',
    repDesignation: '',
    repEmail: '',
    repMobile: '',
    state: '',
    district: '',
    city: '',
    pin: '',
    address: '',
    loginEmail: initialLoginEmail || '',
  };
  const [form, setForm] = useState(blank);
  const set = (k: keyof typeof blank) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  // Proof-of-ownership tokens minted by the inline EmailOtpField.
  const [officialEmailToken, setOfficialEmailToken] = useState<string | null>(null);
  const [loginEmailToken, setLoginEmailToken] = useState<string | null>(null);
  const [repEmailToken, setRepEmailToken] = useState<string | null>(null);

  async function submit() {
    if (!consent) {
      notify('Please agree to the terms to continue.');
      return;
    }
    const errors: string[] = [];
    if (!form.institutionType) errors.push('Select an institution type.');
    if (!form.ownership) errors.push('Select an ownership type.');
    if (!form.name) errors.push('Institution name is required.');
    if (!isEmailShape(form.officialEmail)) errors.push('Enter a valid official email.');
    else if (!isInstitutionalEmail(form.officialEmail)) errors.push(INSTITUTIONAL_EMAIL_MESSAGE);
    if (!officialEmailToken) errors.push('Please verify the official email.');
    if (!form.repName) errors.push('Official representative name is required.');
    if (form.repEmail && !isEmailShape(form.repEmail)) errors.push('Enter a valid representative email.');
    if (form.repEmail && !repEmailToken) errors.push('Please verify the representative email.');
    if (!form.state || !form.city) errors.push('State and city are required.');
    if (!isEmailShape(form.loginEmail)) errors.push('Enter a valid login email for the college portal.');
    else if (!isInstitutionalEmail(form.loginEmail)) errors.push(INSTITUTIONAL_EMAIL_MESSAGE);
    if (!loginEmailToken) errors.push('Please verify the college portal login email.');
    if (errors.length) {
      notify(errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        email: form.loginEmail,
        name: form.name,
        role: 'college',
        consent,
        categoryIds: [form.institutionType],
        ownership: form.ownership,
        shortName: form.shortName,
        establishedYear: form.establishedYear ? Number(form.establishedYear) : undefined,
        website: form.website,
        officialEmail: form.officialEmail,
        officialPhone: form.officialPhone,
        repName: form.repName,
        repDesignation: form.repDesignation,
        repEmail: form.repEmail,
        repMobile: form.repMobile,
        state: form.state,
        district: form.district,
        city: form.city,
        pin: form.pin,
        address: form.address,
        emailVerificationToken: loginEmailToken || undefined,
        officialEmailVerificationToken: officialEmailToken || undefined,
        repEmailVerificationToken: repEmailToken || undefined,
      });
      notify('Institution registered — sign in with the one-time code we email you, then complete your profile to submit for verification.');
      onSuccess?.();
      // No session is minted by registration — send the partner to the OTP
      // sign-in with the login email prefilled.
      router.push(`/login?email=${encodeURIComponent(form.loginEmail)}&tab=college`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Registration failed.');
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Card className="p-5 md:p-6 space-y-4">
        <SectionHeader title="Institution details" />
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Institution type">
            <SearchSelect
              value={form.institutionType}
              disabled={categories.length === 0}
              placeholder={categories.length === 0 ? 'Loading…' : 'Select type'}
              options={categories.map((c) => {
                const id = c.id ?? c.slug ?? c.category;
                return { value: id, label: c.category };
              })}
              onChange={(v) => set('institutionType')(v)}
            />
          </Field>
          <Field label="Ownership">
            <TSelect value={form.ownership} onChange={(e) => set('ownership')(e.target.value)}>
              <option value="">Select ownership</option>
              {PARTNER_OWNERSHIP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </TSelect>
          </Field>
          <Field label="Institution name">
            <TInput value={form.name} onChange={(e) => set('name')(e.target.value)} />
          </Field>
          <Field label="Short name">
            <TInput value={form.shortName} onChange={(e) => set('shortName')(e.target.value)} />
          </Field>
          <Field label="Year established">
            <TInput
              value={form.establishedYear}
              onChange={(e) => set('establishedYear')(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </Field>
          <Field label="Official website">
            <TInput value={form.website} onChange={(e) => set('website')(e.target.value)} />
          </Field>
          <EmailOtpField
            label="Official email"
            value={form.officialEmail}
            onChange={set('officialEmail')}
            purpose="verify:college-official"
            institutional
            onVerified={setOfficialEmailToken}
          />
          <Field label="Official phone">
            <TInput value={form.officialPhone} onChange={(e) => set('officialPhone')(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card className="p-5 md:p-6 space-y-4">
        <SectionHeader title="Official representative" />
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Name">
            <TInput value={form.repName} onChange={(e) => set('repName')(e.target.value)} />
          </Field>
          <Field label="Designation">
            <TInput value={form.repDesignation} onChange={(e) => set('repDesignation')(e.target.value)} />
          </Field>
          <EmailOtpField
            label="Official email"
            value={form.repEmail}
            onChange={set('repEmail')}
            purpose="verify:college-rep"
            requireOtp={Boolean(form.repEmail.trim())}
            onVerified={setRepEmailToken}
            placeholder="rep@institution.edu"
          />
          <Field label="Official mobile">
            <TInput value={form.repMobile} onChange={(e) => set('repMobile')(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card className="p-5 md:p-6 space-y-4">
        <SectionHeader title="Location" />
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="State">
            <SearchSelect
              options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
              value={form.state}
              onChange={(v) => {
                set('state')(v);
                set('district')('');
                set('city')('');
              }}
              placeholder="Search state…"
            />
          </Field>
          <Field label="District">
            {DISTRICTS_BY_STATE[form.state] ? (
              <SearchSelect
                options={DISTRICTS_BY_STATE[form.state].map((d) => ({ value: d, label: d }))}
                value={form.district}
                onChange={(v) => {
                  set('district')(v);
                  set('city')('');
                }}
                placeholder="Search district…"
                disabled={!form.state}
                emptyText="No districts available yet."
              />
            ) : (
              <TInput
                value={form.district}
                disabled={!form.state}
                onChange={(e) => set('district')(e.target.value)}
                placeholder={form.state ? 'Type your district' : 'Select a state first'}
              />
            )}
          </Field>
          <Field label="City / Town">
            <TInput value={form.city} onChange={(e) => set('city')(e.target.value)} />
          </Field>
          <Field label="PIN code">
            <TInput value={form.pin} onChange={(e) => set('pin')(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </Field>
          <Field label="Full address">
            <TInput value={form.address} onChange={(e) => set('address')(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card className="p-5 md:p-6 space-y-4">
        <SectionHeader title="Set your College Portal login" />
        <div className="grid md:grid-cols-2 gap-3">
          <EmailOtpField
            label="Login email"
            value={form.loginEmail}
            onChange={set('loginEmail')}
            purpose="verify:college-login"
            institutional
            onVerified={setLoginEmailToken}
          />
        </div>
      </Card>

      <p className="text-xs" style={{ color: C.muted }}>
        Student details stay private and access-controlled. Student numbers are
        masked from institutions until consent.
      </p>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-1 py-1 text-xs" style={{ color: C.body }}>
        <span className="relative -ml-3 flex h-11 w-11 shrink-0 items-center justify-center">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none flex h-5 w-5 items-center justify-center rounded border text-[11px] font-bold leading-none text-white"
            style={{
              borderColor: consent ? T.action : C.border,
              backgroundColor: consent ? T.action : 'transparent',
            }}
          >
            {consent ? '✓' : ''}
          </span>
        </span>
        <span>
          I agree to AARVETHU&apos;s{' '}
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push('/terms');
            }}
            className="underline cursor-pointer"
            style={{ color: T.trust }}
          >
            Terms &amp; Conditions
          </span>{' '}
          and{' '}
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push('/refund-policy');
            }}
            className="underline cursor-pointer"
            style={{ color: T.trust }}
          >
            Refund Policy
          </span>
          , and confirm I am authorised to represent this institution.
        </span>
      </label>

      <div className="rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800">
        You&apos;ll sign in with a one-time code we email you.
      </div>

      <Btn className="w-full" onClick={submit} disabled={submitting || !consent}>
        {submitting ? 'Registering…' : submitLabel}
      </Btn>
    </div>
  );
}
