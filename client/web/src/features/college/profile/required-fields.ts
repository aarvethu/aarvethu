// features/college/profile/required-fields.ts — the single client source of
// truth for the mandatory (*) fields on the college profile cards
// (user-directed 2026-09-28). It mirrors the server rules in
// server/internal/domain/catalog/college_portal_service.go
// (basicRequiredFields / locationRequiredFields / requiredSectionFields).
// Keep both sides in sync (§3.4). The scope is deliberately limited to the
// basic → bank cards; the later cards keep their existing mandatory logic.

export const REQUIRED_FIELDS: Record<string, readonly string[]> = {
  basic: [
    'name', 'short_name', 'established_year', 'website', 'official_email',
    'official_phone', 'alt_phone', 'students_count', 'linkedin_url',
    'twitter_url', 'instagram_url', 'youtube_url', 'facebook_url',
    'description',
  ],
  legal: ['aishe', 'ugc', 'aicte', 'naac', 'nba', 'nirf', 'affiliation_number', 'validity'],
  representative: ['name', 'designation', 'email', 'mobile', 'department'],
  location: ['state', 'district', 'city', 'locality', 'pin', 'address'],
  bank: ['account_name', 'account_number', 'ifsc'],
};

export const REQUIRED_MESSAGE = 'Required';

export function isBlank(v: unknown): boolean {
  return v == null || String(v).trim() === '';
}

export function missingRequired(section: string, values: Record<string, unknown>): string[] {
  return (REQUIRED_FIELDS[section] ?? []).filter((k) => isBlank(values[k]));
}

export function isRequired(section: string, key: string): boolean {
  return (REQUIRED_FIELDS[section] ?? []).includes(key);
}

// fieldError returns the first user-facing error for a field, or undefined.
// `show` suppresses the message until the card has been edited, so a fresh
// all-blank card does not open in a wall of red.
export function fieldError(
  section: string,
  key: string,
  values: Record<string, unknown>,
  show: boolean,
): string | undefined {
  if (!show) return undefined;
  const value = values[key];
  if (isRequired(section, key) && isBlank(value)) return REQUIRED_MESSAGE;
  const text = value == null ? '' : String(value).trim();
  if (text === '') return undefined;
  switch (key) {
    case 'established_year': {
      const year = Number(text);
      if (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear()) {
        return `Enter a year between 1800 and ${new Date().getFullYear()}.`;
      }
      return undefined;
    }
    case 'official_email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? undefined : 'Enter a valid email address.';
    case 'pin':
      return /^\d{6}$/.test(text) ? undefined : 'PIN code must be 6 digits.';
    case 'ifsc':
      return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(text.toUpperCase())
        ? undefined
        : 'Enter a valid IFSC code (e.g. ABCD0123456).';
    case 'account_number':
      return /^\d{9,18}$/.test(text) ? undefined : 'Account number must be 9–18 digits.';
    default:
      return undefined;
  }
}
