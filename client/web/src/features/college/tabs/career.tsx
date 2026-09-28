// features/college/tabs/career.tsx — the college portal Career editor tab.
'use client';
import { Card } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function CareerTab({ c }: { c: CollegeDetail }) {
  const updateSection = useUpdateSection();
  const s = useSectionDraft<Record<string, unknown>>(() => {
    const src = c.career_flags as Record<string, unknown> | undefined;
    return src ? { ...src } : {};
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  async function save() {
    await updateSection.mutateAsync({ section: 'career', data: s.value });
    s.markSaved();
  }
  const { inCard } = useSectionSaveAction('career', { dirty: s.dirty, pending: updateSection.isPending, error, save });
  const keys = [
    ['counselling', 'Career counselling'], ['higherStudies', 'Higher studies guidance'],
    ['examSupport', 'Competitive exam support'], ['internshipAssistance', 'Internship assistance'],
    ['industryProjects', 'Industry projects'], ['alumniNetwork', 'Alumni network'],
  ] as [string, string][];
  return (
    <Card className="p-4 space-y-3">
      <p className="text-sm font-bold">Career support</p>
      <div className="flex flex-wrap gap-3">
        {keys.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={!!s.value[k]} onChange={(e) => s.setValue({ ...s.value, [k]: e.target.checked })} /> {l}
          </label>
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={s.dirty} pending={updateSection.isPending} error={error} onSave={save} />}
    </Card>
  );
}
