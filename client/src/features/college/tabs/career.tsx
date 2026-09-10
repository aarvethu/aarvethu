// features/college/tabs/career.tsx — the college portal Career editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function CareerTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [s, setS] = useState<Record<string, unknown>>(() => {
    const src = c.career_flags as Record<string, unknown> | undefined;
    return src ? { ...src } : {};
  });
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
            <input type="checkbox" checked={!!s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} /> {l}
          </label>
        ))}
      </div>
      <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'career', data: s }, { onSuccess: () => notify('Saved.') })}>
        Save
      </Btn>
    </Card>
  );
}
