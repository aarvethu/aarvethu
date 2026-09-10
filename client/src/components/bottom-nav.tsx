 // bottom-nav.tsx — thumb-reach bottom navigation for students on <md (Phase D).
 // Hidden ≥md and hidden on college/admin/support routes (see app-shell.tsx).
 'use client';
 import { usePathname, useRouter } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { I } from '@/components/ui/icons';
 
 const ITEMS = [
   { label: 'Home', path: '/dashboard', icon: (p: React.ComponentProps<typeof I.Home>) => <I.Home {...p} /> },
   { label: 'Search', path: '/search', icon: (p: React.ComponentProps<typeof I.Search>) => <I.Search {...p} /> },
   { label: 'Compare', path: '/compare', icon: (p: React.ComponentProps<typeof I.Columns>) => <I.Columns {...p} /> },
   { label: 'Applications', path: '/applications', icon: (p: React.ComponentProps<typeof I.File>) => <I.File {...p} /> },
   { label: 'Profile', path: '/profile?tab=personal', icon: (p: React.ComponentProps<typeof I.Users>) => <I.Users {...p} /> },
 ];
 
 export const BottomNav: React.FC = () => {
   const pathname = usePathname();
   const router = useRouter();
 
   return (
     <nav
       className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t"
       style={{ background: T.surface, borderColor: T.border, paddingBottom: 'env(safe-area-inset-bottom)' }}
     >
       <div className="grid grid-cols-5">
         {ITEMS.map((item) => {
           const active =
             item.path === '/dashboard'
               ? pathname === '/dashboard'
               : pathname.startsWith(item.path.split('?')[0]);
           return (
             <button
               key={item.path}
               onClick={() => router.push(item.path)}
               className="flex flex-col items-center justify-center gap-1 py-2.5"
               style={{ color: active ? T.trust : T.muted }}
             >
               {item.icon({ size: 20 })}
               <span className="text-[10px] font-medium">{item.label}</span>
             </button>
           );
         })}
       </div>
     </nav>
   );
 };

(End of file - total 46 lines)