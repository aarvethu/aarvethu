 // student-shell.tsx — HiCore-style student shell: fixed left sidebar + floating
 // content card (user-directed deviation). Mirrors hicore-workspace
 // LearnerShell.tsx geometry adapted to AARVETHU tokens:
 //   ONE <aside> serves both the ≥md sidebar AND the <md overlay drawer (HiCore
 //   pattern): always mounted, fixed inset-y-0 left-0, slides with a pure-CSS
 //   transform on mobile; the same nav + brand + footer highlight in both.
 //   Collapse (72px) applies on desktop only; the mobile drawer is always 224px
 //   expanded with labels. A sticky hamburger (top-left inside the content card)
 //   opens the drawer on <md; a real backdrop button + Escape close it.
 //   Content  <main> is the scroll container at every size: full-bleed 100dvh on
 //            <md (rounded-none border-0, fixes the tall-page clip bug), floating
 //            card on ≥md (12px insets, left = sidebar width, rounded-2xl border).
 //   Notification bell renders as a floating pill top-right inside the card.
 'use client';
 import { useEffect, useState } from 'react';
 import { useRouter, usePathname } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { I } from '@/components/ui/icons';
 import { NotificationBell } from '@/components/notification-bell';
 
 type StudentUser = {
   name?: string;
   role?: string;
   email?: string;
 };
 
 const NAV_ITEMS: {
   label: string;
   path: string;
   icon: (p: { size?: number; color?: string }) => React.ReactElement;
   match: (pathname: string) => boolean;
 }[] = [
   { label: 'Dashboard', path: '/dashboard', icon: I.Home, match: (p) => p === '/dashboard' },
   { label: 'Search Colleges', path: '/search', icon: I.Search, match: (p) => p === '/search' },
   { label: 'Compare', path: '/compare', icon: I.Columns, match: (p) => p === '/compare' },
   { label: 'Applications', path: '/applications', icon: I.File, match: (p) => p === '/applications' },
   { label: 'Cutoff Predictor', path: '/cutoff-predictor', icon: I.TrendingUp, match: (p) => p === '/cutoff-predictor' },
   { label: 'Saved Colleges', path: '/saved-colleges', icon: I.Heart, match: (p) => p === '/saved-colleges' },
   { label: 'Support Guidelines', path: '/guidelines', icon: I.Info, match: (p) => p === '/guidelines' },
   { label: 'Profile', path: '/profile?tab=personal', icon: I.Users, match: (p) => p === '/profile' },
 ];
 
 const EXPANDED = 224;
 const COLLAPSED = 72;
 
 export function StudentShell({
   user,
   onLogout,
   children,
 }: {
   user?: StudentUser | null;
   onLogout: () => void;
   children: React.ReactNode;
 }) {
   const router = useRouter();
   const pathname = usePathname();
   const [collapsed, setCollapsed] = useState(false);
   const [mobileNavOpen, setMobileNavOpen] = useState(false);
   const [isMobile, setIsMobile] = useState(false);
   const [mounted, setMounted] = useState(false);
 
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
     const stored = window.localStorage.getItem('student-sidebar-collapsed');
     if (stored !== null) setCollapsed(stored === '1');
   }, []);
   useEffect(() => {
     window.localStorage.setItem('student-sidebar-collapsed', collapsed ? '1' : '0');
   }, [collapsed]);
 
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
 
   const roleLabel = user?.role === 'college' ? 'College Partner' : user?.role === 'admin' ? 'Super Admin' : 'Student';
 
   // Collapse applies on desktop only; the mobile drawer is always expanded.
   const sidebarCollapsed = !isMobile && collapsed;
   const sidebarWidth = sidebarCollapsed ? COLLAPSED : EXPANDED;
   const isMobileDrawer = isMobile && mobileNavOpen;
 
   return (
     <div className="aur-shell-backdrop h-[100dvh] overflow-hidden">
       {/* ===== Single aside: ≥md sidebar AND <md overlay drawer ===== */}
       <aside
         className={`flex fixed inset-y-0 left-0 flex-col transition-[width,transform] duration-300 ease-in-out overflow-hidden z-50 md:z-30 ${mounted ? '' : 'hidden md:flex'} ${isMobile && !mobileNavOpen ? 'pointer-events-none' : ''}`}
         style={{
           width: sidebarWidth,
           transform: isMobile ? (mobileNavOpen ? 'translate-x-0' : '-translate-x-full') : 'translate-x-0',
         }}
       >
         {/* Brand header + collapse/close toggle */}
         <div className="flex items-center justify-between h-14 px-3 border-b" style={{ borderColor: C.shellHairline }}>
           {!sidebarCollapsed && (
             <button
               className="flex items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-3 shadow-md border"
               onClick={() => router.push('/dashboard')}
               style={{ color: T.ink, borderColor: T.border }}
             >
               <div
                 className="w-8 h-8 rounded-full flex items-center justify-center"
                 style={{ background: `linear-gradient(135deg, ${T.action}, ${T.growth})` }}
               >
                 <span className="text-sm font-black" style={{ color: '#fff' }}>A</span>
               </div>
               <span className="font-bold tracking-tight text-lg whitespace-nowrap">AARVETHU</span>
             </button>
           )}
           <button
             onClick={() => (isMobile ? setMobileNavOpen(false) : setCollapsed(!collapsed))}
             className={`flex items-center justify-center rounded-full h-8 w-8 shadow-md transition-transform border ${sidebarCollapsed ? 'mx-auto' : ''}`}
             aria-label={isMobile ? 'Close sidebar' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
             style={{ background: 'rgba(255,255,255,0.95)', color: T.ink, borderColor: T.border }}
           >
             {isMobile ? <I.X size={16} /> : <I.ChevronDown size={16} className={`${collapsed ? '-rotate-90' : 'rotate-90'}`} />}
           </button>
         </div>
 
         {/* Nav */}
         <nav className="flex-1 overflow-y-auto py-3 px-2">
           {NAV_ITEMS.map((n) => {
             const active = n.match(pathname);
             return (
               <button
                 key={n.label}
                 onClick={() => router.push(n.path)}
                 title={sidebarCollapsed ? n.label : undefined}
                 className={`flex items-center gap-3 w-full mb-1 px-3 py-2.5 rounded-xl text-sm font-semibold ${sidebarCollapsed ? 'justify-center' : ''}`}
                 style={{
                   color: active ? T.trust : T.body,
                   background: active ? C.shellActiveSoft : 'transparent',
                   border: active ? `1px solid ${C.shellActiveBorder}` : '1px solid transparent',
                 }}
               >
                 <n.icon size={19} color={active ? T.trust : T.muted} />
                 {!sidebarCollapsed && <span className="truncate">{n.label}</span>}
               </button>
             );
           })}
         </nav>
 
         {/* Sidebar footer: name/role + logout pinned bottom */}
         <div className="border-t p-3" style={{ borderColor: C.shellHairline }}>
           {!sidebarCollapsed && (
             <p className="text-xs font-semibold mb-2 px-1 truncate" style={{ color: T.body }}>
               {user?.name || 'Student'} · {roleLabel}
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
       </aside>
 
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
         className={`bg-white md:bg-white/90 md:backdrop-blur-md md:rounded-2xl md:border md:shadow-sm md:fixed md:inset-y-0 overflow-y-auto ${isMobile ? 'h-[100dvh] rounded-none border-0' : 'min-h-full md:min-h-0'}`}
         style={isMobile ? undefined : { left: sidebarWidth, right: 12, top: 12, bottom: 12, borderColor: T.border }}
       >
         <div className="min-h-full flex flex-col">
           {/* Sticky top row: mobile hamburger (left) + notification pill (right) */}
           <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 pt-3">
             <button
               onClick={() => setMobileNavOpen(true)}
               className="md:hidden flex items-center gap-1.5 rounded-full px-3 py-2 shadow-md border"
               style={{ background: '#fff', color: T.ink, borderColor: T.border }}
               aria-label="Open menu"
             >
               <I.Menu size={16} />
               <span className="text-sm font-semibold">Menu</span>
             </button>
             <div className="ml-auto"><NotificationBell variant="pill" /></div>
           </div>
           <div className="flex-1">{children}</div>
         </div>
       </main>
     </div>
   );
 }

(End of file - total 217 lines)