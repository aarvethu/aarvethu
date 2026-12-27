// lib/campus-modules.ts — single source of truth for the 13 Student Second
// Dashboard modules (ADR-0003, Dec 31). The dashboard renders every module;
// only `live` items are clickable, `coming_soon` items show a disabled badge
// so nothing links to a route that does not exist or shows sample data.

export type CampusModuleKey =
  | 'my_admission'
  | 'my_campus'
  | 'digital_student_id'
  | 'certificates'
  | 'learning_hub'
  | 'career_hub'
  | 'student_benefits'
  | 'nila_ai'
  | 'academic_grievance'
  | 'government_connect'
  | 'support_tickets'
  | 'notifications'
  | 'profile_settings';

export type CampusModuleReadiness = 'live' | 'coming_soon';

export type CampusModule = {
  key: CampusModuleKey;
  label: string;
  description: string;
  readiness: CampusModuleReadiness;
  href?: string;
  icon:
    | 'ShieldCheck'
    | 'GraduationCap'
    | 'BadgeCheck'
    | 'BookOpen'
    | 'Briefcase'
    | 'Award'
    | 'Lightbulb'
    | 'Scale'
    | 'Landmark'
    | 'Headphones'
    | 'File'
    | 'Bell'
    | 'UserRound';
};

export const CAMPUS_MODULES: readonly CampusModule[] = [
  {
    key: 'my_admission',
    label: 'My Admission',
    description: 'Your applications, confirmed admission and admission passport.',
    readiness: 'live',
    href: '/applications',
    icon: 'ShieldCheck',
  },
  {
    key: 'my_campus',
    label: 'My Campus',
    description: 'Your campus, course, fee and academic record.',
    readiness: 'live',
    href: '/passport',
    icon: 'GraduationCap',
  },
  {
    key: 'digital_student_id',
    label: 'Digital Student ID',
    description: 'Your verifiable student ID card and QR payload.',
    readiness: 'live',
    href: '/student-id',
    icon: 'BadgeCheck',
  },
  {
    key: 'certificates',
    label: 'Certificates',
    description: 'Returned original certificates and acknowledgements.',
    readiness: 'live',
    href: '/passport',
    icon: 'File',
  },
  {
    key: 'learning_hub',
    label: 'Learning Hub',
    description: 'Partner courses launch after onboarding — no sample data.',
    readiness: 'coming_soon',
    icon: 'BookOpen',
  },
  {
    key: 'career_hub',
    label: 'Career Hub',
    description: 'Verified opportunities appear once partners are live.',
    readiness: 'coming_soon',
    icon: 'Briefcase',
  },
  {
    key: 'student_benefits',
    label: 'Student Benefits',
    description: 'Verified benefit schemes appear here — none invented.',
    readiness: 'coming_soon',
    icon: 'Award',
  },
  {
    key: 'nila_ai',
    label: 'NILA AI',
    description: 'Admission and study answers grounded in the NILA knowledge base.',
    readiness: 'live',
    href: '/nila',
    icon: 'Lightbulb',
  },
  {
    key: 'academic_grievance',
    label: 'Academic Grievance',
    description: 'Raise and track academic grievances with evidence.',
    readiness: 'live',
    href: '/academic-grievance',
    icon: 'Scale',
  },
  {
    key: 'government_connect',
    label: 'Government Connect',
    description: '11 verified .gov.in scholarship and scheme destinations.',
    readiness: 'live',
    href: '/government-connect',
    icon: 'Landmark',
  },
  {
    key: 'support_tickets',
    label: 'AARVETHU Support',
    description: 'Get help from the AARVETHU support team.',
    readiness: 'live',
    href: '/support',
    icon: 'Headphones',
  },
  {
    key: 'notifications',
    label: 'Notifications',
    description: 'Typed alerts appear in the bell at the top of your dashboard.',
    readiness: 'live',
    href: '/dashboard',
    icon: 'Bell',
  },
  {
    key: 'profile_settings',
    label: 'Profile & Settings',
    description: 'Personal details, preferences and account settings.',
    readiness: 'live',
    href: '/profile',
    icon: 'UserRound',
  },
];

export function isCampusModuleLive(m: CampusModule): boolean {
  return m.readiness === 'live' && !!m.href;
}

// Accepted module keys are governed by the server (system.module_releases,
// migration 140). A missing flag fails closed.
export const LEARNING_CATALOGUE_MODULE_KEY = 'learning_catalogue';
export const CAREER_HUB_MODULE_KEY = 'career_hub';

export type ModuleFlagMap = Record<string, boolean>;

export function isCampusModuleEnabled(m: CampusModule, flags?: ModuleFlagMap): boolean {
  return isCampusModuleLive(m) && flags?.[m.key] === true;
}

export function isLearningCatalogueEnabled(flags?: ModuleFlagMap): boolean {
  return flags?.[LEARNING_CATALOGUE_MODULE_KEY] === true;
}

export function isCareerHubEnabled(flags?: ModuleFlagMap): boolean {
  return flags?.[CAREER_HUB_MODULE_KEY] === true;
}

export const LEARNING_HUB_MODULE_KEY = 'learning_hub';
export const STUDENT_BENEFITS_MODULE_KEY = 'student_benefits';

export function isLearningHubEnabled(flags?: ModuleFlagMap): boolean {
  return flags?.[LEARNING_HUB_MODULE_KEY] === true;
}

export function isStudentBenefitsEnabled(flags?: ModuleFlagMap): boolean {
  return flags?.[STUDENT_BENEFITS_MODULE_KEY] === true;
}
