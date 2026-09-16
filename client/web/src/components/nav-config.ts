// nav-config.ts — per-role sidebar configuration for the shared <RoleShell>.
// One config per role (student/college/admin/support): theme, nav items, role
// label, home path, and the localStorage collapse key. Each nav item is
// { id, label, icon, group? } — the id is the active-matching key (a route path
// for the student shell, a ?tab= value for the three consoles) and the
// navigation target (route or tab) is decided by RoleShell's navMode.
//
// The nav item ids for the consoles are EXACTLY the existing tab ids in each
// area (CollegeArea TABS / AdminArea TABS / SupportArea TABS) — the tab strip
// was the behavioral source of truth, so the sidebar items map 1:1 to it.
import { SHELL_THEMES, ShellTheme } from '@/lib/tokens';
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
};

export type RoleShellConfig = {
  theme: ShellTheme;
  nav: ShellNavItem[];
  roleLabel: string;
  homePath: string;
  storageKey: string;
};

export const STUDENT_SHELL: RoleShellConfig = {
  theme: 'blue',
  roleLabel: 'Student',
  homePath: '/dashboard',
  storageKey: 'sidebar-collapsed:student',
  nav: [
    { id: '/dashboard', label: 'Dashboard', icon: I.Home },
    { id: '/search', label: 'Search', icon: I.Search },
    { id: '/compare', label: 'Compare', icon: I.Columns },
    { id: '/applications', label: 'Applications', icon: I.File },
    { id: '/cutoff-predictor', label: 'Cutoff Predictor', icon: I.TrendingUp },
    { id: '/saved-colleges', label: 'Saved Colleges', icon: I.Heart },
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

// College console — 16 tabs, grouped Insights / Portal / Operations.
// Insights→Analytics sits at the top, above Portal→Overview (user-directed).
// Ids match CollegeArea TABS exactly.
export const COLLEGE_SHELL: RoleShellConfig = {
  theme: 'orange',
  roleLabel: 'College Partner',
  homePath: '/college/dashboard',
  storageKey: 'sidebar-collapsed:college',
  nav: [
    { id: 'analytics', label: 'Analytics', icon: I.TrendingUp, group: 'Insights' },
    { id: 'overview', label: 'Overview', icon: I.Home, group: 'Portal' },
    { id: 'profile', label: 'Profile', icon: I.Users, group: 'Portal' },
    { id: 'courses', label: 'Courses', icon: I.File, group: 'Portal' },
    { id: 'admission', label: 'Admission', icon: I.Clipboard, group: 'Portal' },
    { id: 'placement', label: 'Placement', icon: I.Briefcase, group: 'Portal' },
    { id: 'startup', label: 'Startup', icon: I.Rocket, group: 'Portal' },
    { id: 'career', label: 'Career', icon: I.ShieldCheck, group: 'Portal' },
    { id: 'hostel', label: 'Hostel', icon: I.Bed, group: 'Portal' },
    { id: 'food', label: 'Food', icon: I.Utensils, group: 'Portal' },
    { id: 'infrastructure', label: 'Infrastructure', icon: I.Building, group: 'Portal' },
    { id: 'applications', label: 'Applications', icon: I.Send, group: 'Operations' },
    { id: 'seats', label: 'Seats', icon: I.CheckCircle, group: 'Operations' },
    { id: 'reviews', label: 'Reviews', icon: I.Star, group: 'Operations' },
    { id: 'questions', label: 'Questions', icon: I.Chat, group: 'Operations' },
    { id: 'documents', label: 'Documents', icon: I.Upload, group: 'Operations' },
  ],
};

// Admin console — 10 tabs, flat. Ids match AdminArea TABS exactly.
export const ADMIN_SHELL: RoleShellConfig = {
  theme: 'purple',
  roleLabel: 'Super Admin',
  homePath: '/admin/dashboard',
  storageKey: 'sidebar-collapsed:admin',
  nav: [
    { id: 'overview', label: 'Overview', icon: I.Home },
    { id: 'students', label: 'Students', icon: I.Users },
    { id: 'colleges', label: 'Colleges', icon: I.Building },
    { id: 'applications', label: 'Applications', icon: I.Send },
    { id: 'payments', label: 'Payments', icon: I.Wallet },
    { id: 'reviews', label: 'Reviews', icon: I.Star },
    { id: 'questions', label: 'Questions', icon: I.Chat },
    { id: 'documents', label: 'Documents', icon: I.Upload },
    { id: 'analytics', label: 'Analytics', icon: I.TrendingUp },
    { id: 'auditlogs', label: 'Audit Logs', icon: I.Lock },
  ],
};

// Support console — 3 tabs, flat. Ids match SupportArea TABS exactly.
export const SUPPORT_SHELL: RoleShellConfig = {
  theme: 'purple',
  roleLabel: 'Support / Admin',
  homePath: '/support/dashboard',
  storageKey: 'sidebar-collapsed:support',
  nav: [
    { id: 'questions', label: 'Questions', icon: I.Chat },
    { id: 'reviews', label: 'Reviews', icon: I.Star },
    { id: 'documents', label: 'Documents', icon: I.Upload },
  ],
};

export const ROLE_SHELLS: Record<string, RoleShellConfig> = {
  student: STUDENT_SHELL,
  college: COLLEGE_SHELL,
  admin: ADMIN_SHELL,
  support: SUPPORT_SHELL,
};

export { SHELL_THEMES };
