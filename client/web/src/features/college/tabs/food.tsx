// features/college/tabs/food.tsx — the college portal Food & mess editor tab.
//
// Per-day draft (user-directed 2026-09-28, §6.1ai): the weekly menu is held as
// a Record<day, meals> initialised from every real menu row, so switching the
// Day select preserves edits instead of resetting the fields (the old form
// always seeded from Monday and silently wrote Monday's text into whichever day
// you saved). The card-level Save changes PUTs only the dirty days plus one
// PATCH /college/food for options, in one Promise.all.
'use client';
import { useState } from 'react';
import { Card, Field, TInput, TSelect } from '@/components/ui';
import { useSaveFoodMenu, useUpdateSection } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'];
const FOOD_OPTIONS = ['Vegetarian', 'Non-Vegetarian', 'Egg', 'Jain', 'Regional options', 'Special dietary options'];

type MealRow = Record<string, string>;

function initialMenus(c: CollegeDetail): Record<string, MealRow> {
  const out: Record<string, MealRow> = {};
  for (const d of DAYS) {
    const row = (c.food?.menu || []).find((m) => m.day === d);
    out[d] = {
      breakfast: row?.breakfast || '',
      lunch: row?.lunch || '',
      snacks: row?.snacks || '',
      dinner: row?.dinner || '',
    };
  }
  return out;
}

export function FoodTab({ c }: { c: CollegeDetail }) {
  const saveFoodMenu = useSaveFoodMenu();
  const updateSection = useUpdateSection();
  const [day, setDay] = useState('Monday');
  const menu = useSectionDraft<Record<string, MealRow>>(() => initialMenus(c));
  const options = useSectionDraft<string[]>(c.food?.options || []);

  const activeDay = menu.value[day] || { breakfast: '', lunch: '', snacks: '', dinner: '' };
  const dirtyDays = DAYS.filter((d) => menu.value[d] !== undefined && JSON.stringify(menu.value[d]) !== JSON.stringify(initialMenus(c)[d]));
  const dirty = dirtyDays.length > 0 || options.dirty;
  const pending = saveFoodMenu.isPending || updateSection.isPending;
  const errorSource = saveFoodMenu.error || updateSection.error;
  const error = errorSource ? (errorSource instanceof Error ? errorSource.message : 'Could not save.') : null;

  function setMeal(meal: string, value: string) {
    menu.setValue({ ...menu.value, [day]: { ...activeDay, [meal]: value } });
  }

  async function save() {
    const tasks: Promise<unknown>[] = dirtyDays.map((d) => saveFoodMenu.mutateAsync({ day: d, data: menu.value[d] as Record<string, unknown> }));
    if (options.dirty) tasks.push(updateSection.mutateAsync({ section: 'food', data: { options: options.value } }));
    await Promise.all(tasks);
    menu.markSaved();
    options.markSaved();
  }

  const { inCard } = useSectionSaveAction('food', { dirty, pending, error, save });

  return (
    <Card className="p-4 space-y-3">
      <Field label="Day">
        <TSelect value={day} onChange={(e) => setDay(e.target.value)}>
          {DAYS.map((d) => <option key={d} value={d}>{d}{dirtyDays.includes(d) ? ' •' : ''}</option>)}
        </TSelect>
      </Field>
      {dirtyDays.length > 0 && (
        <p className="text-[11px] text-amber-700">Unsaved menu edits on: {dirtyDays.join(', ')}</p>
      )}
      <div className="grid md:grid-cols-2 gap-3">
        {MEALS.map((m) => (
          <Field key={m} label={m.charAt(0).toUpperCase() + m.slice(1)}>
            <TInput value={activeDay[m] || ''} onChange={(e) => setMeal(m, e.target.value)} />
          </Field>
        ))}
      </div>
      <p className="text-xs font-semibold" style={{ color: T.trust }}>Food options<span aria-hidden className="text-red-500"> *</span><span className="sr-only"> (required)</span></p>
      <div className="flex flex-wrap gap-3">
        {FOOD_OPTIONS.map((o) => (
          <label key={o} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={options.value.includes(o)} onChange={() => options.setValue(options.value.includes(o) ? options.value.filter((x) => x !== o) : [...options.value, o])} /> {o}
          </label>
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={dirty} pending={pending} error={error} onSave={save} />}
    </Card>
  );
}
