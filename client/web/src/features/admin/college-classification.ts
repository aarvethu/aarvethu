// college-classification.ts — pure rules for the Super-Admin identity card.
// Kept framework-free so node --test can exercise the 1–8 limit and the
// ownership requirement without mounting React.

export const MAX_COLLEGE_CATEGORIES = 8;

export function toggleCategoryId(selected: string[], id: string, max = MAX_COLLEGE_CATEGORIES): string[] {
  const on = selected.includes(id);
  if (on) return selected.filter((value) => value !== id);
  if (selected.length >= max) return selected;
  return [...selected, id];
}

export function classificationInvalid(selected: string[], ownership: string): boolean {
  return selected.length === 0 || selected.length > MAX_COLLEGE_CATEGORIES || ownership.trim() === '';
}
