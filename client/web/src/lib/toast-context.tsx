// toast-context.tsx — global toast (mirrors the reference's notify()).
// notify(msg) shows a toast that auto-dismisses after 3000ms.
//
// Bug fix (2026-09-30): the toast previously had no background colour — white
// text on a transparent div, so every error toast was effectively invisible.
// It now carries a variant background. A 5xx message must never be rendered
// raw (server detail is not user copy) — callers pass friendly copy, and
// notify() also strips a known raw "internal server error" fallback.
//
// Craft upgrade (user-directed 2026-12-14): toasts now stack (max 3), enter and
// leave on a spring through AnimatePresence, and can carry a single undo action
// — `notify(msg, 'info', { actionLabel: 'Undo', onAction })`. Recoverable
// removals use that instead of a silent, irreversible write.
'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { T, C } from '@/lib/tokens';

export type ToastVariant = 'info' | 'success' | 'error';

export interface ToastOptions {
  /** Undo affordance rendered on the toast (e.g. "Undo"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Auto-dismiss delay in ms. Defaults to 4000 with an action, 3000 without. */
  duration?: number;
}

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  notify: (msg: string, variant?: ToastVariant, options?: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_BG: Record<ToastVariant, string> = {
  info: T.trust,
  success: T.growth,
  error: C.danger,
};

/** Newest toast on top, oldest dropped so the stack never covers the page. */
const MAX_STACK = 3;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const nextId = useRef(1);
  const reduceMotion = useReducedMotion();

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (msg: string, variant: ToastVariant = 'info', options?: ToastOptions) => {
      // Never show an unfiltered transport fallback to the user.
      const message = msg === 'internal server error' ? 'Something went wrong on our side.' : msg;
      const id = nextId.current++;
      const item: ToastItem = {
        id,
        message,
        variant,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      };
      setToasts((prev) => [...prev.filter((t) => t.message !== message || t.variant !== variant), item].slice(-MAX_STACK));
      const duration = options?.duration ?? (options?.actionLabel ? 4000 : 3000);
      const timer = setTimeout(() => {
        timers.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
      timers.current.set(id, timer);
      return id;
    },
    [],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ notify, dismiss }}>
      {children}
      <div
        className="fixed bottom-6 left-1/2 z-[100] flex w-[min(94vw,420px)] -translate-x-1/2 flex-col items-stretch gap-2"
        aria-live="polite"
        aria-atomic="false"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              role="status"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
              className="flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-2xl"
              style={{ background: VARIANT_BG[toast.variant] }}
            >
              <span className="flex-1">{toast.message}</span>
              {toast.actionLabel && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismiss(toast.id);
                  }}
                  className="aur-interactive shrink-0 rounded-lg border border-white/50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {toast.actionLabel}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}
