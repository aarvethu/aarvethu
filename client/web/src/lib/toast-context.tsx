 // toast-context.tsx — global toast (mirrors the reference's notify()).
 // notify(msg) shows a toast that auto-dismisses after 3000ms.
 //
 // Bug fix (2026-09-30): the toast previously had no background colour — white
 // text on a transparent div, so every error toast was effectively invisible.
 // It now carries a variant background. A 5xx message must never be rendered
 // raw (server detail is not user copy) — callers pass friendly copy, and
 // notify() also strips a known raw "internal server error" fallback.
 'use client';
 import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
 import { T, C } from '@/lib/tokens';

 export type ToastVariant = 'info' | 'success' | 'error';

 interface Toast {
   message: string;
   variant: ToastVariant;
 }

 interface ToastContextValue {
   notify: (msg: string, variant?: ToastVariant) => void;
 }

 const ToastContext = createContext<ToastContextValue | null>(null);

 const VARIANT_BG: Record<ToastVariant, string> = {
   info: T.trust,
   success: T.growth,
   error: C.danger,
 };

 export function ToastProvider({ children }: { children: React.ReactNode }) {
   const [toast, setToast] = useState<Toast | null>(null);
   const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

   const notify = useCallback((msg: string, variant: ToastVariant = 'info') => {
     // Never show an unfiltered transport fallback to the user.
     const message = msg === 'internal server error' ? 'Something went wrong on our side.' : msg;
     if (timer.current) clearTimeout(timer.current);
     setToast({ message, variant });
     timer.current = setTimeout(() => setToast(null), 3000);
   }, []);

   return (
     <ToastContext.Provider value={{ notify }}>
       {children}
       {toast && (
         <div
           role="status"
           aria-live="polite"
           className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl text-sm font-medium text-white shadow-2xl"
           style={{ background: VARIANT_BG[toast.variant] }}
         >
           {toast.message}
         </div>
       )}
     </ToastContext.Provider>
   );
 }

 export function useToast(): ToastContextValue {
   const ctx = useContext(ToastContext);
   if (!ctx) throw new Error('useToast must be used within a ToastProvider');
   return ctx;
 }
