 // toast-context.tsx — global toast (mirrors the reference's notify()).
 // notify(msg) shows a toast that auto-dismisses after 3000ms.
 'use client';
 import React, { createContext, useCallback, useContext, useState } from 'react';
 
 interface ToastContextValue {
   notify: (msg: string) => void;
 }
 
 const ToastContext = createContext<ToastContextValue | null>(null);
 
 export function ToastProvider({ children }: { children: React.ReactNode }) {
   const [toast, setToast] = useState<string | null>(null);
 
   const notify = useCallback((msg: string) => {
     setToast(msg);
     setTimeout(() => setToast(null), 3000);
   }, []);
 
   return (
     <ToastContext.Provider value={{ notify }}>
       {children}
       {toast && (
         <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl text-sm font-medium text-white shadow-2xl">
           {toast}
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

(End of file - total 36 lines)