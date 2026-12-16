// role-shell.tsx — the shared HiCore-style role shell: fixed left sidebar +
// floating content card (user-directed deviation). Generalizes the student
// shell (previously student-shell.tsx) into ONE themable component used by all
// five roles. Geometry/logic are byte-identical to the battle-tested student
// shell; only the colors and nav are parameterized:
//
//   ONE <aside> serves both the ≥md sidebar AND the <md overlay drawer (HiCore
//   pattern): always mounted, fixed inset-y-0 left-0, slides with a pure-CSS
//   transform on mobile; the same nav + brand + footer highlight in both.
//   Desktop preserves the continuous role backdrop; mobile paints an opaque
//   surface so page content never shows through the open navigation drawer.
//   Collapse (72px) applies on desktop only; the mobile drawer is always 224px
//   expanded with labels. A sticky hamburger (top-left inside the content card)
//   opens the drawer on <md; a real backdrop button + Escape close it.
//   Content  <main> is the scroll container at every size: full-bleed 100dvh on
//            <md (rounded-none border-0, fixes the tall-page clip bug), floating
//            card on ≥md (12px insets, left = sidebar width, rounded-2xl border).
//   Notification bell renders as a floating pill top-right inside the card.
//
//   navMode: 'route' — active by pathname, nav pushes routes (student shell).
//            'tab'    — active by ?tab= search param, nav pushes '?tab=<id>'
//                       with scroll:false (college/admin/support consoles; deep
//                       linkable). Defaults active to the first nav item.
//
//   bottomNav (optional, §6.1o): a fixed bottom tab bar (student, <md). When
//   present the mobile content <main> is padded by BOTTOM_NAV + SAFE_BOTTOM so
//   the last row clears the bar; desktop padding is untouched.
'use client';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { T, C, SHELL_THEMES, SAFE_TOP, SAFE_BOTTOM, BOTTOM_NAV } from '@/lib/tokens';
import type { ShellTheme } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { NotificationBell } from '@/components/notification-bell';
import type { ShellNavItem } from '@/components/nav-config';
import logoUrl from '@/assets/logo.webp';

type ShellUser = {
  name?: string;
  role?: string;
};

const EXPANDED = 224;
const COLLAPSED = 72;

export function RoleShell({
  theme,
  nav,
  navMode,
  roleLabel,
  homePath,
  storageKey,
  user,
  onLogout,
  bottomNav,
  headerExtra,
  navBadges,
  headerMode = 'band',
  headerSearch,
  children,
}: {
  theme: ShellTheme;
  nav: ShellNavItem[];
  navMode: 'route' | 'tab';
  roleLabel: string;
  homePath: string;
  storageKey: string;
  user?: ShellUser | null;
  onLogout: () => void;
  // Optional fixed bottom tab bar (student, <md). When present, the mobile
  // content <main> is padded by BOTTOM_NAV + SAFE_BOTTOM so the last row
  // clears the bar (§6.1o). Desktop padding is untouched.
  bottomNav?: React.ReactNode;
  // Optional node rendered in the sticky top row, left of the notification bell
  // (used by the college shell for the AARVETHU Score pill).
  headerExtra?: React.ReactNode;
  // Optional per-nav-item counts, rendered as a pill on the matching row
  // (the admin Partner Requests row uses this for its pending intake count).
  navBadges?: Record<string, number>;
  // 'band' (default, student): the sticky top band renders on all sizes and, on
  // desktop, is filled by headerSearch (left) + the bell cluster (right).
  // 'floating' (consoles): the band renders on <md only; on ≥md it is replaced
  // by an absolutely-positioned bell/headerExtra cluster that overlays the
  // content card's top padding zone, so the empty band no longer reserves space.
  headerMode?: 'band' | 'floating';
  // Optional search control rendered inside the sticky band (student search box).
  headerSearch?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);

  const th = SHELL_THEMES[theme];
  // Dark-sidebar chrome (college enterprise rebrand). Falls back to the
  // light-shell colors when a theme has no sidebar palette.
  const darkSidebar = !!th.sidebarBg;
  const navText = darkSidebar ? th.sidebarText : T.ink;
  const navMuted = darkSidebar ? th.sidebarMuted : T.muted;
  const navHairline = darkSidebar ? th.sidebarHairline : th.hairline;
  const navActiveText = darkSidebar ? '#FFFFFF' : th.activeText;
  const navActiveIcon = darkSidebar ? '#FFFFFF' : th.primary;

  // Active nav id: for 'route' it is the pathname; for 'tab' it is the ?tab=
  // search param, defaulting to the first nav item.
  const activeId =
    navMode === 'route'
      ? pathname
      : (searchParams.get('tab') ?? nav[0]?.id ?? '');

  // Hydration-flash guard: keep SSR/first-paint on today's desktop-only flex,
  // then (post-hydration) drive the single aside's transform from JS state.
  useEffect(() => setMounted(true), []);

  // HiCore isMobile mechanism (matchMedia breakpoint == Tailwind `md`).
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Persist collapse state (HiCore does the same via localStorage).
  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);
    if (stored !== null) setCollapsed(stored === '1');
  }, [storageKey]);
  useEffect(() => {
    window.localStorage.setItem(storageKey, collapsed ? '1' : '0');
  }, [collapsed, storageKey]);

  // Close the mobile drawer on navigation and on breakpoint change.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname, isMobile]);

  // Escape-to-close the mobile drawer (a11y upgrade over HiCore).
  useEffect(() => {
    if (!mobileNavOpen || !isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen, isMobile]);

  // Lock body scroll while the mobile drawer is open (restore the prior value).
  useEffect(() => {
    if (!mobileNavOpen || !isMobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen, isMobile]);

  // Collapse applies on desktop only; the mobile drawer is always expanded.
  const sidebarCollapsed = !isMobile && collapsed;
  const sidebarWidth = sidebarCollapsed ? COLLAPSED : EXPANDED;
  const isMobileDrawer = isMobile && mobileNavOpen;

  function select(item: ShellNavItem) {
    if (navMode === 'route') {
      router.push(item.target ?? item.id);
    } else {
      router.push(`?tab=${item.id}`, { scroll: false });
    }
  }

  // Motion budget: springs honour the OS preference (Rule 12).
  const reduceMotion = useReducedMotion();
  const navSpring = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 420, damping: 34 };

  return (
    <div className="aur-shell-backdrop h-[100dvh] overflow-hidden" style={{ background: th.backdrop }}>
      {/* ===== Single aside: ≥md sidebar AND <md overlay drawer ===== */}
      <motion.aside
        id="role-navigation-drawer"
        aria-label={`${roleLabel} navigation`}
        inert={isMobile && !mobileNavOpen ? true : undefined}
        className={`flex fixed inset-y-0 left-0 flex-col transition-[width] duration-300 ease-in-out overflow-hidden z-50 md:z-30 ${mounted ? '' : 'hidden md:flex'} ${isMobile && !mobileNavOpen ? 'pointer-events-none' : ''}`}
        initial={false}
        animate={{ x: isMobile && !mobileNavOpen ? '-100%' : 0 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 32 }}
        style={{
          // On mobile the drawer width derives from the viewport (never larger
          // than the screen), on desktop it is the fixed sidebar width.
          width: isMobile ? 'min(224px, 80vw)' : sidebarWidth,
          paddingTop: isMobile ? SAFE_TOP : undefined,
          background: darkSidebar ? th.sidebarBg : (isMobile ? 'hsl(var(--lumina-card))' : 'transparent'),
          borderRight: isMobile ? `1px solid ${darkSidebar ? navHairline : 'hsl(var(--lumina-border))'}` : undefined,
          boxShadow: isMobile ? 'var(--aur-elev-2)' : undefined,
        }}
      >
        {/* Brand header + collapse/close toggle */}
        <div className="flex items-center justify-between h-14 px-3 border-b" style={{ borderColor: navHairline }}>
          {!sidebarCollapsed && (
            <button
              className="aur-interactive flex items-center gap-2 rounded-full bg-lumina-card py-1.5 pl-1.5 pr-3 shadow-md border"
              onClick={() => router.push(homePath)}
              style={{ color: 'hsl(var(--lumina-foreground))', borderColor: 'hsl(var(--lumina-border))' }}
            >
              <Image
                src={logoUrl}
                alt="AARVETHU"
                width={146}
                height={40}
                className="h-10 w-auto object-contain"
              />
            </button>
          )}
          <button
            onClick={() => (isMobile ? setMobileNavOpen(false) : setCollapsed(!collapsed))}
            className={`aur-interactive flex items-center justify-center rounded-full h-8 w-8 shadow-md border ${sidebarCollapsed ? 'mx-auto' : ''}`}
            aria-label={isMobile ? 'Close sidebar' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={isMobile ? mobileNavOpen : !collapsed}
            style={{ background: 'hsl(var(--lumina-card) / 0.95)', color: 'hsl(var(--lumina-foreground))', borderColor: 'hsl(var(--lumina-border))' }}
          >
            {isMobile ? (
              <I.X size={16} />
            ) : (
              <motion.span
                className="inline-flex"
                initial={false}
                animate={{ rotate: collapsed ? -90 : 90 }}
                transition={navSpring}
              >
                <I.ChevronDown size={16} />
              </motion.span>
            )}
          </button>
        </div>

        {/* Nav — one shared sliding highlight (layoutId) replaces the former
            static per-item tint, so the active row glides between sections. */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {nav.map((n, i) => {
            const active = activeId === n.id;
            const badgeCount = navBadges?.[n.id] ?? 0;
            const showGroup = !sidebarCollapsed && n.group && nav[i - 1]?.group !== n.group;
            return (
              <div key={n.id} className="mb-1">
                {showGroup && (
                  <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: navMuted }}>
                    {n.group}
                  </p>
                )}
                <button
                  onClick={() => select(n)}
                  title={sidebarCollapsed ? (badgeCount > 0 ? `${n.label} · ${badgeCount} pending` : n.label) : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`aur-interactive relative flex items-center gap-3 w-full px-3 py-3 rounded-xl text-sm font-semibold ${sidebarCollapsed ? 'justify-center' : ''}`}
                  style={{ color: active ? navActiveText : navText }}
                >
                  {active && (
                    <motion.span
                      layoutId={`role-nav-active-${theme}`}
                      className="pointer-events-none absolute inset-0 rounded-xl"
                      style={{ background: th.soft, border: `1px solid ${th.border}` }}
                      transition={navSpring}
                    />
                  )}
                  <span className="relative z-[1] inline-flex">
                    <n.icon size={19} color={active ? navActiveIcon : navMuted} />
                  </span>
                  {sidebarCollapsed && badgeCount > 0 && (
                    <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full" style={{ background: th.primary }} />
                  )}
                  {!sidebarCollapsed && <span className="relative z-[1] truncate">{n.label}</span>}
                  {!sidebarCollapsed && badgeCount > 0 && (
                    <span
                      className="relative z-[1] ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ background: th.primary }}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </nav>

        {/* Sidebar footer: name/role + logout pinned bottom */}
        <div className="border-t p-3" style={{ borderColor: navHairline }}>
          {!sidebarCollapsed && (
            <p className="text-xs font-semibold mb-2 px-1 truncate" style={{ color: navText }}>
              {user?.name || roleLabel} · {roleLabel}
            </p>
          )}
          <button
            onClick={() => { setMobileNavOpen(false); onLogout(); }}
            className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-semibold hover:opacity-80 ${sidebarCollapsed ? 'justify-center' : ''}`}
            style={{ color: C.danger }}
          >
            <I.LogOut size={19} color={C.danger} />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </div>
      </motion.aside>

      {/* Backdrop button — closes the drawer on <md */}
      {isMobileDrawer && (
        <button
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/45"
          aria-label="Close navigation drawer"
        />
      )}

      {/* ===== Content card ===== */}
      <main
        className={`md:rounded-2xl md:border md:shadow-sm md:fixed md:inset-y-0 overflow-y-auto ${isMobile ? 'h-[100dvh] rounded-none border-0' : 'min-h-full md:min-h-0'}`}
        style={
          isMobile
            ? { paddingBottom: bottomNav ? `calc(${BOTTOM_NAV} + ${SAFE_BOTTOM})` : SAFE_BOTTOM, background: th.backdrop }
            : { left: sidebarWidth, right: 12, top: 12, bottom: 12, borderColor: T.border, background: th.backdrop }
        }
      >
        <div className="min-h-full flex flex-col">
          {/* Sticky top row: mobile hamburger (left) + headerSearch (student) +
              notification pill (right). In 'floating' mode this row is <md-only
              and desktop uses the overlay cluster below instead. */}
          <div
            className={`sticky top-0 z-20 items-center gap-3 px-4 pt-3 pb-2 ${headerMode === 'band' ? 'flex' : 'flex md:hidden'}`}
            style={{
              // Opaque so page content never shows through behind the Menu and
              // notification controls; safe-area top keeps it clear of notches.
              // Matches the portal tint so the sticky row melts into the shell.
              background: isMobile ? th.backdrop : 'transparent',
              backdropFilter: isMobile ? 'blur(6px)' : undefined,
              WebkitBackdropFilter: isMobile ? 'blur(6px)' : undefined,
              paddingTop: `calc(0.75rem + ${SAFE_TOP})`,
            }}
          >
            <button
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden flex items-center gap-1.5 rounded-full px-3 py-2 shadow-md border shrink-0"
              style={{ background: 'hsl(var(--lumina-card))', color: 'hsl(var(--lumina-foreground))', borderColor: 'hsl(var(--lumina-border))' }}
              aria-label="Open menu"
              aria-controls="role-navigation-drawer"
              aria-expanded={mobileNavOpen}
            >
              <I.Menu size={16} />
              <span className="text-sm font-semibold">Menu</span>
            </button>
            {headerSearch && (
              <div className="flex-1 min-w-0 max-w-md mr-auto">{headerSearch}</div>
            )}
            <div className="ml-auto flex items-center gap-2 shrink-0">
              {headerExtra}
              <NotificationBell variant="pill" accent={th.primary} />
            </div>
          </div>
          {/* 'floating' desktop cluster (consoles): overlays the card's top-right
              padding zone; reserves no vertical space so the h1 rises. */}
          {headerMode === 'floating' && (
            <div className="hidden md:flex absolute top-3 right-4 z-30 items-center gap-2">
              {headerExtra}
              <NotificationBell variant="pill" accent={th.primary} />
            </div>
          )}
          <div className="role-content-flush flex-1">{children}</div>
        </div>
      </main>

      {/* Fixed bottom tab bar (student, <md) — fixed, so a sibling of <main>. */}
      {bottomNav}
    </div>
  );
}
