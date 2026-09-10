 // ui-context.tsx — provides app-wide UI actions (open the login modal).
 'use client';
 import React, { createContext, useContext } from 'react';
 
 interface UIContextValue {
   openLogin: () => void;
   openRegister: () => void;
 }
 
 const UIContext = createContext<UIContextValue | null>(null);
 
 export function useUI(): UIContextValue {
   const ctx = useContext(UIContext);
   if (!ctx) throw new Error('useUI must be used within a UIProvider');
   return ctx;
 }
 
 export { UIContext };

(End of file - total 18 lines)