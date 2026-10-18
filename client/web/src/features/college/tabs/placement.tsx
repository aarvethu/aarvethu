// features/college/tabs/placement.tsx — the college portal Placement editor tab.
'use client';
import { Card, Field, TInput } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import { fieldError, isRequired, missingRequired } from '../profile/required-fields';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function PlacementTab({ c }: { c: CollegeDetail }) {
  const updateSection = useUpdateSection();
  const p = useSectionDraft<Record<string, unknown>>(() => {
    const src = c.placement as Record<string, unknown> | undefined;
    return src ? { ...src } : {};
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  async function save() {
    await updateSection.mutateAsync({ section: 'placement', data: p.value });
    p.markSaved();
  }
  // The server gates this section on its schema-required fields (percentage,
  // avg_package) and numeric bounds. Placement completion is a separate custom
  // rule, so a card can read "Complete" while Save still needs these — gate the
  // button and show the reason here instead of surfacing a server 400.
  const missing = missingRequired('placement', p.value);
  const hasError = Object.keys(p.value).some((k) => fieldError('placement', k, p.value, true));
  const invalid = missing.length > 0 || hasError;
  const { inCard } = useSectionSaveAction('placement', { dirty: p.dirty, pending: updateSection.isPending, error, invalid, save });
  const stats = [
    ['percentage', 'Placement %'], ['avg_package', 'Average package (₹)'], ['median_package', 'Median package (₹)'],
    ['highest_package', 'Highest package (₹)'], ['lowest_package', 'Lowest package (₹)'],
    ['students_placed', 'Students placed'], ['year', 'Placement year'],
  ] as [string, string][];
  const training = [
    ['training_mock_interviews', 'Mock interviews'], ['training_resume_support', 'Resume support'],
    ['training_aptitude', 'Aptitude training'], ['training_soft_skills', 'Soft skills training'],
    ['training_industry_interaction', 'Industry interaction'],
  ] as [string, string][];
  const recruiters = Array.isArray(p.value.recruiters) ? (p.value.recruiters as string[]).join(', ') : '';

  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-3 gap-3">
        {stats.map(([k, l]) => (
          <Field key={k} label={l} required={isRequired('placement', k)} error={fieldError('placement', k, p.value, p.dirty)}>
            <TInput required={isRequired('placement', k)} inputMode={k === 'year' ? 'numeric' : 'decimal'} value={p.value[k] == null ? '' : String(p.value[k])} onChange={(e) => p.setValue({ ...p.value, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      <Field label="Recruiters (comma separated)">
        <TInput
          value={recruiters}
          onChange={(e) => p.setValue({ ...p.value, recruiters: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
        />
      </Field>
      <p className="text-xs font-semibold pt-2" style={{ color: T.trust }}>Placement training offered</p>
      <div className="flex flex-wrap gap-3">
        {training.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={!!p.value[k]} onChange={(e) => p.setValue({ ...p.value, [k]: e.target.checked })} /> {l}
          </label>
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={p.dirty} pending={updateSection.isPending} error={error} invalid={invalid} invalidMessage="Fill every required field (marked *) before saving." onSave={save} />}
    </Card>
  );
}
