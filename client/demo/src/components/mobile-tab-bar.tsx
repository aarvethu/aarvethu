// mobile-tab-bar.tsx — student bottom tab bar (§6.1o mobile/tablet pass).
// A fixed <md-only bar with the five primary student destinations (Home / Search
// / Compare / Applications / Profile). It is the app-like primary nav on phones;
// the RoleShell drawer (Menu hamburger) remains for the secondary items (Cutoff
// Predictor / Saved Colleges / Guidelines / Logout) — nothing is lost.
//
// The items come from STUDENT_BOTTOM_TABS in nav-config.ts (single source, like
// every nav config). Active matching is route-mode by pathname, same as the
// student shell. Z-order: z-30 (below Modal/drawer at z-50); the RoleShell pads
// its mobile content by BOTTOM_NAV + SAFE_BOTTOM so the last row clears the bar.
'use client';
import { usePathname, useRouter } from 'next/navigation';
import { T, C, BOTTOM_NAV } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { STUDENT_BOTTOM_TABS } from '@/components/nav-config';
import { useAuth } from '@/lib/auth-context';

export const MobileTabBar: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();

  if (user?.role !== 'student') return null;

  // Primitive 2 — ONE sliding highlight. The bar's items are equal width, so
  // the geometry is arithmetic and needs no measuring: width = 100/tabs %,
  // translateX = index x 100 % of that width. `.aur-tabs-highlight` eases with
  // the shared spring (globals.css), so tapping a tab reads as the pill
  // travelling to it rather than as two pills blinking in turn.
  const tabCount = STUDENT_BOTTOM_TABS.length;
  const activeIndex = Math.max(
    0,
    STUDENT_BOTTOM_TABS.findIndex(
      (tab) => pathname === tab.id || pathname.startsWith(tab.id + '/'),
    ),
  );

  return (
    <nav
      className="aur-bottom-nav md:hidden"
      aria-label="Primary"
      style={{
        background: 'rgba(255,255,255,0.96)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        borderTop: `1px solid ${C.border}`,
      }}
    >
      <div
        className="aur-tabs-indicator flex items-stretch justify-around"
        style={{ height: BOTTOM_NAV }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-1 inset-y-0">
          <span
            className="aur-tabs-highlight"
            style={{
              width: `${100 / tabCount}%`,
              transform: `translateX(${activeIndex * 100}%)`,
              top: 4,
              bottom: 4,
              borderRadius: 16,
            }}
          />
        </div>
        {STUDENT_BOTTOM_TABS.map((tab) => {
          const active = pathname === tab.id || pathname.startsWith(tab.id + '/');
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => router.push(tab.target ?? tab.id)}
              aria-current={active ? 'page' : undefined}
              className="aur-press relative flex-1 flex flex-col items-center justify-center gap-1 min-w-0"
              style={{ color: active ? T.trust : C.body }}
            >
              <span className="flex items-center justify-center rounded-full px-3 py-1">
                <Icon size={20} color={active ? T.trust : C.body} />
              </span>
              <span className="text-[10px] font-semibold leading-none truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
