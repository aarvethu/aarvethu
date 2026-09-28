// features/college/profile/section-save.tsx — the single "one save per card"
// mechanism for the unified college profile editor (user-directed 2026-09-28,
// client-web-architecture §6.1ai).
//
// Each profile card owns exactly one bottom-right "Save changes". Panels that
// used to draw their own save button register their write action with the card
// through useSectionSaveAction; the card renders one SectionSaveFooter and runs
// every registered action (Promise.all) before collapsing back to its read view.
// Panels rendered outside a card (the preserved rollback path) fall back to
// rendering their own footer, so no mutation path is lost.
//
// No server, endpoint, RLS, or token changes: every action still rides the
// existing hooks → PATCH /college/{section} (§3.5 single mutation path).
'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Btn } from '@/components/ui';
import { StudentBadge, StudentInlineError } from '@/components/ui/student-feedback';

export interface SectionSaveEntry {
  id: string;
  dirty: boolean;
  pending: boolean;
  error: string | null;
  invalid?: boolean;
  save: () => Promise<void>;
}

type RegisterSectionSave = (entry: SectionSaveEntry) => () => void;

interface SectionSaveContextValue {
  register: RegisterSectionSave;
}

// The context value contains ONLY the stable register callback. If the value
// identity changed per render, every panel's registration effect would loop.
export const SectionSaveContext = createContext<SectionSaveContextValue | null>(null);

export function useSectionSaveAction(
  id: string,
  action: { dirty: boolean; pending: boolean; error: string | null; invalid?: boolean; save: () => Promise<void> },
) {
  const ctx = useContext(SectionSaveContext);
  // Hold the save fn in a ref so a churning closure never re-runs the effect.
  const saveRef = useRef(action.save);
  saveRef.current = action.save;
  const { dirty, pending, error, invalid } = action;

  useEffect(() => {
    if (!ctx) return;
    return ctx.register({ id, dirty, pending, error, invalid, save: () => saveRef.current() });
  }, [ctx, id, dirty, pending, error, invalid]);

  return { inCard: ctx !== null };
}

export function SectionSaveFooter({
  dirty,
  pending,
  error,
  invalid = false,
  invalidMessage,
  onSave,
  onCancel,
  label = 'Save changes',
  savingLabel = 'Saving…',
}: {
  dirty: boolean;
  pending: boolean;
  error?: string | null;
  invalid?: boolean;
  invalidMessage?: string;
  onSave: () => void;
  onCancel?: () => void;
  label?: string;
  savingLabel?: string;
}) {
  return (
    <div className="mt-4 border-t border-lumina-border pt-4">
      {error && <div className="mb-3"><StudentInlineError>{error}</StudentInlineError></div>}
      {invalid && invalidMessage && (
        <p className="mb-3 text-xs" style={{ color: '#DC2626' }}>{invalidMessage}</p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="mr-auto">
          <StudentBadge variant={pending ? 'info' : invalid ? 'danger' : dirty ? 'warning' : 'success'}>
            {pending ? savingLabel : invalid ? 'Missing required fields' : dirty ? 'Unsaved changes' : 'All changes saved'}
          </StudentBadge>
        </div>
        {onCancel && (
          <Btn variant="outline" tone="trust" className="!text-xs" disabled={pending} onClick={onCancel}>
            Cancel
          </Btn>
        )}
        <Btn tone="trust" className="!text-xs" disabled={!dirty || pending || invalid} onClick={onSave}>
          {pending ? savingLabel : label}
        </Btn>
      </div>
    </div>
  );
}

// useSectionDraft — an explicit dirty flag (not a deep compare) so a saved card
// stops claiming "Unsaved changes". Named useSectionDraft because useDraft is
// already exported by features/admissions/hooks.ts.
export function useSectionDraft<T>(initial: T | (() => T)) {
  const [value, setValueState] = useState<T>(initial);
  const [dirty, setDirty] = useState(false);
  const setValue = useCallback((next: T | ((prev: T) => T)) => {
    setValueState(next);
    setDirty(true);
  }, []);
  const markDirty = useCallback(() => setDirty(true), []);
  const markSaved = useCallback(() => setDirty(false), []);
  return { value, setValue, dirty, markDirty, markSaved };
}

// useSectionSaveRegistry — used by SectionCard to own the card-level save.
export function useSectionSaveRegistry() {
  const [entries, setEntries] = useState<Record<string, SectionSaveEntry>>({});
  const register = useCallback<RegisterSectionSave>((entry) => {
    setEntries((prev) => ({ ...prev, [entry.id]: entry }));
    return () => setEntries((prev) => {
      if (!(entry.id in prev)) return prev;
      const next = { ...prev };
      delete next[entry.id];
      return next;
    });
  }, []);
  const value = useMemo(() => ({ register }), [register]);

  const list = Object.values(entries);
  const dirty = list.some((entry) => entry.dirty);
  const pending = list.some((entry) => entry.pending);
  const invalid = list.some((entry) => entry.invalid);
  const error = list.find((entry) => entry.error)?.error ?? null;
  const hasActions = list.length > 0;

  const saveAll = useCallback(async () => {
    await Promise.all(list.map((entry) => entry.save()));
  }, [list]);

  return { value, hasActions, dirty, pending, invalid, error, saveAll };
}
