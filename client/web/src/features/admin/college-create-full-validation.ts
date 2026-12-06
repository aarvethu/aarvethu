// features/admin/college-create-full-validation.ts — the single client source
// of truth for the one-click "Add college" form (user-directed 2026-10-20e).
//
// The create page collects every profile section in one pass, so it must apply
// exactly the same rules the existing per-card editors apply on save:
//
//   • REQUIRED_FIELDS / FEE_LIMITS / fieldError   (features/college/profile)
//   • isEmailShape / emailError                   (lib/email.ts)
//   • isInstitutionalEmail / message              (lib/college-email.ts)
//
// The server stays authoritative (catalog.PortalService.UpdateBasicDetails /
// UpdateSection / schemaSectionRules), so a client regression can never widen a
// write — it only decides whether the Create button is enabled and which
// section to point at when the orchestrator gets a 400.

import { emailError, isEmailShape, INVALID_EMAIL_MESSAGE } from '@/lib/email';
import { INSTITUTIONAL_EMAIL_MESSAGE, isInstitutionalEmail } from '@/lib/college-email';
import {
  FEE_LIMITS,
  isBlank,
  REQUIRED_FIELDS,
  REQUIRED_MESSAGE,
} from '@/features/college/profile/required-fields';

export const COURSE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type CourseDay = (typeof COURSE_DAYS)[number];
export const FOOD_MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'] as const;
export type FoodMeal = (typeof FOOD_MEALS)[number];

export interface CourseDraft {
  key: string;
  discipline: string;
  degree: string;
  branch: string;
  course_definition_id: string;
  seats_total: string;
  tuition: string;
  eligibility: string;
  exam: string;
}

export interface MealRow {
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
}

export interface LegalDraft {
  aishe: string;
  ugc: string;
  aicte: string;
  naac: string;
  nba: string;
  nirf: string;
  affiliation_number: string;
  validity: string;
}

export interface BankDraft {
  account_name: string;
  account_number: string;
  ifsc: string;
}

export interface AdmissionDraft {
  eligibility: string;
  entrance_exam: string;
  merit_criteria: string;
  cutoff: string;
  counselling: string;
  required_documents: string;
  application_fee: string;
  admission_fee: string;
  selection_process: string;
  interview: string;
  deadline: string;
  refund_cancellation: string;
  admission_cancellation_days: string;
}

export interface PlacementDraft {
  percentage: string;
  avg_package: string;
  median_package: string;
  highest_package: string;
  lowest_package: string;
  students_placed: string;
  year: string;
  recruiters: string;
  training_mock_interviews: boolean;
  training_resume_support: boolean;
  training_aptitude: boolean;
  training_soft_skills: boolean;
  training_industry_interaction: boolean;
}

export interface StartupDraft {
  available: string;
  incubation: boolean;
  lab: boolean;
  eCell: boolean;
  mentorship: boolean;
  funding: boolean;
  hackathons: boolean;
  programs: boolean;
  collaboration: boolean;
}

export interface CareerDraft {
  counselling: boolean;
  higherStudies: boolean;
  examSupport: boolean;
  internshipAssistance: boolean;
  industryProjects: boolean;
  alumniNetwork: boolean;
}

export interface InfrastructureDraft {
  campus_area: string;
  buildings: string;
  classrooms: string;
  labs: string;
  library: boolean;
  wifi: boolean;
  hostel_boys: boolean;
  hostel_girls: boolean;
  cafeteria: boolean;
  sports: boolean;
  gym: boolean;
  auditorium: boolean;
  medical: boolean;
  transport: boolean;
  accessibility: boolean;
  parking: boolean;
}

export interface HostelDraft {
  boys_available: boolean;
  boys_capacity: string;
  boys_room_types: string[];
  girls_available: boolean;
  girls_capacity: string;
  girls_room_types: string[];
  fee: string;
  deposit: string;
  mess_fee: string;
  curfew: string;
  visitor_rules: string;
  distance_from_academic: string;
  amenities: string[];
}

export interface FoodDraft {
  options: string[];
  menu: Record<CourseDay, MealRow>;
}

export type ListingType = 'verified_partner' | 'information_listing';

export interface CreateFullInput {
  // Identity (POST /admin/colleges)
  name: string;
  // Listing provenance (V4.0 §13): every self-created college is an
  // Information Listing until a partner verification is recorded.
  listing_type: ListingType;
  source_provenance: string;
  last_checked_at: string;
  publish: boolean;
  category_ids: string[];
  ownership: string;
  state: string;
  city: string;
  official_email: string;
  rep_name: string;

  // Basic + location (PATCH /profile)
  short_name: string;
  established_year: string;
  website: string;
  official_phone: string;
  alt_phone: string;
  students_count: string;
  description: string;
  linkedin_url: string;
  twitter_url: string;
  instagram_url: string;
  youtube_url: string;
  facebook_url: string;
  district: string;
  locality: string;
  pin: string;
  address: string;

  rep_designation: string;
  rep_email: string;
  rep_mobile: string;
  rep_department: string;

  legal: LegalDraft;
  bank: BankDraft;
  courses: CourseDraft[];
  admission: AdmissionDraft;
  placement: PlacementDraft;
  startup: StartupDraft;
  career: CareerDraft;
  infrastructure: InfrastructureDraft;
  hostel: HostelDraft;
  food: FoodDraft;
  scholarships: string;

  // Files are held client-side and uploaded only after the college_id exists.
  logoFile: File | null;
  coverFile: File | null;
  galleryFiles: File[];
}

const emptyMeal = (): MealRow => ({ breakfast: '', lunch: '', snacks: '', dinner: '' });

export const EMPTY_COURSE_DRAFT = (key: string): CourseDraft => ({
  key,
  discipline: '',
  degree: '',
  branch: '',
  course_definition_id: '',
  seats_total: '',
  tuition: '',
  eligibility: '',
  exam: '',
});

export const EMPTY_FULL_FORM: CreateFullInput = {
  name: '',
  listing_type: 'information_listing',
  source_provenance: '',
  last_checked_at: '',
  publish: false,
  category_ids: [],
  ownership: '',
  state: '',
  city: '',
  official_email: '',
  rep_name: '',
  short_name: '',
  established_year: '',
  website: '',
  official_phone: '',
  alt_phone: '',
  students_count: '',
  description: '',
  linkedin_url: '',
  twitter_url: '',
  instagram_url: '',
  youtube_url: '',
  facebook_url: '',
  district: '',
  locality: '',
  pin: '',
  address: '',
  rep_designation: '',
  rep_email: '',
  rep_mobile: '',
  rep_department: '',
  legal: {
    aishe: '', ugc: '', aicte: '', naac: '', nba: '', nirf: '', affiliation_number: '', validity: '',
  },
  bank: { account_name: '', account_number: '', ifsc: '' },
  courses: [],
  admission: {
    eligibility: '', entrance_exam: '', merit_criteria: '', cutoff: '', counselling: '',
    required_documents: '', application_fee: '', admission_fee: '', selection_process: '',
    interview: '', deadline: '', refund_cancellation: '', admission_cancellation_days: '',
  },
  placement: {
    percentage: '', avg_package: '', median_package: '', highest_package: '', lowest_package: '',
    students_placed: '', year: '', recruiters: '',
    training_mock_interviews: false, training_resume_support: false, training_aptitude: false,
    training_soft_skills: false, training_industry_interaction: false,
  },
  startup: {
    available: 'not_provided', incubation: false, lab: false, eCell: false, mentorship: false,
    funding: false, hackathons: false, programs: false, collaboration: false,
  },
  career: {
    counselling: false, higherStudies: false, examSupport: false, internshipAssistance: false,
    industryProjects: false, alumniNetwork: false,
  },
  infrastructure: {
    campus_area: '', buildings: '', classrooms: '', labs: '', library: false, wifi: false,
    hostel_boys: false, hostel_girls: false, cafeteria: false, sports: false, gym: false,
    auditorium: false, medical: false, transport: false, accessibility: false, parking: false,
  },
  hostel: {
    boys_available: false, boys_capacity: '', boys_room_types: [],
    girls_available: false, girls_capacity: '', girls_room_types: [],
    fee: '', deposit: '', mess_fee: '', curfew: '', visitor_rules: '',
    distance_from_academic: '', amenities: [],
  },
  food: {
    options: [],
    menu: Object.fromEntries(COURSE_DAYS.map((day) => [day, emptyMeal()])) as Record<CourseDay, MealRow>,
  },
  scholarships: '',
  logoFile: null,
  coverFile: null,
  galleryFiles: [],
};

// officialEmailIssue mirrors the Go collegeemail.IsFreeMail check pre-send,
// shape first (kept from the retired identity stage; same copy and order).
export function officialEmailIssue(value: string): string {
  if (!value.trim()) return 'Please enter a valid official email.';
  if (!isEmailShape(value)) return emailError(value) ?? 'Please enter a valid official email.';
  if (!isInstitutionalEmail(value)) return INSTITUTIONAL_EMAIL_MESSAGE;
  return '';
}

export function establishedYearIssue(value: string): string {
  if (!value.trim()) return '';
  const year = Number(value);
  return Number.isInteger(year) && year >= 1800 && year <= new Date().getFullYear()
    ? ''
    : `Enter a year between 1800 and ${new Date().getFullYear()}.`;
}

function pinIssue(value: string): string {
  if (!value.trim()) return '';
  return /^\d{6}$/.test(value.trim()) ? '' : 'PIN code must be 6 digits.';
}

function ifscIssue(value: string): string {
  if (!value.trim()) return '';
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value.trim().toUpperCase())
    ? ''
    : 'Enter a valid IFSC code (e.g. ABCD0123456).';
}

function accountIssue(value: string): string {
  if (!value.trim()) return '';
  return /^\d{9,18}$/.test(value.trim()) ? '' : 'Account number must be 9–18 digits.';
}

function maxLengthIssue(value: string, label: string, max: number): string {
  return value.length > max ? `${label} must be ${max} characters or fewer.` : '';
}

function numberIssue(value: string, label: string, min: number, max: number): string {
  if (!value.trim()) return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return `Enter a valid ${label.toLowerCase()}.`;
  if (n < min || n > max) return `${label} must be between ${min} and ${max}.`;
  return '';
}

function nonNegativeIssue(value: string, label: string): string {
  if (!value.trim()) return '';
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? '' : `${label} must be a non-negative number.`;
}

function integerIssue(value: string, label: string, min: number, max: number): string {
  if (!value.trim()) return '';
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max
    ? ''
    : `${label} must be a whole number between ${min} and ${max}.`;
}

function urlIssue(value: string, label: string): string {
  if (!value.trim()) return '';
  return /^https?:\/\//i.test(value.trim()) ? '' : `${label} must start with http:// or https://.`;
}

// The media endpoints validate extension, declared content type and byte size
// server-side; checking the same bounds here keeps Create disabled instead of
// discovering a bad file halfway through the flush (which would roll the draft
// back). Logo: 2 MB, cover/gallery: 5 MB, gallery excludes SVG.
const LOGO_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.svg'];
const PHOTO_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

function imageFileIssue(file: File, maxBytes: number, allowedExt: string[]): string {
  const name = file.name.toLowerCase();
  if (!allowedExt.some((ext) => name.endsWith(ext))) {
    return `Use ${allowedExt.map((ext) => ext.slice(1).toUpperCase()).join(', ')}.`;
  }
  if (file.size > maxBytes) {
    return `File must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`;
  }
  if (file.size === 0) return 'File is empty.';
  return '';
}

export interface FullValidation {
  valid: boolean;
  missing: string[];
  errors: Record<string, string>;
  missingBySection: Record<string, string[]>;
  courseWarnings: string[];
}

// validateFullForm returns every blocking problem keyed as "section.key".
// section names match PROFILE_SECTION_IDS plus the create-only identity aliases
// (categories, representative, courses, admission, placement, infrastructure,
// hostel, food, scholarships).
export function validateFullForm(form: CreateFullInput): FullValidation {
  const missing: string[] = [];
  const errors: Record<string, string> = {};
  const missingBySection: Record<string, string[]> = {};
  const courseWarnings: string[] = [];

  const addMissing = (section: string, key: string) => {
    const path = `${section}.${key}`;
    missing.push(path);
    (missingBySection[section] ??= []).push(key);
  };
  const addError = (section: string, key: string, message: string) => {
    if (!message) return;
    errors[`${section}.${key}`] = message;
  };
  const requireField = (section: string, key: string, value: unknown) => {
    if (isBlank(value)) addMissing(section, key);
  };

  // ── Basic (all 14 keys are mandatory; the official email additionally has
  // the institutional-domain policy and the year has a range) ────────────────
  const basicValues: Record<string, unknown> = {
    name: form.name,
    short_name: form.short_name,
    established_year: form.established_year,
    website: form.website,
    official_email: form.official_email,
    official_phone: form.official_phone,
    alt_phone: form.alt_phone,
    students_count: form.students_count,
    linkedin_url: form.linkedin_url,
    twitter_url: form.twitter_url,
    instagram_url: form.instagram_url,
    youtube_url: form.youtube_url,
    facebook_url: form.facebook_url,
    description: form.description,
  };
  for (const key of REQUIRED_FIELDS.basic) requireField('basic', key, basicValues[key]);
  // Listing provenance (V4.0 §13): a curated Information Listing must name its
  // source and the date it was last checked before the college can be created.
  if (form.listing_type === 'information_listing') {
    requireField('basic', 'source_provenance', form.source_provenance);
    requireField('basic', 'last_checked_at', form.last_checked_at);
  }
  // Ownership is part of the create identity (POST /admin/colleges) but not of
  // the profile card's REQUIRED_FIELDS table, so it is checked here explicitly.
  requireField('basic', 'ownership', form.ownership);
  // Institution type is the primary category — the server derives the
  // institution_type mirror from category_ids[0] (migration 074). The Categories
  // chips below only add optional extras.
  requireField('basic', 'institution_type', form.category_ids[0] ?? '');
  // max_length comes from system.profile_fields (064), so a longer value would
  // otherwise fail only on the profile flush after the account already exists.
  addError('basic', 'name', maxLengthIssue(form.name, 'Institution name', 200));
  addError('basic', 'short_name', maxLengthIssue(form.short_name, 'Short name', 60));
  addError('basic', 'official_phone', maxLengthIssue(form.official_phone, 'Official phone', 20));
  addError('basic', 'alt_phone', maxLengthIssue(form.alt_phone, 'Alternate phone', 20));
  if (form.official_email.trim()) {
    addError('basic', 'official_email', officialEmailIssue(form.official_email));
    addError('basic', 'official_email', maxLengthIssue(form.official_email, 'Official email', 254));
  }
  addError('basic', 'established_year', establishedYearIssue(form.established_year));
  addError('basic', 'students_count', nonNegativeIssue(form.students_count, 'Students'));
  addError('basic', 'website', urlIssue(form.website, 'Website'));
  addError('basic', 'website', maxLengthIssue(form.website, 'Website', 300));
  for (const key of ['linkedin_url', 'twitter_url', 'instagram_url', 'youtube_url', 'facebook_url'] as const) {
    addError('basic', key, urlIssue(form[key], key.replace('_url', '')));
    addError('basic', key, maxLengthIssue(form[key], key.replace('_url', ''), 300));
  }
  if (form.description.length > 500) {
    addError('basic', 'description', 'Description must be 500 characters or fewer.');
  }

  // ── Categories (the primary/type is required above; extras must still fit 8)
  if (form.category_ids.length > 8) addError('categories', 'category_ids', 'Pick between 1 and 8 categories.');

  // ── Legal (all 8) ─────────────────────────────────────────────────────────
  for (const key of REQUIRED_FIELDS.legal) requireField('legal', key, form.legal[key as keyof LegalDraft]);

  // ── Official representative (all 5; email is a person, free-mail friendly) ─
  const repValues: Record<string, unknown> = {
    name: form.rep_name,
    designation: form.rep_designation,
    email: form.rep_email,
    mobile: form.rep_mobile,
    department: form.rep_department,
  };
  for (const key of REQUIRED_FIELDS.representative) requireField('representative', key, repValues[key]);
  if (form.rep_email.trim() && !isEmailShape(form.rep_email)) {
    addError('representative', 'email', INVALID_EMAIL_MESSAGE);
  }

  // ── Location (all 6) ──────────────────────────────────────────────────────
  const locationValues: Record<string, unknown> = {
    state: form.state,
    district: form.district,
    city: form.city,
    locality: form.locality,
    pin: form.pin,
    address: form.address,
  };
  for (const key of REQUIRED_FIELDS.location) requireField('location', key, locationValues[key]);
  addError('location', 'pin', pinIssue(form.pin));

  // ── Bank (all 3, admin-owned) ─────────────────────────────────────────────
  for (const key of REQUIRED_FIELDS.bank) requireField('bank', key, form.bank[key as keyof BankDraft]);
  addError('bank', 'account_number', accountIssue(form.bank.account_number));
  addError('bank', 'ifsc', ifscIssue(form.bank.ifsc));

  // ── Courses (optional at create; a half-filled row is never silently lost) ─
  form.courses.forEach((row, index) => {
    const key = row.key || String(index);
    const touched = isBlank(row.degree) || isBlank(row.branch) || row.course_definition_id.trim() !== ''
      || !isBlank(row.seats_total) || !isBlank(row.tuition) || !isBlank(row.eligibility) || !isBlank(row.exam);
    if (!touched) return;
    if (!row.course_definition_id.trim()) {
      addMissing('courses', key);
      errors[`courses.${key}`] = 'Pick a degree and a course for this row, or remove it.';
      return;
    }
    addError('courses', key, integerIssue(row.seats_total, 'Sanctioned intake', 0, 100000));
    addError('courses', `${key}.tuition`, nonNegativeIssue(row.tuition, 'Tuition fee'));
  });
  if (form.courses.length === 0) {
    courseWarnings.push('No courses added yet — the college can add them later from its Courses card.');
  }

  // ── Admission (schema-required keys + fee/date bounds) ────────────────────
  for (const key of ['eligibility', 'required_documents', 'admission_fee'] as const) {
    requireField('admission', key, form.admission[key]);
  }
  // The 064 schema sets min 1 on both fees (the old in-code table said 0), so
  // a zero would pass this client and then be rejected by the authoritative
  // section write. Keep the two in step.
  addError('admission', 'application_fee', form.admission.application_fee
    ? numberIssue(form.admission.application_fee, 'Application fee', 1, FEE_LIMITS.application_fee)
    : '');
  addError('admission', 'admission_fee', form.admission.admission_fee
    ? numberIssue(form.admission.admission_fee, 'Admission fee', 1, FEE_LIMITS.admission_fee)
    : '');
  addError('admission', 'admission_cancellation_days', form.admission.admission_cancellation_days
    ? integerIssue(form.admission.admission_cancellation_days, 'Cancellation window', 0, FEE_LIMITS.admission_cancellation_days)
    : '');
  if (form.admission.deadline.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(form.admission.deadline.trim())) {
    addError('admission', 'deadline', 'Deadline must be a date (YYYY-MM-DD).');
  }

  // ── Placement (percentage + avg_package are schema-required) ──────────────
  for (const key of REQUIRED_FIELDS.placement) {
    requireField('placement', key, form.placement[key as keyof PlacementDraft]);
  }
  addError('placement', 'percentage', form.placement.percentage
    ? numberIssue(form.placement.percentage, 'Placement %', 0, 100)
    : '');
  for (const key of ['avg_package', 'median_package', 'highest_package', 'lowest_package'] as const) {
    addError('placement', key, nonNegativeIssue(form.placement[key], key.replace('_', ' ')));
  }
  addError('placement', 'students_placed', form.placement.students_placed
    ? integerIssue(form.placement.students_placed, 'Students placed', 0, 10000000)
    : '');

  // ── Infrastructure (campus_area is schema-required) ───────────────────────
  requireField('infrastructure', 'campus_area', form.infrastructure.campus_area);
  for (const key of ['buildings', 'classrooms', 'labs'] as const) {
    addError('infrastructure', key, form.infrastructure[key]
      ? integerIssue(form.infrastructure[key], key, 0, 100000)
      : '');
  }

  // ── Hostel (optional; numeric values must still be sane) ──────────────────
  for (const key of ['boys_capacity', 'girls_capacity'] as const) {
    addError('hostel', key, form.hostel[key]
      ? integerIssue(form.hostel[key], key.replace('_', ' '), 0, 100000)
      : '');
  }
  for (const key of ['fee', 'deposit', 'mess_fee'] as const) {
    addError('hostel', key, nonNegativeIssue(form.hostel[key], key.replace('_', ' ')));
  }

  // ── Media (validated before the account exists) ───────────────────────────
  if (form.logoFile) addError('hero', 'logo', imageFileIssue(form.logoFile, 2 << 20, LOGO_EXT));
  if (form.coverFile) addError('hero', 'cover', imageFileIssue(form.coverFile, 5 << 20, PHOTO_EXT));
  for (const file of form.galleryFiles) {
    const issue = imageFileIssue(file, 5 << 20, PHOTO_EXT);
    if (issue) {
      addError('hero', 'gallery', `${file.name}: ${issue}`);
      break;
    }
  }

  // ── Scholarships ──────────────────────────────────────────────────────────
  if (form.scholarships.length > 4000) {
    addError('scholarships', 'scholarships', 'Scholarships must be 4,000 characters or fewer.');
  }

  return {
    valid: missing.length === 0 && Object.keys(errors).length === 0,
    missing,
    errors,
    missingBySection,
    courseWarnings,
  };
}

export { REQUIRED_MESSAGE };
