 // About page — ported from reference AboutPage() (lines 578–585).
 'use client';
 import { useRouter } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { Card, Pill, Btn } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 
 const FEATURE_GROUPS: [string, string[]][] = [
   [
     'For students',
     [
       'College discovery & search',
       'Side-by-side comparison',
       'Guided application with autosave',
       'Document upload & verification tracking',
       'DigiLocker sandbox verification',
       'Application status tracking',
       'Demo payment & receipts',
       'AARVETHU Assistant chat support',
     ],
   ],
   [
     'For colleges',
     [
       'Self-service institution onboarding',
       'Course, fee, seat & placement management',
       'Application review & document verification workflow',
       'Student query & correction workflow',
       'Profile completeness tracking toward verification',
     ],
   ],
   [
     'Trust & verification',
     [
       'Seat status always labeled — live, recently verified, or information only',
       'AARVETHU Score — transparent, never sold',
       'Sponsored listings always disclosed, never ranked higher',
       'Student mobile numbers masked from colleges',
       'Private, access-controlled documents',
     ],
   ],
 ];
 
 export default function AboutPage() {
   const router = useRouter();
   return (
     <div className="min-h-screen">
       <section style={{ background: T.midnight }} className="pt-[152px] pb-16 -mt-[88px]">
         <div className="max-w-3xl mx-auto px-5 text-center">
           <h1 className="text-3xl md:text-4xl font-black text-white">About AARVETHU</h1>
           <p className="mt-3 text-lg font-semibold" style={{ color: T.jade }}>
             Don&apos;t Just Choose a College. Choose the Right One.
           </p>
           <p className="mt-1 text-sm" style={{ color: C.navdark }}>
             Discover. Compare. Verify. Apply. Track. Get Admitted.
           </p>
           <p className="mt-4 text-sm" style={{ color: C.navdark }}>
             AARVETHU is a student-first platform built to solve one problem: choosing a college in
             India means piecing together fragmented, unverified information from brochures, phone
             calls and word of mouth. AARVETHU brings discovery, comparison, verification and
             admissions into one trusted, connected system.
           </p>
         </div>
       </section>
 
       <section className="max-w-4xl mx-auto px-5 py-12 space-y-8">
         {FEATURE_GROUPS.map(([heading, items]) => (
           <div key={heading}>
             <h2 className="text-lg font-bold mb-3" style={{ color: T.midnight }}>
               {heading}
             </h2>
             <div className="grid sm:grid-cols-2 gap-2">
               {items.map((it) => (
                 <Card key={it} className="p-3 flex items-center gap-2">
                   <I.Check size={14} color={T.jade} />
                   <span className="text-xs">{it}</span>
                 </Card>
               ))}
             </div>
           </div>
         ))}
       </section>
 
       <Card className="max-w-4xl mx-auto px-5 !bg-transparent !border-0 p-5 mb-10">
         <h2 className="text-lg font-bold mb-2" style={{ color: T.midnight }}>
           Why AARVETHU is different
         </h2>
         <p className="text-sm" style={{ color: C.body }}>
           Most listing sites are funded by whichever college pays the most. AARVETHU&apos;s rule is
           structural: sponsored placements are always labeled, disclosed, and never ranked higher
           in search. The AARVETHU Score is a transparent, never-sold measure. Documents are
           private and access-controlled. It&apos;s how a trusted admissions marketplace should work.
         </p>
         <div className="flex flex-wrap gap-2 mt-4">
           {['Discover', 'Compare', 'Verify', 'Apply', 'Track'].map((s) => (
             <Pill key={s} color={T.jade}>
               {s}
             </Pill>
           ))}
         </div>
         <div className="mt-6">
           <Btn onClick={() => router.push('/')}>Explore AARVETHU</Btn>
         </div>
       </Card>
     </div>
   );
 }

(End of file - total 107 lines)