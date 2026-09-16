 // mobile-nav.tsx — slide-in drawer for all navigation on <md (Phase D).
 // Provides the mobile navigation that was previously missing (hamburger + drawer).
 'use client';
 import { useEffect } from 'react';
 import { T, C } from '@/lib/tokens';
 import { I } from '@/components/ui/icons';
 import { DemoTag } from '@/components/ui';
 
 export type MobileNavLink = {
   label: string;
   path: string;
   icon?: React.ReactNode;
   onClick?: () => void;
 };
 
 export const MobileNav: React.FC<{
   open: boolean;
   onClose: () => void;
   brand: string;
   links: MobileNavLink[];
   footer?: React.ReactNode;
 }> = ({ open, onClose, brand, links, footer }) => {
    // Close on Escape (mobile drawer accessibility) + lock body scroll while open.
    useEffect(() => {
      if (!open) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      document.addEventListener('keydown', onKey);
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.removeEventListener('keydown', onKey);
        document.body.style.overflow = prev;
      };
    }, [open, onClose]);
 
   if (!open) return null;
   return (
     <div className="fixed inset-0 z-50 md:hidden" style={{ background: '#00000066' }} onClick={onClose}>
        <div
          className="absolute inset-y-0 left-0 w-[min(288px,80vw)] flex flex-col"
          style={{ background: T.surface }}
          onClick={(e) => e.stopPropagation()}
        >
         <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: T.border }}>
           <span className="font-bold tracking-tight text-lg" style={{ color: T.trust }}>
             {brand}
           </span>
           <button onClick={onClose}>
             <I.X size={20} color={T.muted} />
           </button>
         </div>
         <nav className="flex flex-col p-3 overflow-y-auto">
           {links.map((l, i) => (
             <button
               key={i}
               className="flex items-center gap-3 px-3 py-3.5 text-sm font-medium rounded-xl hover:opacity-80"
               style={{ color: T.ink }}
               onClick={() => {
                 onClose();
                 l.onClick?.();
               }}
             >
               {l.icon}
               {l.label}
             </button>
           ))}
         </nav>
         {footer && <div className="mt-auto p-5 border-t" style={{ borderColor: T.border }}>{footer}</div>}
       </div>
     </div>
   );
 };
