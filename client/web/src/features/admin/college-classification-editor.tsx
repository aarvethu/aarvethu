'use client';

// features/admin/college-classification-editor.tsx — Super-Admin-only identity
// controls for a college profile.
//
// Institution type is the server-derived mirror of the category membership
// (migration 074), so editing the type means editing the 1–8 category chips.
// Ownership is the verified public.ownership_type enum. Both writes reuse the
// existing admin-scoped hooks (PUT /admin/colleges/{id}/categories and
// PATCH /admin/colleges/{id}/profile) — no new endpoint or table. The shared
// college/Support editor never mounts this component, so their verified identity
// stays read-only (§3.4, trust rule §12).

import { Field, TSelect } from '@/components/ui';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import { PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import {
  useUpdateCollegeCategories,
  useUpdateProfile,
  type CollegeCategoryRef,
} from '@/features/college/hooks';
import {
  SectionSaveFooter,
  useSectionDraft,
  useSectionSaveAction,
} from '@/features/college/profile/section-save';
import { classificationInvalid, toggleCategoryId } from './college-classification';

export function CollegeClassificationEditor({ ownership, categories }: {
  ownership: string;
  categories: CollegeCategoryRef[];
}) {
  const taxonomy = useCollegeCategories();
  const updateCategories = useUpdateCollegeCategories();
  const updateProfile = useUpdateProfile();
  const categoryDraft = useSectionDraft<string[]>(categories.map((category) => category.id));
  const ownershipDraft = useSectionDraft(ownership || '');

  const options = taxonomy.data ?? [];
  const selected = categoryDraft.value;
  const dirty = categoryDraft.dirty || ownershipDraft.dirty;
  const pending = updateCategories.isPending || updateProfile.isPending;
  const error = updateCategories.error
    ? (updateCategories.error instanceof Error ? updateCategories.error.message : 'Could not save categories.')
    : updateProfile.error
      ? (updateProfile.error instanceof Error ? updateProfile.error.message : 'Could not save ownership.')
      : null;
  const invalid = classificationInvalid(selected, ownershipDraft.value);

  const visible = options.map((option) => ({
    id: option.id ?? option.slug ?? option.category,
    label: option.category,
  }));
  const known = new Set(visible.map((option) => option.id));
  for (const current of categories) {
    if (!known.has(current.id)) visible.push({ id: current.id, label: `${current.name} (inactive)` });
  }

  function toggleCategory(id: string) {
    categoryDraft.setValue(toggleCategoryId(selected, id));
  }

  async function save() {
    if (categoryDraft.dirty) {
      await updateCategories.mutateAsync(selected);
      categoryDraft.markSaved();
    }
    if (ownershipDraft.dirty) {
      await updateProfile.mutateAsync({ ownership: ownershipDraft.value });
      ownershipDraft.markSaved();
    }
  }

  const { inCard } = useSectionSaveAction('classification', {
    dirty,
    pending,
    error,
    invalid,
    save,
  });

  return (
    <div className="space-y-4 rounded-2xl border border-lumina-border bg-lumina-muted/40 p-4">
      <div>
        <p className="text-sm font-bold text-lumina-foreground">Institution type</p>
        <p className="mt-0.5 text-xs text-lumina-muted-foreground">Derived from the primary category. Pick 1–8 categories.</p>
      </div>
      {taxonomy.isLoading ? (
        <p className="text-sm text-lumina-muted-foreground">Loading categories…</p>
      ) : taxonomy.error ? (
        <StudentInlineError>{taxonomy.error instanceof Error ? taxonomy.error.message : 'Unable to load categories.'}</StudentInlineError>
      ) : (
        <div className="flex flex-wrap gap-2">
          {visible.map((option) => {
            const on = selected.includes(option.id);
            const disabled = !on && selected.length >= 8;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() => toggleCategory(option.id)}
                className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                  on ? 'border-lumina-primary bg-lumina-primary text-white' : 'border-lumina-border bg-white text-lumina-foreground'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
      <p className="text-xs text-lumina-muted-foreground">{selected.length}/8 selected</p>
      <Field label="Ownership" required error={!ownershipDraft.value ? 'Select an ownership type.' : undefined}>
        <TSelect required value={ownershipDraft.value} onChange={(event) => ownershipDraft.setValue(event.target.value)}>
          <option value="">Select ownership</option>
          {PARTNER_OWNERSHIP_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}
        </TSelect>
      </Field>
      {!inCard && (
        <SectionSaveFooter
          dirty={dirty}
          pending={pending}
          error={error}
          invalid={invalid}
          invalidMessage="Pick 1–8 categories and an ownership type."
          onSave={save}
        />
      )}
    </div>
  );
}
