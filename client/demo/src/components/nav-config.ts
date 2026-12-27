// nav-config.ts — per-role sidebar configuration for the shared <RoleShell>.
// One config per role (student/guide/college/admin/support): theme, nav items, role
// label, home path, and the localStorage collapse key. Each nav item is
// { id, label, icon, group? } — the id is the active-matching key (a route path
// for the student shell, a ?tab= value for the three consoles) and the
// navigation target (route or tab) is decided by RoleShell's navMode.
//
// The nav item ids for the consoles are EXACTLY the existing tab ids in each
// area (CollegeArea TABS / AdminArea TABS / SupportArea TABS) — the tab strip
// was the behavioral source of truth, so the sidebar items map 1:1 to it.
import { ShellTheme } from '@/lib/tokens';
import { I } from '@/components/ui/icons';

export type NavIcon = (p: { size?: number; color?: string }) => React.ReactElement;

export type ShellNavItem = {
  id: string;
  label: string;
  icon: NavIcon;
  group?: string;
  // Optional navigation target for route-mode shells; defaults to id. (Student
  // Profile routes to /profile?tab=personal while its active-id stays /profile.)
  target?: string;
  // Tab-mode hub sub-tab: the sidebar pushes ?tab=<id>&sub=<sub> and the row is
  // active only when &sub= matches (RoleShell subDefaults fills the default).
  sub?: string;
};

export type RoleShellConfig = {
  theme: ShellTheme;
  nav: ShellNavItem[];
  roleLabel: string;
  homePath: string;
  storageKey: string;
  subDefaults?: Record<string, string>;
};

export const STUDENT_SHELL: RoleShellConfig = {
  theme: 'navy',
  roleLabel: 'Student',
  homePath: '/dashboard',
  storageKey: 'sidebar-collapsed:student',
  nav: [
    { id: '/dashboard', label: 'Dashboard', icon: I.Home },
    { id: '/search', label: 'Search', icon: I.Search },
    { id: '/compare', label: 'Compare', icon: I.Columns },
    { id: '/applications', label: 'Applications', icon: I.File },
    { id: '/passport', label: 'Admission Passport', icon: I.ShieldCheck },
    { id: '/cutoff-predictor', label: 'Cutoff Predictor', icon: I.TrendingUp },
    { id: '/saved-colleges', label: 'Saved Colleges', icon: I.Heart },
    { id: '/guides', label: 'Student Guide', icon: I.Users },
    { id: '/guidelines', label: 'Support Guidelines', icon: I.Info },
    { id: '/profile', label: 'Profile', icon: I.Users, target: '/profile?tab=personal' },
  ],
};

// Bottom tab bar config for the student area (§6.1o). Single source of truth
// for the <md fixed tab bar (mobile-tab-bar.tsx) — same target routes as the
// student shell's top-level items. The drawer keeps the secondary items
// (Cutoff Predictor / Saved Colleges / Guidelines / Logout).
export const STUDENT_BOTTOM_TABS: ShellNavItem[] = [
  { id: '/dashboard', label: 'Home', icon: I.Home },
  { id: '/search', label: 'Search', icon: I.Search },
  { id: '/compare', label: 'Compare', icon: I.Columns },
  { id: '/applications', label: 'Applications', icon: I.File },
  { id: '/profile', label: 'Profile', icon: I.Users, target: '/profile?tab=personal' },
];

// Student Guide console — Phase 1 establishes the role shell and deep links;
// each module is filled by the subsequent consultant-platform phases.
export const GUIDE_SHELL: RoleShellConfig = {
  // Unified navy console sidebar — same chrome as the College portal
  // (user-directed 2026-09-30).
  theme: 'navy',
  roleLabel: 'Student Guide',
  homePath: '/guide/dashboard',
  storageKey: 'sidebar-collapsed:guide',
  nav: [
    { id: 'dashboard', label: 'Dashboard', icon: I.Home },
    { id: 'leads', label: 'Leads', icon: I.Users },
    { id: 'offers', label: 'Offers', icon: I.Tag },
    { id: 'my-colleges', label: 'My Colleges', icon: I.MapPin },
    { id: 'wallet', label: 'Wallet', icon: I.Wallet },
    { id: 'crm', label: 'Students', icon: I.Users },
    { id: 'assist', label: 'Assist Workspace', icon: I.Bookmark },
    { id: 'verification', label: 'Verification', icon: I.Shield },
    { id: 'profile', label: 'Profile', icon: I.Users },
    { id: 'referrals', label: 'Student Connect', icon: I.Link },
    { id: 'invoices', label: 'Payable Invoices', icon: I.Wallet },
    { id: 'external-admissions', label: 'External Admissions', icon: I.Bookmark },
    { id: 'sla', label: 'SLA Tasks', icon: I.Shield },
  ],
};

// College console — unified editable profile plus operational consoles.
// Insights→Analytics sits at the top, above Portal→Overview (user-directed).
// Ids match CollegeArea TABS exactly.
export const COLLEGE_SHELL: RoleShellConfig = {
  theme: 'navy',
  roleLabel: 'College Partner',
  homePath: '/college/dashboard',
  storageKey: 'sidebar-collapsed:college',
  nav: [
    { id: 'analytics', label: 'Analytics', icon: I.TrendingUp, group: 'Insights' },
    { id: 'sponsor', label: 'Sponsorship', icon: I.Rocket, group: 'Insights' },
    { id: 'billing', label: 'Billing', icon: I.Wallet, group: 'Insights' },
    { id: 'growth', label: 'Growth', icon: I.Award, group: 'Insights' },
    { id: 'overview', label: 'Overview', icon: I.Home, group: 'Portal' },
    { id: 'profile', label: 'My Profile', icon: I.Users, group: 'Portal' },
    { id: 'applications', label: 'Applications', icon: I.Send, group: 'Operations' },
    { id: 'admissions', label: 'Admissions', icon: I.CheckCircle, group: 'Operations' },
    { id: 'seats', label: 'Seats', icon: I.CheckCircle, group: 'Operations' },
    { id: 'reviews', label: 'Reviews', icon: I.Star, group: 'Operations' },
    { id: 'questions', label: 'Questions', icon: I.Chat, group: 'Operations' },
    { id: 'guide-offers', label: 'Guide Offers', icon: I.Users, group: 'Operations' },
    { id: 'guide-requests', label: 'Guide Requests', icon: I.Shield, group: 'Operations' },
    { id: 'lead-requests', label: 'Leads', icon: I.Users, group: 'Operations' },
    { id: 'external-admissions', label: 'External Admissions', icon: I.Bookmark, group: 'Operations' },
    { id: 'compliance', label: 'Compliance', icon: I.Shield, group: 'Compliance' },
    { id: 'grievances', label: 'Academic Grievances', icon: I.Scale, group: 'Compliance' },
    { id: 'certificate-returns', label: 'Certificate Returns', icon: I.Send, group: 'Compliance' },
    { id: 'refund-centre', label: 'Refund Centre', icon: I.Wallet, group: 'Compliance' },
    { id: 'waiting-list', label: 'Waiting List', icon: I.Users, group: 'Compliance' },
  ],
};

// Admin console — grouped into sections (user-directed 2026-10-13). The ids
// are unchanged, so every ?tab= deep link still resolves; only the sidebar
// gains group headers (RoleShell already renders them for the college shell).
export const ADMIN_SHELL: RoleShellConfig = {
  // Unified navy console sidebar — same chrome as the College portal
  // (user-directed 2026-09-30).
  theme: 'navy',
  roleLabel: 'Super Admin',
  homePath: '/admin/dashboard',
  storageKey: 'sidebar-collapsed:admin',
  subDefaults: { colleges: 'directory', catalog: 'categories' },
  nav: [
    { id: 'overview', label: 'Overview', icon: I.Home, group: 'Overview' },
    { id: 'analytics', label: 'Analytics', icon: I.TrendingUp, group: 'Overview' },

    { id: 'students', label: 'Students', icon: I.Users, group: 'Pipeline' },
    { id: 'applications', label: 'Applications', icon: I.Send, group: 'Pipeline' },
    { id: 'payments', label: 'Payments', icon: I.Wallet, group: 'Pipeline' },
    { id: 'trust', label: 'Trust & Payouts', icon: I.Shield, group: 'Pipeline' },
    { id: 'pricing', label: 'Pricing Master', icon: I.IndianRupee, group: 'Pipeline' },
    { id: 'contracts', label: 'Partner Contracts', icon: I.File, group: 'Pipeline' },

    // College Hub — one tab id (`colleges`) with sub-tabs; legacy ?tab= ids
    // (colleges, requests, guide-routing) router.replace into these.
    { id: 'colleges', sub: 'directory', label: 'College Directory', icon: I.Building, group: 'Colleges Hub' },
    { id: 'colleges', sub: 'requests', label: 'College Requests', icon: I.Clipboard, group: 'Colleges Hub' },
    { id: 'colleges', sub: 'guide-routing', label: 'Guide Routing', icon: I.Send, group: 'Colleges Hub' },

    // Catalog & Schema — one tab id (`catalog`) with sub-tabs; legacy ?tab= ids
    // (categories, courses, schema, sponsor-campaigns) router.replace here.
    { id: 'catalog', sub: 'categories', label: 'Categories', icon: I.Layers, group: 'Catalog & Schema' },
    // Course Catalog (migration 086) — the platform-owned degree + branch +
    // shortform vocabulary. It lives beside Categories because it plays the same
    // role: colleges PICK from what this screen defines, they never invent it.
    { id: 'catalog', sub: 'courses', label: 'Course Catalog', icon: I.BookOpen, group: 'Catalog & Schema' },
    { id: 'catalog', sub: 'schema', label: 'Profile Schema', icon: I.Layers, group: 'Catalog & Schema' },
    { id: 'catalog', sub: 'sponsor-campaigns', label: 'Sponsor Campaigns', icon: I.Rocket, group: 'Catalog & Schema' },

    { id: 'growth', label: 'Growth', icon: I.Award, group: 'Growth & Landing' },
    { id: 'guideverification', label: 'Guide Verification', icon: I.Shield, group: 'Growth & Landing' },
    { id: 'partners', label: 'Landing Page', icon: I.Globe, group: 'Growth & Landing' },
    { id: 'partner-kyc', label: 'Partner Verification', icon: I.Shield, group: 'Growth & Landing' },
    { id: 'partner-publications', label: 'Publication Queue', icon: I.File, group: 'Growth & Landing' },

    { id: 'reviews', label: 'Reviews', icon: I.Star, group: 'Engagement' },
    { id: 'questions', label: 'Questions', icon: I.Chat, group: 'Engagement' },
    { id: 'external-approvals', label: 'External Approvals', icon: I.Bookmark, group: 'Engagement' },
    { id: 'external-disputes', label: 'External Disputes', icon: I.Alert, group: 'Engagement' },
    { id: 'nila-unanswered', label: 'NILA Queries', icon: I.Lightbulb, group: 'Engagement' },
    { id: 'nila', label: 'NILA KB', icon: I.Lightbulb, group: 'Engagement' },
    { id: 'sla', label: 'SLA Settings', icon: I.Shield, group: 'Engagement' },
    { id: 'sla-appeals', label: 'SLA Appeals', icon: I.Scale, group: 'Engagement' },
    { id: 'learning', label: 'Learning Hub', icon: I.BookOpen, group: 'Engagement' },
    { id: 'career', label: 'Career Hub', icon: I.Award, group: 'Engagement' },

    { id: 'incidents', label: 'Incidents', icon: I.Alert, group: 'Safety' },
    { id: 'audit-log', label: 'Audit Log', icon: I.Clipboard, group: 'Safety' },

    { id: 'releases', label: 'Feature controls', icon: I.Rocket, group: 'Access' },
    { id: 'users', label: 'Staff', icon: I.Users, group: 'Access' },
    { id: 'loginattempts', label: 'Login Attempts', icon: I.Alert, group: 'Access' },

    // Site Pages (migrations 083/084) — the DB-editable public documents. One
    // sidebar row and one ?tab= id per page, so each has a deep link
    // (/admin/dashboard?tab=site-privacy) and its own independent canvas.
    { id: 'site-contact', label: 'Contact & Grievances', icon: I.Mail, group: 'Site Pages' },
    { id: 'site-terms', label: 'Terms & Conditions', icon: I.File, group: 'Site Pages' },
    { id: 'site-privacy', label: 'Privacy Notice', icon: I.Shield, group: 'Site Pages' },
    { id: 'site-refund', label: 'Refund Policy', icon: I.Rotate, group: 'Site Pages' },
    { id: 'site-fees', label: 'Fee & Charges', icon: I.IndianRupee, group: 'Site Pages' },
    { id: 'site-sla', label: 'Service Levels', icon: I.CheckCircle, group: 'Site Pages' },
    { id: 'site-guide-agreement', label: 'Guide Agreement', icon: I.File, group: 'Site Pages' },
  ],
};

// Support console — 3 tabs, flat. Ids match SupportArea TABS exactly.
export const SUPPORT_SHELL: RoleShellConfig = {
  // Unified navy console sidebar — same chrome as the College portal
  // (user-directed 2026-09-30).
  theme: 'navy',
  roleLabel: 'Support / Admin',
  homePath: '/support/dashboard',
  storageKey: 'sidebar-collapsed:support',
  nav: [
    { id: 'colleges', label: 'College Management', icon: I.Building },
    { id: 'guides', label: 'Guides', icon: I.Users },
    { id: 'sponsor-campaigns', label: 'Sponsor Campaigns', icon: I.Rocket },
    { id: 'questions', label: 'Questions', icon: I.Chat },
    { id: 'reviews', label: 'Reviews', icon: I.Star },
    { id: 'kyc', label: 'KYC Queue', icon: I.Shield },
    { id: 'partner-kyc', label: 'Partner Verification', icon: I.Shield },
    { id: 'sla', label: 'SLA Queue', icon: I.Clipboard },
    { id: 'refunds', label: 'Refund Queue', icon: I.IndianRupee },
    { id: 'creatives', label: 'Creatives', icon: I.Camera },
    { id: 'disputes', label: 'Credit Disputes', icon: I.Wallet },
    { id: 'external', label: 'External Admissions', icon: I.Bookmark },
    { id: 'external-disputes', label: 'External Disputes', icon: I.Alert },
    { id: 'grievances', label: 'Academic Grievances', icon: I.Scale },
    { id: 'nila', label: 'NILA Review', icon: I.Lightbulb },
    { id: 'sla', label: 'Application SLA', icon: I.Shield },
  ],
};

export const ROLE_SHELLS: Record<string, RoleShellConfig> = {
  student: STUDENT_SHELL,
  guide: GUIDE_SHELL,
  college: COLLEGE_SHELL,
  admin: ADMIN_SHELL,
  support: SUPPORT_SHELL,
};
