// features/college/tabs/startup.tsx — the college portal Startup editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TSelect } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function StartupTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [s, setS] = useState<Record<string, unknown>>(() => {
    const src = c.startup_flags as Record<string, unknown> | undefined;
    return src ? { ...src } : { available: 'not_provided' };
  });
  const keys = [
    ['incubation', 'Incubation centre'], ['lab', 'Innovation lab'], ['eCell', 'Entrepreneurship cell'],
    ['mentorship', 'Startup mentorship'], ['funding', 'Funding guidance'], ['hackathons', 'Hackathons'],
    ['programs', 'Innovation programs'], ['collaboration', 'Industry collaboration'],
  ] as [string, string][];
  return (
    <Card className="p-4 space-y-3">
      <Field label="Startup &amp; innovation support">
        <TSelect value={String(s.available || 'not_provided')} onChange={(e) => setS({ ...s, available: e.target.value })}>
          <option value="not_provided">Information Not Provided</option>
          <option value="available">Available</option>
          <option value="not_available">Not Available</option>
        </TSelect>
      </Field>
      {s.available === 'available' && (
        <div className="flex flex-wrap gap-3">
          {keys.map(([k, l]) => (
            <label key={k} className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={!!s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} /> {l}
            </label>
          ))}
        </div>
      )}
      <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'startup', data: s }, { onSuccess: () => notify('Saved.') })}>
        Save
      </Btn>
    </Card>
  );
}
