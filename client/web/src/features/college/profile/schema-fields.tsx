// features/college/profile/schema-fields.tsx — the schema-driven profile
// renderer (Phase 5, AGENTS §3.8e). It reads the Super-Admin-authored
// definition from GET /profile-schema and renders a section's fields for both
// edit (SchemaFieldsPanel) and read (SchemaTiles) modes, so an admin edit to a
// field's label/required/type/bounds is visible in the college console without
// a client release.
//
// Scope (recorded): the field-backed sections whose schema fully covers their
// columns — legal, representative, bank, admission, infrastructure. Sections
// with unmodelled array/composite state (courses, recruiters, hostel room
// types, the weekly food menu, flags, gallery, scholarships) keep their
// bespoke panels. Saves ride the same single path as before (§3.5):
// PATCH /college/{section}, or PATCH /college/profile for basic/location.
'use client';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Field, TInput } from '@/components/ui';
import { StudentBadge } from '@/components/ui/student-feedback';
import { EmailOtpField } from '@/components/email-otp-field';
import { INVALID_EMAIL_MESSAGE, isEmailShape } from '@/lib/email';
import { api } from '@/lib/api-client';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from './section-save';
import { useUpdateProfile, useUpdateSection } from '@/features/college/hooks';

export interface ProfileField {
  id: string;
  section_key: string;
  key: string;
  label: string;
  input_type: 'text' | 'textarea' | 'number' | 'email' | 'url' | 'tel' | 'year' | 'date' | 'select' | 'checkbox';
  required: boolean;
  completion: boolean;
  has_min: boolean;
  min_value?: number;
  has_max: boolean;
  max_value?: number;
  max_length?: number;
  placeholder: string;
  help_text: string;
  options?: string[];
  source: 'column' | 'custom';
  source_column?: string;
  active: boolean;
  sort_order: number;
}

export interface ProfileSection {
  id: string;
  key: string;
  title: string;
  subtitle: string;
  active: boolean;
  sort_order: number;
}

export interface ProfileSchema {
  sections: ProfileSection[];
  fields: ProfileField[];
}

export function useProfileSchema() {
  return useQuery<ProfileSchema>({
    queryKey: ['profile-schema'],
    queryFn: () => api<ProfileSchema>('/profile-schema'),
    staleTime: 5 * 60_000,
  });
}

export function fieldsFor(schema: ProfileSchema | undefined, sectionKey: string): ProfileField[] {
  if (!schema) return [];
  return schema.fields
    .filter((field) => field.section_key === sectionKey && field.active)
    .sort((a, b) => a.sort_order - b.sort_order);
}

// The API section slug differs from the schema key only for infrastructure.
const API_SECTION: Record<string, string> = { infrastructure: 'infra' };

// sectionObject projects the live CollegeDetail onto a section's flat value bag.
function sectionObject(sectionKey: string, college: CollegeDetail): Record<string, unknown> {
  switch (sectionKey) {
    case 'legal':
      return (college.legal ?? {}) as unknown as Record<string, unknown>;
    case 'representative':
      return (college.representative ?? {}) as unknown as Record<string, unknown>;
    case 'bank':
      return (college.bank_details ?? {}) as unknown as Record<string, unknown>;
    case 'admission':
      return (college.admission ?? {}) as unknown as Record<string, unknown>;
    case 'placement':
      return (college.placement ?? {}) as unknown as Record<string, unknown>;
    case 'infrastructure':
      return (college.infra ?? {}) as unknown as Record<string, unknown>;
    case 'hostel':
      return (college.hostel ?? {}) as unknown as Record<string, unknown>;
    case 'food':
      return (college.food ?? {}) as unknown as Record<string, unknown>;
    default:
      return college as unknown as Record<string, unknown>;
  }
}

function sourceKey(field: ProfileField): string {
  return field.source === 'column' ? field.source_column || field.key : field.key;
}

function isBlank(value: unknown): boolean {
  return value == null || String(value).trim() === '';
}

// fieldError mirrors the server's schemaSectionRules checks: required, numeric
// bounds, and max length. Present-only, so a blank optional field is quiet.
function fieldError(field: ProfileField, value: unknown, show: boolean): string | undefined {
  if (!show) return undefined;
  const blank = isBlank(value);
  if (field.required && blank) return 'Required';
  if (blank) return undefined;
  if (field.input_type === 'email' && !isEmailShape(String(value))) return INVALID_EMAIL_MESSAGE;
  if (field.input_type === 'number' || field.input_type === 'year') {
    const n = Number(value);
    if (!Number.isFinite(n)) return 'Enter a number.';
    if (field.has_min && field.min_value != null && n < field.min_value) {
      return `Must be at least ${field.min_value}.`;
    }
    if (field.has_max && field.max_value != null && n > field.max_value) {
      return `Must be at most ${field.max_value.toLocaleString('en-IN')}.`;
    }
  }
  if (field.max_length && String(value).length > field.max_length) {
    return `Must be ${field.max_length} characters or fewer.`;
  }
  return undefined;
}

function formatValue(field: ProfileField, value: unknown): React.ReactNode {
  if (field.input_type === 'checkbox') return value === true ? 'Yes' : 'No';
  if (isBlank(value)) return '—';
  if (typeof value === 'number' || /fee|package|amount|deposit/i.test(field.key)) {
    const n = Number(value);
    if (Number.isFinite(n)) {
      return /fee|package|amount|deposit/i.test(field.key)
        ? `₹${n.toLocaleString('en-IN')}`
        : n.toLocaleString('en-IN');
    }
  }
  return String(value);
}

function SchemaLoading() {
  return <p className="text-sm text-lumina-muted-foreground">Loading fields…</p>;
}

// SchemaTiles is the read-mode render of a section, matching the TileGrid
// styling used by the console (AGENTS §3.8).
export function SchemaTiles({ section, college }: { section: string; college: CollegeDetail }) {
  const { data: schema, isLoading } = useProfileSchema();
  const fields = fieldsFor(schema, section);
  const obj = sectionObject(section, college);
  if (isLoading) return <SchemaLoading />;
  if (!fields.length) return <p className="text-sm text-lumina-muted-foreground">No fields defined yet.</p>;
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((field) => (
        <div key={field.key} className="rounded-2xl bg-lumina-muted/60 p-4">
          <dt className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{field.label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold text-lumina-foreground">
            {field.input_type === 'checkbox' ? (
              <StudentBadge variant={obj[sourceKey(field)] === true ? 'success' : 'info'}>
                {formatValue(field, obj[sourceKey(field)])}
              </StudentBadge>
            ) : (
              formatValue(field, obj[sourceKey(field)])
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// SchemaFieldsPanel is the edit-mode render of a section. One save rides the
// card's SectionSaveFooter (AGENTS §3.8d); this panel never draws its own
// button while embedded in a card.
export function SchemaFieldsPanel({ section, college }: { section: string; college: CollegeDetail }) {
  const { data: schema, isLoading } = useProfileSchema();
  const fields = fieldsFor(schema, section);
  const apiSection = API_SECTION[section] ?? section;
  const usesProfile = section === 'basic' || section === 'location';
  const updateSection = useUpdateSection();
  const updateProfile = useUpdateProfile();
  const mutation = usesProfile ? updateProfile : updateSection;

  const initial = useMemo(() => {
    const obj = sectionObject(section, college);
    const out: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = obj[sourceKey(field)];
      out[field.key] = field.input_type === 'checkbox' ? raw === true : raw == null ? '' : String(raw);
    }
    return out;
  }, [fields, college, section]);

  const draft = useSectionDraft<Record<string, unknown>>(initial);
  // Per-field proof-only OTP tokens for changed email fields (user-directed
  // 2026-10-13). The server verifies each changed address against its token.
  const [emailTokens, setEmailTokens] = useState<Record<string, string | null>>({});
  const emailChanged = (field: ProfileField): boolean =>
    field.input_type === 'email' &&
    String(draft.value[field.key] ?? '').trim().toLowerCase() !==
      String(initial[field.key] ?? '').trim().toLowerCase();
  const error = mutation.error
    ? mutation.error instanceof Error
      ? mutation.error.message
      : 'Could not save.'
    : null;
  const show = draft.dirty;
  const invalid =
    fields.some((field) => fieldError(field, draft.value[field.key], show)) ||
    fields.some((field) => emailChanged(field) && !emailTokens[field.key]);

  async function save() {
    const payload: Record<string, unknown> = {};
    const tokens: Record<string, string> = {};
    for (const field of fields) {
      if (emailChanged(field) && emailTokens[field.key]) {
        tokens[field.key] = emailTokens[field.key] as string;
      }
      const value = draft.value[field.key];
      if (field.input_type === 'checkbox') {
        payload[field.key] = value === true;
      } else if (field.input_type === 'number' || field.input_type === 'year') {
        const text = String(value ?? '').trim();
        payload[field.key] = text === '' ? null : Number(text);
      } else {
        payload[field.key] = value ?? '';
      }
    }
    if (Object.keys(tokens).length > 0) payload.emailVerificationTokens = tokens;
    if (usesProfile) {
      await updateProfile.mutateAsync(payload);
    } else {
      await updateSection.mutateAsync({ section: apiSection, data: payload });
    }
    draft.markSaved();
  }

  const { inCard } = useSectionSaveAction(section, {
    dirty: draft.dirty,
    pending: mutation.isPending,
    error,
    invalid,
    save,
  });

  if (isLoading || !fields.length) return <SchemaLoading />;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        {fields.map((field) => {
          const value = draft.value[field.key];
          const numeric = field.input_type === 'number' || field.input_type === 'year';
          const textarea = field.input_type === 'textarea';
          const checkbox = field.input_type === 'checkbox';
          const err = fieldError(field, value, show);
          if (checkbox) {
            return (
              <label key={field.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={value === true}
                  onChange={(event) => draft.setValue({ ...draft.value, [field.key]: event.target.checked })}
                />
                {field.label}
              </label>
            );
          }
          if (field.input_type === 'email') {
            return (
              <EmailOtpField
                key={field.key}
                label={field.label}
                value={String(value ?? '')}
                onChange={(v) => draft.setValue({ ...draft.value, [field.key]: v })}
                purpose="verify:college-profile-edit"
                requireOtp={emailChanged(field)}
                institutional={emailChanged(field) && !(section === 'representative' && field.key === 'email')}
                required={field.required}
                onVerified={(token) => setEmailTokens((prev) => ({ ...prev, [field.key]: token }))}
                compact
              />
            );
          }
          return (
            <Field key={field.key} label={field.label} required={field.required} error={err}>
              {textarea ? (
                <textarea
                  value={String(value ?? '')}
                  maxLength={field.max_length}
                  placeholder={field.placeholder}
                  onChange={(event) => draft.setValue({ ...draft.value, [field.key]: event.target.value })}
                  className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  rows={4}
                />
              ) : (
                <TInput
                  required={field.required}
                  type={numeric ? 'text' : field.input_type === 'select' ? 'text' : field.input_type}
                  inputMode={numeric ? 'numeric' : undefined}
                  maxLength={field.max_length}
                  placeholder={field.placeholder}
                  value={String(value ?? '')}
                  onChange={(event) => {
                    const raw = numeric ? event.target.value.replace(/\D/g, '') : event.target.value;
                    draft.setValue({ ...draft.value, [field.key]: raw });
                  }}
                />
              )}
            </Field>
          );
        })}
      </div>
      {!inCard && (
        <SectionSaveFooter
          dirty={draft.dirty}
          pending={mutation.isPending}
          error={error}
          invalid={invalid}
          invalidMessage="Fill every required field (marked *) before saving."
          onSave={save}
        />
      )}
    </div>
  );
}
