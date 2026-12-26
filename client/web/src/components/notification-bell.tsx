 // notification-bell.tsx — shared notification bell + dropdown, extracted from
 // TopBar so the student shell can reuse it as a floating "pill" (user-directed
 // student-shell deviation #3). Real notifications via useNotifications/useReadAll.
 // Single implementation — no duplication between the student shell and TopBar.
 'use client';
 import { useState } from 'react';
 import { T, C } from '@/lib/tokens';
 import { I } from '@/components/ui/icons';
 import { useNotifications, useReadAll } from '@/features/engagement/hooks';
import { hasSessionCookie } from '@/lib/session-cookie';
 
 // variant: 'pill' (student-shell floating pill) | 'topbar' (inline in TopBar).
 // accent: the role-shell theme's primary color for the pill icon (defaults
 // to trust blue).
 export function NotificationBell({
   variant = 'topbar',
   accent,
 }: {
   variant?: 'pill' | 'topbar';
   accent?: string;
 }) {
const [open, setOpen] = useState(false);
  // Authenticated read: gate on the local session heuristic so the bell can
  // mount on public chrome without firing an anonymous /notifications 401 →
  // /auth/refresh pair (§3.4). Role shells always carry the auth cookie.
  const { data } = useNotifications(hasSessionCookie());
   const readAll = useReadAll();
   const notifs = data?.notifications || [];
   const unread = notifs.filter((n) => !n.read).length;
 
   const toggle = () => {
     const next = !open;
     setOpen(next);
     if (next && unread > 0) readAll.mutate();
   };
 
   // Pill styling (student shell): a floating white rounded-full chip with a
   // trust-blue icon + unread count badge.
   if (variant === 'pill') {
     return (
       <div className="relative">
         <button
           onClick={toggle}
           aria-label="Notifications"
           className="flex items-center gap-1.5 rounded-lg pl-3 pr-2.5 py-1.5 border"
           style={{ background: T.surface, borderColor: T.border, color: T.ink }}
         >
           <I.Bell size={16} color={accent || T.trust} />
           {unread > 0 && (
             <span className="text-xs font-medium" style={{ color: T.body }}>
               {unread > 99 ? '99+' : unread}
             </span>
           )}
         </button>
          {open && (
            <div
              className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-lumina-border overflow-hidden z-40"
              style={{ background: '#fff' }}
            >
             <p
               className="px-4 py-2.5 text-xs font-medium border-b"
               style={{ color: T.ink, borderColor: C.border }}
             >
               Notifications
             </p>
             <div className="max-h-64 overflow-y-auto">
               {notifs.length ? (
                 notifs.map((n) => (
                   <div
                     key={n.id}
                     className="px-4 py-2.5 text-xs border-b"
                     style={{ color: T.body, borderColor: C.bubble }}
                   >
                     {n.text}
                     <p className="text-[10px] mt-1" style={{ color: C.faint }}>
                       {n.created_at}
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
     );
   }
 
   // TopBar variant — unchanged inline markup for non-student areas.
   return (
     <div className="relative">
       <button
         onClick={toggle}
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
        {open && (
          <div
            className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl shadow-2xl overflow-hidden"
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
                     {n.created_at}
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
   );
 }
