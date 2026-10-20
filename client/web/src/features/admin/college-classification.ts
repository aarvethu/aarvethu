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

// setPrimaryCategoryId makes `id` the primary category (index 0). The server
// derives institution_type from the first category (migration 074), so the
// partner-style "Institution type" dropdown uses this and the chips pick the
// remaining categories. Never exceeds `max`.
export function setPrimaryCategoryId(selected: string[], id: string, max = MAX_COLLEGE_CATEGORIES): string[] {
  if (!id) return selected;
  const rest = selected.filter((value) => value !== id);
  if (rest.length >= max) rest.length = max - 1;
  return [id, ...rest];
}

export function classificationInvalid(selected: string[], ownership: string): boolean {
  return selected.length === 0 || selected.length > MAX_COLLEGE_CATEGORIES || ownership.trim() === '';
}
