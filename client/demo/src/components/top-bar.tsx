 // TopBar — the single public fixed transparent pill header.
 // The legacy glass and solid-blue strap variants were retired on 2026-09-22:
 // auth-gated routes now restore through a headerless loader and render denial
 // states bare, so this component only owns public/student-fallback chrome.
 //
 // Reference structure: sticky navy <header> → max-w-6xl flex row →
 //   Left: logo button (gradient "A" box + "AARVETHU") → home
 //   Right: Hamburger (mobile) + Colleges + About + Founding 100+ + CTA.
 //
 // Unified public header (user-directed deviation, 2026-10-10, §6.1ar): the
 // right side is now ONE stable set of public links rendered for both logged-out
 // and logged-in visitors. Only the trailing CTA swaps: logged out → "Log in"
 // → /login; logged in → "Dashboard" → homeMap[session.role]. The former
 // logged-in branch (student quick links, notification bell + dropdown, Terms
 // link, name·role, logout icon) is removed from the public header; role shells
 // own those affordances and logout.
//
// Fidelity: every className and style object is preserved verbatim from the
// reference. Routing uses next/navigation router.push to mirror the reference's
// nav() calls, mapped to App Router paths.
  'use client';
  import { useRouter } from 'next/navigation';
  import Image from 'next/image';
  import { T } from '@/lib/tokens';
  import { I } from '@/components/ui/icons';
  import logoUrl from '@/assets/logo.webp';
  import { roleHome } from '@/lib/roles';

// Forward-declared session shape — matches the reference user object.
// Filled in P3 when the auth hook lands.
export type TopBarSession = {
  email: string;
  name: string;
  role: 'student' | 'guide' | 'college' | 'admin' | 'support';
};

export function TopBar({
  session,
  onLogin,
  onOpenMobileNav,
}: {
  session?: TopBarSession | null;
  onLogin?: () => void;
  onOpenMobileNav?: () => void;
} = {}) {
   const router = useRouter();

   const homeMap = roleHome;

   const goHome = () => {
     if (session) router.push(homeMap[session.role] || '/');
     else router.push('/');
   };

  const linkCls = 'text-sm font-medium text-aarvethu-body hover:text-aarvethu-ink';
  const iconCls = 'text-aarvethu-body hover:text-aarvethu-ink';

  return (
    <header
      className="fixed top-0 left-0 right-0 z-30"
      style={{ background: 'transparent' }}
    >
      <div className="py-2 px-3 sm:px-5">
       <div
         className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6 flex items-center justify-between py-2.5 rounded-full shadow-lg"
         style={{
           background: 'rgba(255,255,255,0.85)',
           backdropFilter: 'blur(12px)',
           WebkitBackdropFilter: 'blur(12px)',
           border: '1px solid rgba(255,255,255,0.6)',
         }}
       >
         {/* Logo — brand image (logo.webp) → home */}
         <button className="flex items-center gap-2" onClick={goHome}>
           <Image
             src={logoUrl}
             alt="AARVETHU"
             width={160}
             height={44}
             className="h-11 w-auto object-contain"
             priority
           />
         </button>

         {/* ===== Stable public right side — identical before and after login ===== */}
         <div className="flex items-center gap-3">
           <button
             className={`md:hidden inline-flex min-h-11 min-w-11 items-center justify-center ${iconCls}`}
             onClick={onOpenMobileNav}
             aria-label="Open menu"
           >
             <I.Menu size={22} />
           </button>
           {/* Only publicly viewable destinations. The former logged-out
               links to /search, /compare, /cutoff-predictor and /guidelines
               dead-ended on RoleGate's "Please log in"; Colleges now points to
               the public home catalogue (user-directed, §6.1ar). */}
           <button onClick={() => router.push('/colleges')} className={`hidden lg:block ${linkCls}`}>
             Colleges
           </button>
           <button onClick={() => router.push('/about')} className={`hidden lg:block ${linkCls}`}>
             About
           </button>
<button
              onClick={() => router.push('/partner')}
              className={`hidden lg:block ${linkCls}`}
            >
              Partner With Us
            </button>
            <button
              onClick={() => router.push('/partner/founding100')}
              className={`hidden sm:block ${linkCls}`}
            >
              Founding 100+
            </button>
           {/* The only state-dependent element: label swaps, styling does not. */}
           {session ? (
             <button
               onClick={() => router.push(homeMap[session.role] || '/')}
               className="inline-flex min-h-11 items-center justify-center text-sm font-semibold px-5 rounded-full"
               style={{ background: T.action, color: T.ink }}
             >
               {session.role === 'student' ? 'My dashboard' : 'My workspace'}
             </button>
           ) : (
             <>
               <button
                 onClick={() => router.push('/register')}
                 className={`hidden sm:block ${linkCls}`}
               >
                 Register free
               </button>
               <button
                 onClick={onLogin}
                 className="inline-flex min-h-11 items-center justify-center text-sm font-semibold px-5 rounded-full"
                 style={{ background: T.action, color: T.ink }}
               >
                 Sign in
               </button>
             </>
           )}
         </div>
       </div>
      </div>
     </header>
   );
 }
