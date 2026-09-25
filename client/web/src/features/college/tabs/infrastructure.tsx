// features/college/tabs/infrastructure.tsx — the college portal Infrastructure
// editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TInput } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const INFRA_KEYS = [
  ['library', 'Library'], ['hostel_boys', 'Boys hostel'], ['hostel_girls', 'Girls hostel'],
  ['cafeteria', 'Cafeteria'], ['sports', 'Sports'], ['gym', 'Gym'], ['auditorium', 'Auditorium'],
  ['medical', 'Medical'], ['transport', 'Transport'], ['wifi', 'Wi-Fi'],
  ['accessibility', 'Accessibility'], ['parking', 'Parking'],
] as [string, string][];

export function InfraTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const inf = c.infra || ({} as NonNullable<CollegeDetail['infra']>);
  const [form, setForm] = useState<Record<string, unknown>>({
    campus_area: inf.campus_area || '',
    buildings: inf.buildings ?? '',
    classrooms: inf.classrooms ?? '',
    labs: inf.labs ?? '',
    library: !!inf.library, hostel_boys: !!inf.hostel_boys, hostel_girls: !!inf.hostel_girls,
    cafeteria: !!inf.cafeteria, sports: !!inf.sports, gym: !!inf.gym, auditorium: !!inf.auditorium,
    medical: !!inf.medical, transport: !!inf.transport, wifi: !!inf.wifi,
    accessibility: !!inf.accessibility, parking: !!inf.parking,
  });
  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Campus area" required><TInput required value={String(form.campus_area ?? '')} onChange={(e) => setForm({ ...form, campus_area: e.target.value })} /></Field>
        <Field label="Buildings"><TInput inputMode="numeric" value={String(form.buildings ?? '')} onChange={(e) => setForm({ ...form, buildings: e.target.value })} /></Field>
        <Field label="Classrooms"><TInput inputMode="numeric" value={String(form.classrooms ?? '')} onChange={(e) => setForm({ ...form, classrooms: e.target.value })} /></Field>
        <Field label="Labs"><TInput inputMode="numeric" value={String(form.labs ?? '')} onChange={(e) => setForm({ ...form, labs: e.target.value })} /></Field>
      </div>
      <p className="text-xs font-semibold" style={{ color: T.trust }}>Facilities available</p>
      <div className="flex flex-wrap gap-3">
        {INFRA_KEYS.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={!!form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} /> {l}
          </label>
        ))}
      </div>
      <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'infra', data: form }, { onSuccess: () => notify('Saved.') })}>
        Save infrastructure
      </Btn>
    </Card>
  );
}
