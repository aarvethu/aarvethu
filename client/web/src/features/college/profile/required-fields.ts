// features/college/profile/required-fields.ts — the single client source of
// truth for the mandatory (*) fields on the college profile cards
// (user-directed 2026-09-28). It mirrors the server rules in
// server/internal/domain/catalog/college_portal_service.go
// (basicRequiredFields / locationRequiredFields / requiredSectionFields).
// Keep both sides in sync (§3.4). The scope is deliberately limited to the
// basic → bank cards; the later cards keep their existing mandatory logic.

import { INVALID_EMAIL_MESSAGE, isEmailShape } from '@/lib/email';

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
  // Placement rides a bespoke form (recruiters array + training checkboxes),
  // so it keeps its own gate. Mirrors system.profile_fields: percentage and
  // avg_package are required (placement completion is a separate custom rule,
  // so a card can read "Complete" and still need these to save).
  placement: ['percentage', 'avg_package'],
};

export const REQUIRED_MESSAGE = 'Required';

// FEE_LIMITS mirrors the numeric bounds in the server's sectionNumericFields
// (server/internal/domain/catalog/college_portal_service.go →
// normalizeSectionFields) and the 062 CHECK constraints. AY 2027–28 deduction
// model: the student pays the college's listed fee only, and AARVETHU's
// charges (₹250 application / ₹750 admission) are deducted from it.
export const FEE_LIMITS = {
  application_fee: 750,
  admission_fee: 10000,
  admission_cancellation_days: 365,
} as const;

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
    case 'email':
      // One shape rule platform-wide (user-directed 2026-10-13): the shared
      // isEmailShape replaces the last divergent copy-pasted regex.
      return isEmailShape(text) ? undefined : INVALID_EMAIL_MESSAGE;
    case 'pin':
      return /^\d{6}$/.test(text) ? undefined : 'PIN code must be 6 digits.';
    case 'ifsc':
      return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(text.toUpperCase())
        ? undefined
        : 'Enter a valid IFSC code (e.g. ABCD0123456).';
    case 'account_number':
      return /^\d{9,18}$/.test(text) ? undefined : 'Account number must be 9–18 digits.';
    case 'application_fee': {
      const fee = Number(text);
      return Number.isFinite(fee) && fee <= FEE_LIMITS.application_fee
        ? undefined
        : `Application fee must be between ₹0 and ₹${FEE_LIMITS.application_fee}.`;
    }
    case 'admission_fee': {
      const fee = Number(text);
      return Number.isFinite(fee) && fee <= FEE_LIMITS.admission_fee
        ? undefined
        : `Admission fee must be between ₹0 and ₹${FEE_LIMITS.admission_fee.toLocaleString('en-IN')}.`;
    }
    case 'admission_cancellation_days': {
      const days = Number(text);
      return Number.isInteger(days) && days >= 0 && days <= FEE_LIMITS.admission_cancellation_days
        ? undefined
        : `Admission cancellation window must be between 0 and ${FEE_LIMITS.admission_cancellation_days} days.`;
    }
    // Placement bounds mirror system.profile_fields (percentage 0–100; the
    // package/students figures are non-negative) so a bad value is caught here
    // instead of surfacing as a server 400 after "Save changes".
    case 'percentage': {
      const pct = Number(text);
      return Number.isFinite(pct) && pct >= 0 && pct <= 100
        ? undefined
        : 'Placement % must be between 0 and 100.';
    }
    case 'avg_package':
    case 'median_package':
    case 'highest_package':
    case 'lowest_package':
    case 'students_placed': {
      const amount = Number(text);
      return Number.isFinite(amount) && amount >= 0
        ? undefined
        : 'Enter a non-negative number.';
    }
    default:
      return undefined;
  }
}
