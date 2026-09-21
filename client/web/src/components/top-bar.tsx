 // TopBar — ported from reference TopBar() function (lines 683–690).
 // The single shared sticky header rendered once in root layout.tsx
 // (client-web-architecture.md §6.2 line 285: "Root: providers, TopBar, ChatWidget").
 //
 // Reference structure: sticky navy <header> → max-w-6xl flex row →
 //   Left: logo button (gradient "A" box + "AARVETHU") → home
 //   Right (logged in):  student nav links + bell w/ notif dropdown + Terms + name/role + logout
 //   Right (logged out): About + Terms + Founding 100+ + copper "Log in" button
//   (§6.1f: the public CTA was relabelled from "Partner With Us" to "Founding 100+"
//   and re-routed from /partner to /partner/founding100 — user-directed deviation).
 //
 // Auth is not yet wired (P3). Until useSession exists this renders logged-out
 // mode. The logged-in branch is structured to accept a session prop so it can
 // be enabled without restructuring.
 //
 // Fidelity: every className and style object is preserved verbatim from the
 // reference. Routing uses next/navigation router.push to mirror the reference's
 // nav() calls, mapped to App Router paths.
  'use client';
  import { useState } from 'react';
  import { useRouter } from 'next/navigation';
  import Image from 'next/image';
  import { T, C } from '@/lib/tokens';
  import { I } from '@/components/ui/icons';
  import logoUrl from '@/assets/logo.webp';
 
 // Forward-declared session shape — matches the reference user object.
 // Filled in P3 when the auth hook lands.
 export type TopBarSession = {
   email: string;
   name: string;
   role: 'student' | 'guide' | 'college' | 'admin' | 'support';
 };
 
 export type TopBarNotif = {
   id: string;
   text: string;
   date: string;
 };
 
export function TopBar({
  session,
  notifs = [],
  onLogin,
  onLogout,
  markRead,
  onOpenMobileNav,
  variant = 'glass',
}: {
  session?: TopBarSession | null;
  notifs?: TopBarNotif[];
  onLogin?: () => void;
  onLogout?: () => void;
  markRead?: () => void;
  onOpenMobileNav?: () => void;
  /** Visual treatment: 'glass' (public pages, translucent over the hero),
   *  'strap' (role consoles, solid on the page background), or 'pill'
   *  (home page — white blurred pill with dark elements on a royal-blue band). */
  variant?: 'glass' | 'strap' | 'pill';
} = {}) {
   const router = useRouter();
   const [notifOpen, setNotifOpen] = useState(false);
 
   const homeMap: Record<string, string> = {
     student: '/dashboard',
     guide: '/guide/dashboard',
     college: '/college/dashboard',
     admin: '/admin/dashboard',
     support: '/support/dashboard',
   };
   const roleLabel: Record<string, string> = {
     student: 'Student',
     guide: 'Student Guide',
     college: 'College Partner',
     admin: 'Super Admin',
     support: 'Support/Admin',
   };
 
   const unread = notifs.filter((n) => !(n as TopBarNotif & { read?: boolean }).read).length;
 
   const goHome = () => {
     if (session) router.push(homeMap[session.role] || '/');
     else router.push('/');
   };
 
  const isPill = variant === 'pill';

  // Pill variant (home page): a transparent FIXED header overlaying the hero
  // with a white blurred pill (doc §6.1b) + dark elements. Restored from the
  // last commit (a506cdc) so the pill floats over the extended hero instead of
  // a solid bar. The hero applies fixed-header clearance (pt-28/pt-32).
  const linkCls = `text-sm font-medium ${isPill ? 'text-aarvethu-body hover:text-aarvethu-ink' : 'text-white/80 hover:text-white'}`;
  const iconCls = isPill ? 'text-aarvethu-body hover:text-aarvethu-ink' : 'text-white/90 hover:text-white';
  const subCls = `text-xs font-medium ${isPill ? 'text-aarvethu-body' : 'text-white/80'}`;

  return (
    <header
      className={isPill ? 'fixed top-0 left-0 right-0 z-30' : 'sticky top-0 z-30'}
      style={
        isPill
          ? { background: 'transparent' }
          : { background: variant === 'glass' ? 'rgba(0, 82, 204, 0.92)' : T.trust }
      }
    >
      <div className={isPill ? 'py-2 px-3 sm:px-5' : undefined}>
       <div
         className={`max-w-7xl mx-auto px-4 sm:px-5 lg:px-6 flex items-center justify-between ${isPill ? 'py-2.5 rounded-full shadow-lg' : 'py-3.5'}`}
         style={
           isPill
             ? {
                 background: 'rgba(255,255,255,0.85)',
                 backdropFilter: 'blur(12px)',
                 WebkitBackdropFilter: 'blur(12px)',
                 border: '1px solid rgba(255,255,255,0.6)',
               }
             : undefined
         }
       >
         {/* Logo — brand image (logo.webp) → home */}
         <button className="flex items-center gap-2" onClick={goHome}>
           <Image
             src={logoUrl}
             alt="AARVETHU"
             width={158}
             height={36}
             className="h-9 w-auto object-contain"
             priority
           />
         </button>
 
         {session ? (
           /* ===== Logged-in right side ===== */
            <div className="flex items-center gap-3">
              {/* Hamburger for mobile nav */}
              <button
                className={`md:hidden ${iconCls}`}
                onClick={onOpenMobileNav}
                aria-label="Open menu"
              >
                <I.Menu size={22} />
              </button>

              {session.role === 'student' && (
                <nav
                  className="hidden md:flex items-center gap-5 text-sm font-medium mr-2"
                  style={{ color: isPill ? T.body : 'rgba(255,255,255,0.85)' }}
                >
                  <button onClick={() => router.push('/search')}>Search</button>
                  <button onClick={() => router.push('/applications')}>Applications</button>
                  <button onClick={() => router.push('/compare')}>Compare</button>
                  <button onClick={() => router.push('/profile?tab=personal')}>Profile</button>
                </nav>
              )}

              {/* Notification bell + dropdown */}
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen(!notifOpen);
                    if (!notifOpen && markRead) markRead();
                  }}
                  className={`relative ${iconCls}`}
                >
                  <I.Bell size={19} />
                  {unread > 0 && (
                    <span
                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full text-[9px] flex items-center justify-center font-bold"
                      style={{ background: T.action, color: '#fff' }}
                    >
                      {unread}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div
                    className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl shadow-2xl overflow-hidden"
                    style={{ background: '#fff' }}
                  >
                    <p
                      className="px-4 py-2.5 text-xs font-bold border-b"
                      style={{ color: T.midnight, borderColor: C.border }}
                    >
                      Notifications
                    </p>
                    <div className="max-h-64 overflow-y-auto">
                      {notifs.length ? (
                        notifs.map((n) => (
                          <div
                            key={n.id}
                            className="px-4 py-2.5 text-xs border-b"
                            style={{ color: T.charcoal, borderColor: C.bubble }}
                          >
                            {n.text}
                            <p className="text-[10px] mt-1" style={{ color: C.faint }}>
                              {n.date}
                            </p>
                          </div>
                        ))
                      ) : (
                        <p className="px-4 py-4 text-xs" style={{ color: C.faint }}>
                          No notifications yet.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => router.push('/terms')}
                className={`hidden sm:block ${linkCls}`}
              >
                Terms
              </button>
              <span className={`hidden sm:block ${subCls}`}>
                {session.name} · {roleLabel[session.role]}
              </span>
              <button
                onClick={onLogout}
                className={iconCls}
                title="Log out"
              >
                <I.LogOut size={18} />
              </button>
            </div>
          ) : (
            /* ===== Logged-out right side ===== */
            <div className="flex items-center gap-3">
              <button
                className={`md:hidden ${iconCls}`}
                onClick={onOpenMobileNav}
                aria-label="Open menu"
              >
                <I.Menu size={22} />
              </button>
              {/* Home page (§6.1c) shows the richer logged-out nav; other
                  public routes keep the compact About/Terms/Founding 100+ set. */}
              {isPill ? (
                <>
                  <button onClick={() => router.push('/search')} className={`hidden lg:block ${linkCls}`}>
                    Colleges
                  </button>
                  <button onClick={() => router.push('/compare')} className={`hidden lg:block ${linkCls}`}>
                    Compare
                  </button>
                  <button onClick={() => router.push('/cutoff-predictor')} className={`hidden lg:block ${linkCls}`}>
                    Exams
                  </button>
                  <button onClick={() => router.push('/guidelines')} className={`hidden lg:block ${linkCls}`}>
                    Resources
                  </button>
                  <button onClick={() => router.push('/about')} className={`hidden lg:block ${linkCls}`}>
                    About
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => router.push('/about')} className={`hidden sm:block ${linkCls}`}>
                    About
                  </button>
                  <button onClick={() => router.push('/terms')} className={`hidden sm:block ${linkCls}`}>
                    Terms
                  </button>
                </>
              )}
              <button
                onClick={() => router.push('/partner/founding100')}
                className={`hidden sm:block ${linkCls}`}
              >
                Founding 100+
              </button>
              {/* Temporarily hidden per request; restore when the public login CTA is ready. */}
              {/*
              <button
                onClick={onLogin}
                className="text-sm font-semibold px-4 py-2 rounded-full"
                style={{ background: T.action, color: '#fff' }}
              >
                Log in
              </button>
              */}
            </div>
          )}
        </div>
       </div>
      </header>
    );
  }
