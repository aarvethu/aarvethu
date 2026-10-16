// utils.ts — the single classname-join helper for editorial/shared content.
// Deliberately dependency-free (no clsx/tailwind-merge): the web client ships
// zero new runtime deps for the editorial port, and the ported public pages
// only need truthy filtering, not Tailwind conflict resolution.
export type ClassValue = string | number | null | false | undefined;

export function cn(...inputs: ClassValue[]): string {
  return inputs.filter((value) => typeof value === 'string' && value.length > 0).join(' ');
}