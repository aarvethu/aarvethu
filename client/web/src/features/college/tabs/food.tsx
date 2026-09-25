// features/college/tabs/food.tsx — the college portal Food & mess editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TInput, TSelect } from '@/components/ui';
import { useSaveFoodMenu, useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'];
const FOOD_OPTIONS = ['Vegetarian', 'Non-Vegetarian', 'Egg', 'Jain', 'Regional options', 'Special dietary options'];

export function FoodTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const saveFoodMenu = useSaveFoodMenu();
  const updateSection = useUpdateSection();
  const [day, setDay] = useState('Monday');
  const [menu, setMenu] = useState<Record<string, string>>(() => {
    const row = (c.food?.menu || []).find((m) => m.day === 'Monday');
    return row ? { breakfast: row.breakfast || '', lunch: row.lunch || '', snacks: row.snacks || '', dinner: row.dinner || '' } : { breakfast: '', lunch: '', snacks: '', dinner: '' };
  });
  const [options, setOptions] = useState<string[]>(c.food?.options || []);

  function toggleOpt(o: string) {
    setOptions(options.includes(o) ? options.filter((x) => x !== o) : [...options, o]);
  }
  function saveDay() {
    saveFoodMenu.mutate({ day, data: menu as Record<string, unknown> }, { onSuccess: () => notify(`Save ${day} menu.`) });
  }

  return (
    <Card className="p-4 space-y-3">
      <Field label="Day">
        <TSelect value={day} onChange={(e) => setDay(e.target.value)}>
          {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
        </TSelect>
      </Field>
      <div className="grid md:grid-cols-2 gap-3">
        {MEALS.map((m) => (
          <Field key={m} label={m.charAt(0).toUpperCase() + m.slice(1)}>
            <TInput value={menu[m] || ''} onChange={(e) => setMenu({ ...menu, [m]: e.target.value })} />
          </Field>
        ))}
      </div>
      <p className="text-xs font-semibold" style={{ color: T.trust }}>Food options<span aria-hidden className="text-red-500"> *</span><span className="sr-only"> (required)</span></p>
      <div className="flex flex-wrap gap-3">
        {FOOD_OPTIONS.map((o) => (
          <label key={o} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={options.includes(o)} onChange={() => toggleOpt(o)} /> {o}
          </label>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Btn className="w-full !text-xs sm:w-auto" onClick={saveDay}>Save {day} menu</Btn>
        <Btn variant="ghost" className="w-full !text-xs sm:w-auto" onClick={() => updateSection.mutate({ section: 'food', data: { options } }, { onSuccess: () => notify('Saved.') })}>
          Save food options
        </Btn>
      </div>
    </Card>
  );
}
