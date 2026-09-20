 // Partner With Us — ported from reference PartnerWithUs() (aarvethu-app-v8.html:1162–1224).
 // Public route (no RoleGate). Registers a college partner via POST /auth/register
 // with role=college — the server creates the draft catalog.colleges row +
 // college_representative and links college_id to the user (migration 020).
 // On success the partner is redirected to /college/onboarding (overview tab).
 //
 // The 19-field form + validation + the real register() mutation now live in the
 // shared <PartnerRegistrationForm> (components/partner-registration-form.tsx),
  // reused by /partner/founding100 — this page supplies only the page header.
 'use client';
  import { T } from '@/lib/tokens';
  import { PartnerRegistrationForm } from '@/components/partner-registration-form';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';

  export default function PartnerPage() {
   return (
     <LuminaPageShell maxWidth="page" dock={false}>
         {/* Page header — enterprise style */}
         <header className="max-w-3xl mb-10">
           <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
             Partner with us
           </p>
           <h1 className="mt-2 text-3xl md:text-4xl font-black tracking-tight" style={{ color: T.ink }}>
             Bring your institution to AARVETHU.
           </h1>
           <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: T.body }}>
             Register your college in minutes and manage courses, seats, and applications
             applications from one trusted dashboard.
           </p>
         </header>

          <PartnerRegistrationForm />
     </LuminaPageShell>
   );
 }
