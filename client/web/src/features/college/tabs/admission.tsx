// features/college/tabs/admission.tsx — the college portal Admission section
// editor tab (generic section editor used for the admission process fields).
'use client';
import { Card, Field, TInput } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function SectionEditorTab({ c, section, title }: { c: CollegeDetail; section: string; title: string }) {
  const updateSection = useUpdateSection();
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
  async function save() {
    await updateSection.mutateAsync({ section, data: a.value as Record<string, unknown> });
    a.markSaved();
  }
  const { inCard } = useSectionSaveAction(section, { dirty: a.dirty, pending: updateSection.isPending, error, save });
  const REQUIRED = new Set(['eligibility', 'required_documents']);
  const admissionFields = [
    ['eligibility', 'Eligibility'], ['entrance_exam', 'Entrance exam'], ['merit_criteria', 'Merit criteria'],
    ['cutoff', 'Cutoff'], ['counselling', 'Counselling'], ['required_documents', 'Required documents'],
    ['application_fee', 'Application fee'], ['selection_process', 'Selection process'], ['interview', 'Interview'],
    ['deadline', 'Deadline'], ['refund_cancellation', 'Refund/cancellation policy'],
    ['admission_cancellation_days', 'Admission cancellation window (days)'],
  ] as [string, string][];

  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        {admissionFields.map(([k, l]) => (
          <Field key={k} label={l} required={REQUIRED.has(k)}>
            <TInput required={REQUIRED.has(k)} inputMode={k === 'application_fee' || k === 'admission_cancellation_days' ? 'numeric' : undefined} value={a.value[k] || ''} onChange={(e) => a.setValue({ ...a.value, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={a.dirty} pending={updateSection.isPending} error={error} onSave={save} />}
    </Card>
  );
}
