 // profile-completion.ts — profileCompletionPct (reference L760–764):
 // 5 checks (dob, address, tenth, twelfth, preferred course), 20% each.
 import type { StudentProfile } from '@/features/student/hooks';
 
 export function profileCompletionPct(profile?: StudentProfile): number {
   if (!profile) return 0;
   const checks = [
     !!profile.personal?.dob,
     !!profile.personal?.address,
     !!profile.academic?.tenth,
     !!profile.academic?.twelfth,
     !!profile.preferences?.course,
   ];
   return Math.round((checks.filter(Boolean).length / checks.length) * 100);
 }

(End of file - total 15 lines)