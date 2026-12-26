// partner-onboarding.ts — the PURE rules for the Wave 2 partner-application
// forms (migration 145; flows PUB-APPLY-*, PUB-REQ-CORRECT, PUB-REQ-ACTIVATE).
//
// The Go server is authoritative for every rule (`server/internal/domain/
// partnerreq/applications.go` validates the same vocabulary); this module
// mirrors it so the forms render exactly the options the server accepts and
// the verbatim v1 declaration statements. It is free of imports so the Node
// type-stripping test runner can execute it directly (lib/partner-track.ts
// convention).

export type PartnerApplicationKind = 'guide' | 'college' | 'learning' | 'career';

export function isPartnerApplicationKind(value: unknown): value is PartnerApplicationKind {
  return (
    value === 'guide' ||
    value === 'college' ||
    value === 'learning' ||
    value === 'career'
  );
}

/** The verbatim v1 declaration statements — the server rejects any other text. */
export const PARTNER_DECLARATIONS: Record<PartnerApplicationKind, { version: string; text: string }> = {
  guide: {
    version: 'guide_v1',
    text:
      'I am an adult authorised to apply. I will use permitted student details only for requested admission assistance. I will not resell them, charge unauthorised fees or guarantee admission.',
  },
  college: {
    version: 'college_v1',
    text:
      'I am authorised to represent this institution and confirm the campus and awarding body are accurate.',
  },
  learning: {
    version: 'learning_v1',
    text:
      'I represent this provider and will describe certification, fees and refund terms accurately.',
  },
  career: {
    version: 'career_v1',
    text:
      'I am authorised to recruit, will disclose compensation accurately and will charge students no recruitment fees.',
  },
};

export const CAREER_PARTNER_TYPES = [
  { value: 'direct_employer', label: 'Direct employer' },
  { value: 'authorised_recruiter', label: 'Authorised recruiter' },
] as const;

export const CAREER_INDUSTRIES = [
  'Technology', 'Manufacturing', 'Education', 'Healthcare', 'Finance',
  'Retail', 'Agriculture', 'Food processing', 'Services', 'Other',
] as const;

export const CAREER_OPPORTUNITIES = [
  { value: 'internship', label: 'Internships' },
  { value: 'job', label: 'Jobs' },
  { value: 'campus_hiring', label: 'Campus hiring' },
  { value: 'other', label: 'Other' },
] as const;

export const CAREER_INTERNSHIP_MODES = [
  { value: 'paid', label: 'Paid' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'both', label: 'Both' },
] as const;

export const CAREER_JOB_TYPES = [
  { value: 'full_time', label: 'Full-time' },
  { value: 'part_time', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
] as const;

export const CAREER_WORK_MODES = [
  { value: 'remote', label: 'Remote' },
  { value: 'onsite', label: 'On-site' },
  { value: 'hybrid', label: 'Hybrid' },
] as const;

export const CAREER_FUNCTIONS = [
  'Engineering', 'Operations', 'Sales', 'Marketing', 'Finance', 'HR', 'Research', 'Other',
] as const;

export const COLLEGE_INSTITUTION_TYPES = [
  'College', 'University', 'Polytechnic', 'Other',
] as const;

export const COLLEGE_AFFILIATION_TYPES = [
  { value: 'affiliated', label: 'Affiliated to a university' },
  { value: 'self_awarding', label: 'Self-awarding' },
  { value: 'other', label: 'Other awarding body' },
] as const;

export const COLLEGE_PURPOSES = [
  { value: 'listing', label: 'List or update our campus profile' },
  { value: 'admissions', label: 'Receive admission applications' },
  { value: 'counselling', label: 'Offer admission counselling' },
] as const;

export const GUIDE_APPLICANT_TYPES = [
  { value: 'individual', label: 'Individual' },
  { value: 'consultancy', label: 'Consultancy' },
] as const;

export const GUIDE_LANGUAGES = [
  'Tamil', 'English', 'Hindi', 'Telugu', 'Malayalam', 'Kannada', 'Other',
] as const;

export const GUIDE_CONSULTANCY_ROLES = [
  'Owner', 'Partner', 'Authorised representative', 'Other',
] as const;

export const LEARNING_PROVIDER_TYPES = [
  'Training institute', 'Coaching centre', 'Online learning provider', 'Corporate academy', 'Other',
] as const;

export const LEARNING_CATEGORIES = [
  'Coaching', 'Skills training', 'Certification', 'Other',
] as const;

export const LEARNING_ISSUER_TYPES = [
  { value: 'own_organisation', label: 'Own organisation' },
  { value: 'external', label: 'External issuer' },
] as const;

export const LEARNING_SUBJECTS = [
  'Technology', 'Business', 'Languages', 'Exam preparation', 'Design', 'Vocational skills', 'Other',
] as const;

export const LEARNING_DELIVERY_MODES = [
  { value: 'online', label: 'Online' },
  { value: 'in_person', label: 'In person' },
  { value: 'hybrid', label: 'Hybrid' },
] as const;

export const LEARNING_FEE_MODELS = [
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
  { value: 'both', label: 'Both' },
] as const;

/** Options for the kind picker on the shared apply route (>15? no — always a picker). */
export const APPLICATION_KIND_OPTIONS = [
  { value: 'college', label: 'College Partner' },
  { value: 'guide', label: 'Student Guide' },
  { value: 'learning', label: 'Learning Partner' },
  { value: 'career', label: 'Career Partner' },
] as const;

/**
 * buildPartnerApplicationPayload assembles the per-track conditional payload
 * from raw form strings. The server re-validates everything; this only shapes
 * JSON with the exact field names the payload structs expect.
 */
export function buildPartnerApplicationPayload(
  kind: PartnerApplicationKind,
  form: { strings?: Record<string, string>; arrays?: Record<string, string[]> },
): Record<string, unknown> {
  const f = form.strings ?? {};
  const arrays = form.arrays ?? {};
  const list = (key: string): string[] => (arrays[key] ?? []).map((s) => s.trim()).filter(Boolean);
  const csv = (key: string): string[] =>
    (f[key] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const str = (key: string): string => (f[key] ?? '').trim();
  if (kind === 'career') {
    const opportunities = list('opportunities');
    return {
      partner_type: str('partner_type'),
      represented_employer: str('represented_employer'),
      authority: str('authority'),
      industry: str('industry'),
      industry_other: str('industry_other'),
      opportunities,
      internship_mode: opportunities.includes('internship') ? str('internship_mode') : '',
      job_type: opportunities.includes('job') ? str('job_type') : '',
      graduation_year: opportunities.includes('campus_hiring') && str('graduation_year') !== ''
        ? Number(str('graduation_year'))
        : undefined,
      other_details: opportunities.includes('other') ? str('other_details') : '',
      work_mode: str('work_mode'),
      city: str('work_mode') === 'remote' ? '' : str('city'),
      state: str('work_mode') === 'remote' ? '' : str('state'),
      locations: str('work_mode') === 'remote' ? [] : csv('locations_raw'),
      functions: list('functions'),
      function_other: list('functions').includes('Other') ? str('function_other') : '',
    };
  }
  if (kind === 'college') {
    const purpose = list('purpose');
    const affiliation = str('affiliation_type');
    return {
      institution_type: str('institution_type'),
      institution_type_other: str('institution_type') === 'Other' ? str('institution_type_other') : '',
      institution_name: str('institution_name'),
      district: str('district'),
      state: str('state'),
      campus_name: str('campus_name'),
      legal_name: str('legal_name'),
      website: str('website'),
      official_email: str('official_email'),
      affiliation_type: affiliation,
      awarding_university: affiliation === 'affiliated' ? str('awarding_university') : '',
      affiliation_details: affiliation === 'other' ? str('affiliation_details') : '',
      purpose,
      listing_choice: purpose.includes('listing') ? str('listing_choice') : '',
      intake_year: purpose.includes('admissions') && str('intake_year') !== ''
        ? Number(str('intake_year'))
        : undefined,
      programme_areas: purpose.includes('admissions') ? csv('programme_areas_raw') : [],
      languages: purpose.includes('counselling') ? csv('languages_raw') : [],
    };
  }
  if (kind === 'guide') {
    const applicantType = str('applicant_type');
    const pairs = list('location_pairs');
    const personalEmail = str('personal_email');
    return {
      applicant_type: applicantType,
      legal_name: applicantType === 'consultancy' ? str('legal_name') : '',
      work_email: applicantType === 'consultancy' ? str('work_email') : '',
      role: applicantType === 'consultancy' ? str('role') : '',
      role_other: applicantType === 'consultancy' && str('role') === 'Other' ? str('role_other') : '',
      personal_email: applicantType === 'individual' ? personalEmail : '',
      languages: list('languages'),
      location_pairs: pairs.map((p) => {
        const [state = '', district = ''] = p.split('|');
        return { state: state.trim(), district: district.trim() };
      }),
      experience_years: str('experience_years') === '' ? undefined : Number(str('experience_years')),
    };
  }
  // learning
  const categories = list('categories');
  const delivery = str('delivery_mode');
  const feeModel = str('fee_model');
  return {
    provider_type: str('provider_type'),
    provider_type_other: str('provider_type') === 'Other' ? str('provider_type_other') : '',
    categories,
    category_other: categories.includes('Other') ? str('category_other') : '',
    issuer_type: categories.includes('Certification') ? str('issuer_type') : '',
    issuer_name: categories.includes('Certification') && str('issuer_type') === 'external'
      ? str('issuer_name')
      : '',
    subjects: list('subjects'),
    subject_other: list('subjects').includes('Other') ? str('subject_other') : '',
    delivery_mode: delivery,
    training_state: delivery === 'online' ? '' : str('training_state'),
    training_city: delivery === 'online' ? '' : str('training_city'),
    venues: delivery === 'online' ? [] : csv('venues_raw'),
    fee_model: feeModel,
    fee_details: feeModel === 'free' ? '' : str('fee_details'),
    refund_details: feeModel === 'free' ? '' : str('refund_details'),
  };
}
