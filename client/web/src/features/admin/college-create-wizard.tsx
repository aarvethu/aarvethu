'use client';

// features/admin/college-create-wizard.tsx — the full-profile "Add college"
// entry point for the Super-Admin console (user-directed 2026-10-20).
//
// Two phases, no new migration and no new RLS:
//   1. Identity + login: POST /admin/colleges (the existing provisioning path)
//      creates the draft college + linked platform.users row and returns the
//      one-time credentials.
//   2. Full profile: the wizard routes to ?tab=colleges&college=<id>&create=1,
//      where the already-shipped CollegeProfileEditorPage renders every edit
//      card (hero/basic/categories/legal/representative/location/bank/courses/
//      admission/placement/startup/infrastructure/hostel/scholarships) through
//      the same hooks and admin-scoped endpoints. This is composition only:
//      validation, audit, auth, rate limits and completion stay server-owned.
//
// Login email == official email in v1 (the single-email shortcut the plan
// permits). Staff-typed addresses stay blur-shape-only (Option A): the typist
// does not own the mailbox, so proof happens at the holder's first OTP login.

import { useState } from 'react';
import { Btn, Field, TInput, TSelect } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import { INDIA_STATES, PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import { emailError, isEmailShape } from '@/lib/email';
import { INSTITUTIONAL_EMAIL_MESSAGE, isInstitutionalEmail } from '@/lib/college-email';
import { CollegeCredentials, CreateCollegeInput, useCreateCollegeAccount } from './hooks';

export const EMPTY_CREATE_FORM: CreateCollegeInput = {
  name: '',
  short_name: '',
  established_year: undefined,
  website: '',
  category_ids: [],
  ownership: '',
  state: '',
  district: '',
  city: '',
  locality: '',
  pin: '',
  address: '',
  official_email: '',
  official_phone: '',
  alt_phone: '',
  rep_name: '',
  rep_designation: '',
  rep_email: '',
  rep_mobile: '',
};

// officialEmailIssue mirrors the Go collegeemail.IsFreeMail check pre-send,
// shape first. Staff-typed addresses remain blur-shape-only (Option A,
// user-directed 2026-10-13); the institutional policy still blocks an unknown
// free-mail college because the server refuses it authoritatively.
export function officialEmailIssue(value: string): string {
  if (!value.trim()) return 'Please enter a valid official email.';
  if (!isEmailShape(value)) return emailError(value) ?? 'Please enter a valid official email.';
  if (!isInstitutionalEmail(value)) return INSTITUTIONAL_EMAIL_MESSAGE;
  return '';
}

function pinIssue(value: string): string {
  if (!value.trim()) return '';
  return /^\d{6}$/.test(value.trim()) ? '' : 'PIN code must be 6 digits.';
}

function yearIssue(value: string): string {
  if (!value.trim()) return '';
  const year = Number(value);
  return Number.isInteger(year) && year >= 1800 && year <= new Date().getFullYear()
    ? ''
    : `Enter a year between 1800 and ${new Date().getFullYear()}.`;
}

export function CollegeCreateWizard({
  onCreated,
  onCancel,
}: {
  onCreated: (credentials: CollegeCredentials) => void;
  onCancel: () => void;
}) {
  const create = useCreateCollegeAccount();
  const { data: categoryData, isLoading: categoriesLoading } = useCollegeCategories();
  const categories = categoryData ?? [];
  const [form, setForm] = useState<CreateCollegeInput>(EMPTY_CREATE_FORM);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState('');

  const mark = (key: string) => setTouched((prev) => ({ ...prev, [key]: true }));
  const set = <K extends keyof CreateCollegeInput>(key: K, value: CreateCollegeInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const emailIssue = touched.official_email ? officialEmailIssue(form.official_email) : '';
  const repEmailIssue = touched.rep_email && form.rep_email ? emailError(form.rep_email) : '';
  const pinErr = touched.pin ? pinIssue(form.pin ?? '') : '';
  const yearErr = touched.established_year ? yearIssue(String(form.established_year ?? '')) : '';

  const categoriesValid = form.category_ids.length >= 1 && form.category_ids.length <= 8;
  const canSubmit =
    form.name.trim().length > 0 &&
    categoriesValid &&
    form.ownership.trim().length > 0 &&
    form.state.trim().length > 0 &&
    form.city.trim().length > 0 &&
    form.rep_name.trim().length > 0 &&
    !officialEmailIssue(form.official_email) &&
    !repEmailIssue &&
    !pinErr &&
    !yearErr;

  function toggleCategory(id: string) {
    const on = form.category_ids.includes(id);
    if (!on && form.category_ids.length >= 8) return;
    set('category_ids', on ? form.category_ids.filter((value) => value !== id) : [...form.category_ids, id]);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched({ official_email: true, rep_email: true, pin: true, established_year: true });
    const issue = officialEmailIssue(form.official_email);
    if (issue) {
      setFormError(issue);
      return;
    }
    if (form.rep_email && !isEmailShape(form.rep_email)) {
      setFormError('Please enter a valid representative email.');
      return;
    }
    if (!categoriesValid) {
      setFormError('Pick between 1 and 8 categories.');
      return;
    }
    if (!canSubmit) {
      setFormError('Fill every required field (marked *) before continuing.');
      return;
    }
    setFormError('');
    const payload: CreateCollegeInput = {
      ...form,
      name: form.name.trim(),
      official_email: form.official_email.trim().toLowerCase(),
      rep_email: form.rep_email?.trim() || undefined,
      rep_mobile: form.rep_mobile?.trim() || undefined,
      established_year: form.established_year ? Number(form.established_year) : undefined,
    };
    create.mutate(payload, { onSuccess: onCreated });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-lumina-foreground">Add college — full profile</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Step 1 of 2 · identity + login. The next step opens all 14 profile cards — including the description, students count and social links in <b>Basic information</b> — each with its own one <b>Save changes</b>. Logo, cover and gallery upload in <b>Hero &amp; gallery</b> once the draft account exists.
          </p>
        </div>
        <Btn variant="outline" onClick={onCancel}>← Back to colleges</Btn>
      </div>

      <StudentCard className="p-5 sm:p-6">
        <form className="space-y-5" onSubmit={submit} noValidate>
          <div className="rounded-2xl border border-lumina-border bg-lumina-muted/50 px-4 py-3 text-xs text-lumina-muted-foreground">
            The official email is also the college&apos;s login email. It signs in at <b>/login → Continue as partner → College Partner</b> with an emailed OTP. Save the one-time password shown after creation as a fallback.
          </div>

          {formError ? <StudentInlineError>{formError}</StudentInlineError> : null}
          {create.error ? <StudentInlineError>{create.error instanceof Error ? create.error.message : 'Unable to create the account.'}</StudentInlineError> : null}

          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-lumina-foreground">Institution</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Institution name" required>
                <TInput required value={form.name} onChange={(event) => set('name', event.target.value)} />
              </Field>
              <Field label="Short name">
                <TInput value={form.short_name ?? ''} onChange={(event) => set('short_name', event.target.value)} />
              </Field>
              <Field label="Established year" error={yearErr || undefined}>
                <TInput inputMode="numeric" value={String(form.established_year ?? '')} onChange={(event) => set('established_year', event.target.value.replace(/\D/g, ''))} onBlur={() => mark('established_year')} />
              </Field>
              <Field label="Website">
                <TInput type="url" placeholder="https://" value={form.website ?? ''} onChange={(event) => set('website', event.target.value)} />
              </Field>
              <Field label="Ownership" required>
                <TSelect required value={form.ownership} onChange={(event) => set('ownership', event.target.value)}>
                  <option value="">Select ownership</option>
                  {PARTNER_OWNERSHIP_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}
                </TSelect>
              </Field>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-lumina-foreground">Categories</h3>
            <p className="mb-2 text-xs text-lumina-muted-foreground">Pick 1–8. The same platform taxonomy students filter by.</p>
            {categoriesLoading ? <p className="text-sm text-lumina-muted-foreground">Loading categories…</p> : (
              <div className="flex flex-wrap gap-2">
                {categories.map((category) => {
                  const id = category.id ?? category.slug ?? category.category;
                  const on = form.category_ids.includes(id);
                  const disabled = !on && form.category_ids.length >= 8;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      disabled={disabled}
                      onClick={() => toggleCategory(id)}
                      className="min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40"
                      style={{
                        background: on ? 'var(--lumina-primary, #0052CC)' : '#fff',
                        color: on ? '#fff' : 'var(--lumina-foreground, #0F172A)',
                        borderColor: on ? 'var(--lumina-primary, #0052CC)' : 'var(--lumina-border, #E5E7EB)',
                      }}
                    >
                      {category.category}
                    </button>
                  );
                })}
              </div>
            )}
            {touched.categories && !categoriesValid ? <p className="mt-2 text-xs text-red-600">Pick between 1 and 8 categories.</p> : null}
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-lumina-foreground">Official contact</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Official / login email" required error={emailIssue || undefined}>
                <TInput
                  required
                  type="email"
                  value={form.official_email}
                  onChange={(event) => set('official_email', event.target.value)}
                  onBlur={() => mark('official_email')}
                />
              </Field>
              <Field label="Official phone">
                <TInput inputMode="tel" value={form.official_phone ?? ''} onChange={(event) => set('official_phone', event.target.value)} />
              </Field>
              <Field label="Alternate phone">
                <TInput inputMode="tel" value={form.alt_phone ?? ''} onChange={(event) => set('alt_phone', event.target.value)} />
              </Field>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-lumina-foreground">Location</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="State" required>
                <TSelect required value={form.state} onChange={(event) => set('state', event.target.value)}>
                  <option value="">Select state</option>
                  {INDIA_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
                </TSelect>
              </Field>
              <Field label="District">
                <TInput value={form.district ?? ''} onChange={(event) => set('district', event.target.value)} />
              </Field>
              <Field label="City" required>
                <TInput required value={form.city} onChange={(event) => set('city', event.target.value)} />
              </Field>
              <Field label="Locality">
                <TInput value={form.locality ?? ''} onChange={(event) => set('locality', event.target.value)} />
              </Field>
              <Field label="PIN code" error={pinErr || undefined}>
                <TInput inputMode="numeric" maxLength={6} value={form.pin ?? ''} onChange={(event) => set('pin', event.target.value.replace(/\D/g, ''))} onBlur={() => mark('pin')} />
              </Field>
              <Field label="Address">
                <TInput value={form.address ?? ''} onChange={(event) => set('address', event.target.value)} />
              </Field>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-lumina-foreground">Official representative</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Representative name" required>
                <TInput required value={form.rep_name} onChange={(event) => set('rep_name', event.target.value)} />
              </Field>
              <Field label="Designation">
                <TInput value={form.rep_designation ?? ''} onChange={(event) => set('rep_designation', event.target.value)} />
              </Field>
              <Field label="Representative email" error={repEmailIssue || undefined}>
                <TInput type="email" value={form.rep_email ?? ''} onChange={(event) => set('rep_email', event.target.value)} onBlur={() => mark('rep_email')} />
              </Field>
              <Field label="Representative mobile">
                <TInput inputMode="tel" value={form.rep_mobile ?? ''} onChange={(event) => set('rep_mobile', event.target.value)} />
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-lumina-border pt-4">
            <Btn type="button" variant="outline" disabled={create.isPending} onClick={onCancel}>Cancel</Btn>
            <Btn type="submit" tone="trust" disabled={!canSubmit || create.isPending}>
              {create.isPending ? 'Creating draft…' : 'Create draft & continue →'}
            </Btn>
          </div>
        </form>
      </StudentCard>
    </div>
  );
}
