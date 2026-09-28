// features/college/tabs/startup.tsx — the college portal Startup editor tab.
'use client';
import { Card, Field, TSelect } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function StartupTab({ c }: { c: CollegeDetail }) {
  const updateSection = useUpdateSection();
  const s = useSectionDraft<Record<string, unknown>>(() => {
    const src = c.startup_flags as Record<string, unknown> | undefined;
    return src ? { ...src } : { available: 'not_provided' };
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  async function save() {
    await updateSection.mutateAsync({ section: 'startup', data: s.value });
    s.markSaved();
  }
  const { inCard } = useSectionSaveAction('startup', { dirty: s.dirty, pending: updateSection.isPending, error, save });
  const keys = [
    ['incubation', 'Incubation centre'], ['lab', 'Innovation lab'], ['eCell', 'Entrepreneurship cell'],
    ['mentorship', 'Startup mentorship'], ['funding', 'Funding guidance'], ['hackathons', 'Hackathons'],
    ['programs', 'Innovation programs'], ['collaboration', 'Industry collaboration'],
  ] as [string, string][];
  return (
    <Card className="p-4 space-y-3">
      <Field label="Startup &amp; innovation support">
        <TSelect value={String(s.value.available || 'not_provided')} onChange={(e) => s.setValue({ ...s.value, available: e.target.value })}>
          <option value="not_provided">Information Not Provided</option>
          <option value="available">Available</option>
          <option value="not_available">Not Available</option>
        </TSelect>
      </Field>
      {s.value.available === 'available' && (
        <div className="flex flex-wrap gap-3">
          {keys.map(([k, l]) => (
            <label key={k} className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={!!s.value[k]} onChange={(e) => s.setValue({ ...s.value, [k]: e.target.checked })} /> {l}
            </label>
          ))}
        </div>
      )}
      {!inCard && <SectionSaveFooter dirty={s.dirty} pending={updateSection.isPending} error={error} onSave={save} />}
    </Card>
  );
}
