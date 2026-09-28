// features/college/tabs/admission.tsx — the college portal Admission section
// editor tab (generic section editor used for the admission process fields).
'use client';
import { useRef } from 'react';
import { Card, Field, TInput } from '@/components/ui';
import { useToast } from '@/lib/toast-context';
import { useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import { FEE_LIMITS, isBlank, fieldError } from '../profile/required-fields';
import type { CollegeDetail } from '@/hooks/use-college-detail';

// Admission field metadata. FEE/INT inputs accept digits only; the server
// (normalizeSectionFields) and fieldError() enforce the same bounds.
const FIELDS: { key: string; label: string; kind: 'text' | 'fee' | 'int' }[] = [
  { key: 'eligibility', label: 'Eligibility', kind: 'text' },
  { key: 'entrance_exam', label: 'Entrance exam', kind: 'text' },
  { key: 'merit_criteria', label: 'Merit criteria', kind: 'text' },
  { key: 'cutoff', label: 'Cutoff', kind: 'text' },
  { key: 'counselling', label: 'Counselling', kind: 'text' },
  { key: 'required_documents', label: 'Required documents', kind: 'text' },
  { key: 'application_fee', label: 'Application fee', kind: 'fee' },
  { key: 'admission_fee', label: 'Admission fee', kind: 'fee' },
  { key: 'selection_process', label: 'Selection process', kind: 'text' },
  { key: 'interview', label: 'Interview', kind: 'text' },
  { key: 'deadline', label: 'Deadline', kind: 'text' },
  { key: 'refund_cancellation', label: 'Refund/cancellation policy', kind: 'text' },
  { key: 'admission_cancellation_days', label: 'Admission cancellation window (days)', kind: 'int' },
];

const NUMERIC_KEYS = new Set(['application_fee', 'admission_fee', 'admission_cancellation_days']);
const REQUIRED = new Set(['eligibility', 'required_documents']);

// Over-cap toast copy, verbatim (user-directed 2026-09-28).
const FEE_TOAST: Record<string, string> = {
  application_fee: 'Limit has been set for application fees to less than 750rs',
  admission_fee: 'Limit has been set for admission fees to less than 10000rs',
};

export function SectionEditorTab({ c, section, title }: { c: CollegeDetail; section: string; title: string }) {
  const updateSection = useUpdateSection();
  const { notify } = useToast();
  // Fires the over-cap toast once per episode (reset when back within the cap).
  const feeToastRef = useRef<Record<string, boolean>>({});
  const a = useSectionDraft<Record<string, string>>(() => {
    const src = c.admission as Record<string, unknown> | undefined;
    const out: Record<string, string> = {};
    if (src) {
      for (const k of Object.keys(src)) {
        const v = src[k];
        out[k] = v == null ? '' : String(v);
      }
    }
    return out;
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;

  function setField(key: string, raw: string, numeric: boolean) {
    const v = numeric ? raw.replace(/\D/g, '') : raw;
    a.setValue({ ...a.value, [key]: v });
    const toast = FEE_TOAST[key];
    if (toast) {
      const limit = FEE_LIMITS[key as keyof typeof FEE_LIMITS];
      const over = v !== '' && Number(v) > limit;
      if (over && !feeToastRef.current[key]) {
        notify(toast);
        feeToastRef.current[key] = true;
      } else if (!over) {
        feeToastRef.current[key] = false;
      }
    }
  }

  function buildPayload(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(a.value)) {
      out[k] = NUMERIC_KEYS.has(k) ? (v === '' ? null : Number(v)) : v;
    }
    return out;
  }

  async function save() {
    await updateSection.mutateAsync({ section, data: buildPayload() });
    a.markSaved();
  }

  const hasError = Object.keys(a.value).some((k) => fieldError('admission', k, a.value, true));
  const missingRequired = [...REQUIRED].some((k) => isBlank(a.value[k]));
  const invalid = hasError || missingRequired;
  const { inCard } = useSectionSaveAction(section, { dirty: a.dirty, pending: updateSection.isPending, error, invalid, save });

  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        {FIELDS.map(({ key, label, kind }) => {
          const numeric = kind === 'fee' || kind === 'int';
          return (
            <Field key={key} label={label} required={REQUIRED.has(key)} error={fieldError('admission', key, a.value, a.dirty)}>
              <TInput
                required={REQUIRED.has(key)}
                inputMode={numeric ? 'numeric' : undefined}
                value={a.value[key] || ''}
                onChange={(e) => setField(key, e.target.value, numeric)}
              />
            </Field>
          );
        })}
      </div>
      {!inCard && <SectionSaveFooter dirty={a.dirty} pending={updateSection.isPending} invalid={invalid} invalidMessage="Fill every required field and fix the highlighted limits before saving." error={error} onSave={save} />}
    </Card>
  );
}
