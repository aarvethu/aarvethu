 // /partner/founding100 — the temporary "Founding 100+ Partners" campaign page
 // (user-directed deviation, see doc/client-web-architecture.md §6.1f). Campaign copy
 // only: it reuses the existing authenticated college-registration mutation via
 // the shared <PartnerRegistrationForm> (components/partner-registration-form.tsx)
 // — the exact same POST /auth/register with role=college as /partner, with the
 // same validation and the same redirect to /college/onboarding. No new API, no
 // new database table, no mock submission path.
 'use client';
  import { T } from '@/lib/tokens';
  import { I } from '@/components/ui/icons';
  import { PartnerRegistrationForm } from '@/components/partner-registration-form';
 import { PAGE_CONTAINER } from '@/lib/tokens';

  export default function Founding100Page() {
   return (
     <div>
       <div className={`${PAGE_CONTAINER} py-10`}>
         {/* Page header — founding campaign copy */}
         <header className="max-w-3xl mb-10">
           <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
             Founding 100+ Partners
           </p>
           <h1 className="mt-2 text-3xl md:text-4xl font-black tracking-tight" style={{ color: T.ink }}>
             Be among the first 100+ institutions on AARVETHU.
           </h1>
           <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: T.body }}>
             Join as a founding learning or career partner and establish your place
             on the platform from day one. Registration is quick — the same
             college-partner flow as always, no separate sign-up.
           </p>
         </header>

         {/* Temporary-program notice */}
         <div
           className="max-w-3xl mb-10 rounded-2xl px-5 py-4 flex items-start gap-3"
           style={{ background: `${T.action}14`, border: `1px solid ${T.action}33` }}
         >
           <I.Zap size={18} style={{ color: T.action, marginTop: 2 }} />
           <div>
             <p className="text-sm font-bold" style={{ color: T.ink }}>Temporary founding program</p>
             <p className="text-xs mt-1 leading-relaxed" style={{ color: T.body }}>
               The &ldquo;Founding 100+&rdquo; campaign is a limited-time program. Submitting this
               form registers your institution through the standard college-partner flow;
               founding placement is confirmed as the campaign finalizes its partner list.
             </p>
           </div>
         </div>

          <PartnerRegistrationForm submitLabel="Join as a Founding Partner" />
       </div>
     </div>
   );
 }
