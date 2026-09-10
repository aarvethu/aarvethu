 // TopBar — ported from reference TopBar() function (lines 683–690).
 // The single shared sticky header rendered once in root layout.tsx
 // (client-architecture.md §6.2 line 285: "Root: providers, TopBar, ChatWidget").
 //
 // Reference structure: sticky navy <header> → max-w-6xl flex row →
 //   Left: logo button (gradient "A" box + "AARVETHU") → home
 //   Right (logged in):  student nav links + bell w/ notif dropdown + Terms + name/role + logout
 //   Right (logged out): About + Terms + Partner With Us + copper "Log in" button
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
 import { T, C } from '@/lib/tokens';
 import { I } from '@/components/ui/icons';
 
 // Forward-declared session shape — matches the reference user object.
 // Filled in P3 when the auth hook lands.
 export type TopBarSession = {
   email: string;
   name: string;
   role: 'student' | 'college' | 'admin' | 'support';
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
  /** Visual treatment: 'glass' (public pages, translucent over the hero) or
   *  'strap' (role consoles, solid on the page background). */
  variant?: 'glass' | 'strap';
} = {}) {
   const router = useRouter();
   const [notifOpen, setNotifOpen] = useState(false);
 
   const homeMap: Record<string, string> = {
     student: '/dashboard',
     college: '/college/dashboard',
     admin: '/admin/dashboard',
     support: '/support/dashboard',
   };
   const roleLabel: Record<string, string> = {
     student: 'Student',
     college: 'College Partner',
     admin: 'Super Admin',
     support: 'Support/Admin',
   };
 
   const unread = notifs.filter((n) => !(n as TopBarNotif & { read?: boolean }).read).length;
 
   const goHome = () => {
     if (session) router.push(homeMap[session.role] || '/');
     else router.push('/');
   };
 
  return (
    <header
      className="sticky top-0 z-30"
      style={{ background: variant === 'glass' ? 'rgba(0, 82, 204, 0.92)' : T.trust }}
    >
       <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 py-3.5 flex items-center justify-between">
         {/* Logo — gradient "A" box + AARVETHU */}
         <button className="flex items-center gap-2" onClick={goHome}>
           <div
             className="w-8 h-8 rounded-lg flex items-center justify-center"
             style={{ background: `linear-gradient(135deg, ${T.action}, ${T.growth})` }}
           >
             <span className="text-sm font-black" style={{ color: '#fff' }}>
               A
             </span>
           </div>
           <span className="font-bold tracking-tight text-white text-lg">AARVETHU</span>
         </button>
 
         {session ? (
           /* ===== Logged-in right side ===== */
           <div className="flex items-center gap-3">
             {/* Hamburger for mobile nav */}
             <button
               className="md:hidden text-white/90 hover:text-white"
               onClick={onOpenMobileNav}
               aria-label="Open menu"
             >
               <I.Menu size={22} />
             </button>
 
             {session.role === 'student' && (
               <nav
                 className="hidden md:flex items-center gap-5 text-sm font-medium mr-2"
                 style={{ color: 'rgba(255,255,255,0.85)' }}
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
                 className="relative text-white/90 hover:text-white"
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
                   className="absolute right-0 mt-2 w-72 rounded-xl shadow-2xl overflow-hidden"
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
               className="hidden sm:block text-sm font-medium text-white/80 hover:text-white"
             >
               Terms
             </button>
             <span className="hidden sm:block text-xs font-medium text-white/80">
               {session.name} · {roleLabel[session.role]}
             </span>
             <button
               onClick={onLogout}
               className="text-white/80 hover:text-white"
               title="Log out"
             >
               <I.LogOut size={18} />
             </button>
           </div>
         ) : (
           /* ===== Logged-out right side ===== */
           <div className="flex items-center gap-3">
             <button
               className="md:hidden text-white/90 hover:text-white"
               onClick={onOpenMobileNav}
               aria-label="Open menu"
             >
               <I.Menu size={22} />
             </button>
             <button
               onClick={() => router.push('/about')}
               className="hidden sm:block text-sm font-medium text-white/80 hover:text-white"
             >
               About
             </button>
             <button
               onClick={() => router.push('/terms')}
               className="hidden sm:block text-sm font-medium text-white/80 hover:text-white"
             >
               Terms
             </button>
             <button
               onClick={() => router.push('/partner')}
               className="hidden sm:block text-sm font-medium text-white/80 hover:text-white"
             >
               Partner With Us
             </button>
             <button
               onClick={onLogin}
               className="text-sm font-semibold px-4 py-2 rounded-full"
               style={{ background: T.action, color: '#fff' }}
             >
               Log in
             </button>
           </div>
         )}
       </div>
     </header>
   );
 }
