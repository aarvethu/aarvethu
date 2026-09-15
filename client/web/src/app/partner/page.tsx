 // Partner With Us — ported from reference PartnerWithUs() (aarvethu-app-v8.html:1162–1224).
 // Public route (no RoleGate). Registers a college partner via POST /auth/register
 // with role=college — the server creates the draft catalog.colleges row +
 // college_representative and links college_id to the user (migration 020).
 // On success the partner is redirected to /college/onboarding (overview tab).
 //
 // The 19-field form + validation + the real register() mutation now live in the
 // shared <PartnerRegistrationForm> (components/partner-registration-form.tsx),
 // reused by /partner/founding100 — this page supplies only the page header and
 // benefits strip.
 'use client';
 import { T } from '@/lib/tokens';
  import { Card } from '@/components/ui';
  import { I } from '@/components/ui/icons';
 import { PartnerRegistrationForm } from '@/components/partner-registration-form';
 import { PAGE_CONTAINER } from '@/lib/tokens';

 // §6.1d benefits strip — real platform value props (same copy as About).
 const BENEFITS: { icon: React.ReactNode; title: string; desc: string }[] = [
   { icon: <I.ShieldCheck size={20} />, title: 'Verified reach', desc: 'Appear beside verified colleges students actively compare.' },
   { icon: <I.TrendingUp size={20} />, title: 'Transparent outcomes', desc: 'Real placement, fee and seat data — clearly labelled.' },
   { icon: <I.Users size={20} />, title: 'One dashboard', desc: 'Manage courses, seats, documents and applications in one place.' },
 ];

 export default function PartnerPage() {
   return (
     <div>
       <div className={`${PAGE_CONTAINER} py-10`}>
         {/* Page header — enterprise style */}
         <header className="max-w-3xl mb-10">
           <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
             Partner with us
           </p>
           <h1 className="mt-2 text-3xl md:text-4xl font-black tracking-tight" style={{ color: T.ink }}>
             Bring your institution to AARVETHU.
           </h1>
           <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: T.body }}>
             Register your college in minutes and manage courses, seats, documents and
             applications from one trusted dashboard.
           </p>
         </header>

         {/* Benefits strip */}
         <div className="grid sm:grid-cols-3 gap-4 mb-10">
           {BENEFITS.map((b) => (
             <Card key={b.title} className="p-4">
               <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-3" style={{ background: `${T.trust}14`, color: T.trust }}>
                 {b.icon}
               </div>
               <p className="font-bold text-sm" style={{ color: T.ink }}>{b.title}</p>
               <p className="text-xs mt-1 leading-relaxed" style={{ color: T.body }}>{b.desc}</p>
             </Card>
           ))}
         </div>

         <PartnerRegistrationForm />
       </div>
     </div>
   );
 }
