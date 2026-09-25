// features/college/tabs/placement.tsx — the college portal Placement editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TInput } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function PlacementTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [p, setP] = useState<Record<string, unknown>>(() => {
    const src = c.placement as Record<string, unknown> | undefined;
    return src ? { ...src } : {};
  });
  const REQUIRED = new Set(['percentage', 'avg_package']);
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
  const recruiters = Array.isArray(p.recruiters) ? (p.recruiters as string[]).join(', ') : '';

  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-3 gap-3">
        {stats.map(([k, l]) => (
          <Field key={k} label={l} required={REQUIRED.has(k)}>
            <TInput required={REQUIRED.has(k)} inputMode={k === 'year' ? 'numeric' : 'decimal'} value={p[k] == null ? '' : String(p[k])} onChange={(e) => setP({ ...p, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      <Field label="Recruiters (comma separated)">
        <TInput
          value={recruiters}
          onChange={(e) => setP({ ...p, recruiters: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
        />
      </Field>
      <p className="text-xs font-semibold pt-2" style={{ color: T.trust }}>Placement training offered</p>
      <div className="flex flex-wrap gap-3">
        {training.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={!!p[k]} onChange={(e) => setP({ ...p, [k]: e.target.checked })} /> {l}
          </label>
        ))}
      </div>
      <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'placement', data: p }, { onSuccess: () => notify('Saved.') })}>
        Save placement data
      </Btn>
    </Card>
  );
}
