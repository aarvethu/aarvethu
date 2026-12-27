// app-shell.tsx — the shared layout shell. Renders once in root layout.tsx.
// Route/role-aware:
//   /login            → bare (no TopBar/app chrome) per the login-page migration.
//   student area      → RoleShell (blue sidebar, route mode) when the logged-in
//                       user is a student (user-directed deviation).
//   console routes    → the matching role's RoleShell (guide/college/admin/
//                       support all share the navy dark-sidebar chrome, tab
//                       mode; user-directed 2026-09-30) when the logged-in user's
//                       role matches the route prefix. Session restoration uses
//                       a headerless loader; logged-out / wrong-role visitors
//                       see RoleGate's denial flow without shell chrome.
//   public routes     → pill TopBar + SiteFooter. This is not an allowlist: any
//                       route that is not a student route, a console route or a
//                       BARE_ROUTE falls through to the public branch below, so
//                       new public pages (the legal/contact/help surfaces —
//                       /privacy, /fees, /support-sla, /contact, /faqs,
//                       /how-it-works — plus /about, /partner,
//                       /partner/founding100, /terms, /refund-policy and the
//                       logged-out /guides and /colleges/* SEO pages) get the
//                       public chrome automatically. The old comment here named
//                       six routes as if they were enumerated in code; they are
//                       not, and a new public route needs no edit to appear
//                       correctly here (only its own layout.tsx metadata and its
//                       sitemap entry).
'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { MOBILE_REQUIRED_EVENT } from '@/lib/api-client';
import { TopBar } from '@/components/top-bar';
import { RoleShell } from '@/components/role-shell';
import { HeaderSearch } from '@/components/header-search';
import { SiteFooter } from '@/components/site-footer';
import { MobileNav } from '@/components/mobile-nav';
import { MobileTabBar } from '@/components/mobile-tab-bar';
import { UIContext } from '@/lib/ui-context';
import { isCareerHubEnabled } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';
import { I } from '@/components/ui/icons';
import { FullScreenLoader } from '@/components/ui/full-screen-loader';
import { STUDENT_SHELL, ROLE_SHELLS } from '@/components/nav-config';
import { CollegeScoreBadge } from '@/features/college/score-badge';
import { useAdminPartnerRequests } from '@/features/admin/hooks';

// Student-domain routes that render inside the student shell (when the user is
// a student). Guide/College/Admin/Support have their own shells (separate areas).
const STUDENT_ROUTES = [
  '/dashboard',
  '/search',
  '/compare',
  '/applications',
  '/apply',
  '/passport',
  '/nila',
  '/academic-grievance',
  '/profile',
  '/colleges/',
  '/saved-colleges',
  '/cutoff-predictor',
  '/guidelines',
  '/guides',
  '/learning',
  '/careers',
  '/membership',
  '/verify',
];

// Console route prefixes → the role whose shell owns the area.
const CONSOLE_ROUTES: { prefix: string; role: 'guide' | 'college' | 'admin' | 'support' }[] = [
  { prefix: '/guide', role: 'guide' },
  { prefix: '/college', role: 'college' },
  { prefix: '/admin', role: 'admin' },
  { prefix: '/support', role: 'support' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { data: moduleFlags } = useModuleFlags(!!user);
  const careerHubEnabled = isCareerHubEnabled(moduleFlags);

  // Pending partner-intake count for the admin sidebar badge. Disabled for
  // every non-admin session, so public pages never call the admin queue.
  const pendingPartnerRequests =
    useAdminPartnerRequests({ status: 'pending' }, user?.role === 'admin').data?.count ?? 0;

  // Reactive-only student mobile-verification gate (user-directed 2026-10-29).
  // A fresh student is no longer proactively redirected to /verify-mobile; the
  // gate is shown only when the server actually answers 428 on a gated route
  // (api-client dispatches MOBILE_REQUIRED_EVENT), mirroring the mobile
  // RootNavigator's `gateTriggered`. The latch clears once the mobile is
  // verified so the student is released the moment the gate is satisfied.
  const [mobileGateTripped, setMobileGateTripped] = useState(false);
  useEffect(() => {
    const onMobileRequired = () => setMobileGateTripped(true);
    window.addEventListener(MOBILE_REQUIRED_EVENT, onMobileRequired);
    return () => window.removeEventListener(MOBILE_REQUIRED_EVENT, onMobileRequired);
  }, []);
  useEffect(() => {
    if (mobileGateTripped && user?.role === 'student' && pathname !== '/verify-mobile') {
      router.replace('/verify-mobile');
    }
  }, [mobileGateTripped, user, pathname, router]);
  useEffect(() => {
    if (mobileGateTripped && user && !user.needs_mobile_verification) {
      setMobileGateTripped(false);
    }
  }, [mobileGateTripped, user]);

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  // Bare routes render no TopBar, nav, modals, or footer: the public login
  // page, mobile verification, and the isolated staff portals (/superadmin,
  // /supportadmin). The former /guide-register route was folded into the public
  // /partner hub, which keeps the normal public chrome.
  const BARE_ROUTES = ['/login', '/register', '/verify-mobile', '/superadmin', '/supportadmin'];
  if (BARE_ROUTES.includes(pathname)) {
    return <>{children}</>;
  }

  const isStudent = user?.role === 'student';
  const isStudentRoute = pathname === '/support' || STUDENT_ROUTES.some((p) => pathname === p || pathname.startsWith(p));
  const consoleMatch = CONSOLE_ROUTES.find(
    (r) => !(r.prefix === '/support' && pathname === '/support') &&
      (pathname === r.prefix || pathname.startsWith(r.prefix + '/'))
  );
  const isAuthGatedArea = !!consoleMatch || isStudentRoute;

  if (loading && isAuthGatedArea) {
    return <FullScreenLoader />;
  }

  // Student area → RoleShell (blue sidebar, route mode), no TopBar.
  if (isStudent && isStudentRoute) {
    return (
      <UIContext.Provider
        value={{
          openLogin: () => router.push('/login'),
          openRegister: () => router.push('/login'),
        }}
      >
        {/* The search page owns its own hero search pill — no header search there. */}
        <RoleShell
          {...STUDENT_SHELL}
          navMode="route"
          headerMode="band"
          headerSearch={pathname === '/search' ? undefined : <HeaderSearch />}
          user={user}
          onLogout={handleLogout}
          bottomNav={<MobileTabBar />}
        >
          {children}
        </RoleShell>
      </UIContext.Provider>
    );
  }

  // Console routes: when the logged-in user's role matches the route prefix,
  // render that role's shell (tab mode).
  if (consoleMatch && user && user.role === consoleMatch.role) {
    const cfg = ROLE_SHELLS[consoleMatch.role];
    return (
      <UIContext.Provider
        value={{
          openLogin: () => router.push('/login'),
          openRegister: () => router.push('/login'),
        }}
      >
        <Suspense fallback={null}>
          <RoleShell
            {...cfg}
            navMode="tab"
            headerMode="floating"
            user={user}
            onLogout={handleLogout}
            headerExtra={consoleMatch.role === 'college' ? <CollegeScoreBadge /> : undefined}
            navBadges={
              consoleMatch.role === 'admin' && pendingPartnerRequests > 0
                ? { 'colleges:requests': pendingPartnerRequests }
                : undefined
            }
          >
            {children}
          </RoleShell>
        </Suspense>
      </UIContext.Provider>
    );
  }

  // RoleGate owns logged-out and wrong-role console states. Keep them bare so
  // auth-gated routes never flash or retain public/legacy header chrome.
  if (consoleMatch) {
    return (
      <UIContext.Provider
        value={{
          openLogin: () => router.push('/login'),
          openRegister: () => router.push('/login'),
        }}
      >
        {children}
      </UIContext.Provider>
    );
  }

  // Everything else (public + logged-out/wrong-role student routes) keeps the
  // single public pill TopBar. The footer shows on every non-console, non-login
  // surface — including public SEO college profiles (/colleges/*), which used to
  // render a header with no footer (user-directed, §6.1ar).
  const showFooter = !consoleMatch && !BARE_ROUTES.includes(pathname);

  // Public routes (non-logged-in) use the SAME single pill header as the home
  // page (§6.1c). The pill is a transparent FIXED bar floating over the hero, so
  // public pages pad their content down to clear it (pt-28) instead of letting
  // it slide underneath. Logged-in role shells never render a TopBar (no header).

  const mobileLinks =
    user?.role === 'student'
      ? [
          { label: 'Home', path: '/dashboard', icon: <I.Home size={18} />, onClick: () => router.push('/dashboard') },
          { label: 'Search', path: '/search', icon: <I.Search size={18} />, onClick: () => router.push('/search') },
          { label: 'Applications', path: '/applications', icon: <I.File size={18} />, onClick: () => router.push('/applications') },
          { label: 'Compare', path: '/compare', icon: <I.Columns size={18} />, onClick: () => router.push('/compare') },
          { label: 'Learning', path: '/learning', icon: <I.BookOpen size={18} />, onClick: () => router.push('/learning') },
          ...(careerHubEnabled
            ? [{ label: 'Careers', path: '/careers', icon: <I.Briefcase size={18} />, onClick: () => router.push('/careers') }]
            : []),
          { label: 'Membership', path: '/membership', icon: <I.BadgeCheck size={18} />, onClick: () => router.push('/membership') },
          { label: 'Verify a certificate', path: '/verify', icon: <I.ShieldCheck size={18} />, onClick: () => router.push('/verify') },
          { label: 'Profile', path: '/profile?tab=personal', icon: <I.Users size={18} />, onClick: () => router.push('/profile?tab=personal') },
        ]
      : [
          { label: 'Home', path: '/', icon: <I.Home size={18} />, onClick: () => router.push('/') },
          { label: 'About', path: '/about', icon: <I.Info size={18} />, onClick: () => router.push('/about') },
          { label: 'Learning', path: '/learning', icon: <I.BookOpen size={18} />, onClick: () => router.push('/learning') },
          ...(careerHubEnabled
            ? [{ label: 'Careers', path: '/careers', icon: <I.Briefcase size={18} />, onClick: () => router.push('/careers') }]
            : []),
          { label: 'Membership', path: '/membership', icon: <I.BadgeCheck size={18} />, onClick: () => router.push('/membership') },
          { label: 'Verify a certificate', path: '/verify', icon: <I.ShieldCheck size={18} />, onClick: () => router.push('/verify') },
          { label: 'Terms', path: '/terms', icon: <I.File size={18} />, onClick: () => router.push('/terms') },
          { label: 'Partner With Us', path: '/partner', icon: <I.Briefcase size={18} />, onClick: () => router.push('/partner') },
          { label: 'Founding 100+', path: '/partner/founding100', icon: <I.Briefcase size={18} />, onClick: () => router.push('/partner/founding100') },
        ];

  return (
    <UIContext.Provider
      value={{
        openLogin: () => router.push('/login'),
        openRegister: () => router.push('/login'),
      }}
    >
      <TopBar
        session={user}
        onLogin={() => router.push('/login')}
        onOpenMobileNav={() => setMobileNavOpen(true)}
      />
      <main className={pathname === '/' ? undefined : 'pt-28'}>{children}</main>
      {showFooter && <SiteFooter />}
      <MobileNav
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        brand="AARVETHU"
        links={mobileLinks}
      />
    </UIContext.Provider>
  );
}
