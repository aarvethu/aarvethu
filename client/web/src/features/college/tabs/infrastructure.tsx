// features/college/tabs/infrastructure.tsx — the college portal Infrastructure
// editor tab.
'use client';
import { Card, Field, TInput } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const INFRA_KEYS = [
  ['library', 'Library'], ['hostel_boys', 'Boys hostel'], ['hostel_girls', 'Girls hostel'],
  ['cafeteria', 'Cafeteria'], ['sports', 'Sports'], ['gym', 'Gym'], ['auditorium', 'Auditorium'],
  ['medical', 'Medical'], ['transport', 'Transport'], ['wifi', 'Wi-Fi'],
  ['accessibility', 'Accessibility'], ['parking', 'Parking'],
] as [string, string][];

export function InfraTab({ c }: { c: CollegeDetail }) {
  const updateSection = useUpdateSection();
  const inf = c.infra || ({} as NonNullable<CollegeDetail['infra']>);
  const form = useSectionDraft<Record<string, unknown>>({
    campus_area: inf.campus_area || '',
    buildings: inf.buildings ?? '',
    classrooms: inf.classrooms ?? '',
    labs: inf.labs ?? '',
    library: !!inf.library, hostel_boys: !!inf.hostel_boys, hostel_girls: !!inf.hostel_girls,
    cafeteria: !!inf.cafeteria, sports: !!inf.sports, gym: !!inf.gym, auditorium: !!inf.auditorium,
    medical: !!inf.medical, transport: !!inf.transport, wifi: !!inf.wifi,
    accessibility: !!inf.accessibility, parking: !!inf.parking,
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  async function save() {
    await updateSection.mutateAsync({ section: 'infra', data: form.value });
    form.markSaved();
  }
  const { inCard } = useSectionSaveAction('infrastructure', { dirty: form.dirty, pending: updateSection.isPending, error, save });
  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Campus area" required><TInput required value={String(form.value.campus_area ?? '')} onChange={(e) => form.setValue({ ...form.value, campus_area: e.target.value })} /></Field>
        <Field label="Buildings"><TInput inputMode="numeric" value={String(form.value.buildings ?? '')} onChange={(e) => form.setValue({ ...form.value, buildings: e.target.value })} /></Field>
        <Field label="Classrooms"><TInput inputMode="numeric" value={String(form.value.classrooms ?? '')} onChange={(e) => form.setValue({ ...form.value, classrooms: e.target.value })} /></Field>
        <Field label="Labs"><TInput inputMode="numeric" value={String(form.value.labs ?? '')} onChange={(e) => form.setValue({ ...form.value, labs: e.target.value })} /></Field>
      </div>
      <p className="text-xs font-semibold" style={{ color: T.trust }}>Facilities available</p>
      <div className="flex flex-wrap gap-3">
        {INFRA_KEYS.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={!!form.value[k]} onChange={(e) => form.setValue({ ...form.value, [k]: e.target.checked })} /> {l}
          </label>
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={form.dirty} pending={updateSection.isPending} error={error} onSave={save} />}
    </Card>
  );
}
