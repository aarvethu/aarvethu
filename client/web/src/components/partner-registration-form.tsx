// partner-registration-form.tsx — the reusable college-partner registration
// form (single mutation path §3.5). Shared by /partner (general registration)
// and /partner/founding100 (the temporary "Founding 100+" campaign) so the two
// routes never duplicate validation or mutation logic.
//
// The page owns the surrounding header/hero + benefits strip; this component
// owns the 19-field form, its validation, the real register() mutation, the
// submit button and the success redirect to /college/onboarding. No new API,
// no database table, no mock submission path — it calls the same POST
// /auth/register with role=college as /partner always has.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Btn, Card, Field, TInput, TSelect, SearchSelect, SectionHeader } from '@/components/ui';
import { C, T } from '@/lib/tokens';
import { INDIA_STATES, DISTRICTS_BY_STATE, PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { useCollegeCategories } from '@/hooks/use-college-categories';

const EMAIL_RE = /^[^@]+@[^@]+\.[^@]+$/;
const PASSWORD_OK = (p: string) => p.length >= 8 && /[a-zA-Z]/.test(p) && /[0-9]/.test(p);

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
  // Admin-authored taxonomy (migration 074). A college must pick ≥1 category;
  // these are the primary/linked categories, not the old single free-text type.
  const { data: categoryData } = useCollegeCategories();
  const categories = categoryData ?? [];
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const toggleCategory = (id: string) =>
    setCategoryIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const blank = {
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
    loginPassword: '',
  };
  const [form, setForm] = useState(blank);
  const set = (k: keyof typeof blank) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (!consent) {
      notify('Please agree to the terms to continue.');
      return;
    }
    const errors: string[] = [];
    if (categoryIds.length === 0) errors.push('Pick at least one category.');
    if (categoryIds.length > 8) errors.push('Pick at most 8 categories.');
    if (!form.ownership) errors.push('Select an ownership type.');
    if (!form.name) errors.push('Institution name is required.');
    if (!EMAIL_RE.test(form.officialEmail)) errors.push('Enter a valid official email.');
    if (!form.repName) errors.push('Official representative name is required.');
    if (!form.state || !form.city) errors.push('State and city are required.');
    if (!EMAIL_RE.test(form.loginEmail)) errors.push('Enter a valid login email for the college portal.');
    if (!PASSWORD_OK(form.loginPassword)) errors.push('Portal password must be 8+ characters with a letter and a number.');
    if (errors.length) {
      notify(errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        email: form.loginEmail,
        password: form.loginPassword,
        name: form.name,
        role: 'college',
        consent,
        categoryIds,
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
      });
      notify('Institution registered — complete your profile to submit for verification.');
      onSuccess?.();
      router.push('/college/onboarding');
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
          <div className="md:col-span-2">
            <Field label="Categories (pick at least one)">
              {categories.length === 0 ? (
                <p className="text-xs" style={{ color: C.muted }}>
                  Categories are loading…
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {categories.map((c) => {
                    const id = c.id ?? c.slug ?? c.category;
                    const on = categoryIds.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleCategory(id)}
                        aria-pressed={on}
                        className="rounded-full px-3 py-1.5 text-xs font-semibold border transition"
                        style={{
                          background: on ? 'var(--lumina-primary, #0052CC)' : '#fff',
                          color: on ? '#fff' : 'var(--lumina-foreground, #0F172A)',
                          borderColor: on ? 'var(--lumina-primary, #0052CC)' : C.border,
                        }}
                      >
                        {c.category}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>
          </div>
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
          <Field label="Official email">
            <TInput value={form.officialEmail} onChange={(e) => set('officialEmail')(e.target.value)} />
          </Field>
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
          <Field label="Official email">
            <TInput value={form.repEmail} onChange={(e) => set('repEmail')(e.target.value)} />
          </Field>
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
          <Field label="Login email">
            <TInput value={form.loginEmail} onChange={(e) => set('loginEmail')(e.target.value)} />
          </Field>
          <Field label="Password">
            <TInput
              type="password"
              value={form.loginPassword}
              onChange={(e) => set('loginPassword')(e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <p className="text-xs" style={{ color: C.muted }}>
        Student details stay private and access-controlled. Student numbers are
        masked from institutions until consent.
      </p>

      <label className="flex items-start gap-2 text-xs" style={{ color: C.body }}>
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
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

      <Btn className="w-full" onClick={submit} disabled={submitting || !consent}>
        {submitting ? 'Registering…' : submitLabel}
      </Btn>
    </div>
  );
}
