'use client';

// features/shared/college-modals.tsx — the shared Admin/Support college dialogs:
// one-time credentials, delete confirmation, and correction/suspend note entry
// (replaces per-console copies and window.prompt calls).

import { useEffect, useState } from 'react';
import { Btn, Field, Modal, TInput } from '@/components/ui';
import { StudentInlineError } from '@/components/ui/student-feedback';
import type { CollegeCredentials, CollegeRow } from '@/features/admin/hooks';

export function CredentialsModal({
  credentials,
  open,
  saved,
  onSavedChange,
  onClose,
}: {
  credentials: CollegeCredentials | null;
  open: boolean;
  saved: boolean;
  onSavedChange: (saved: boolean) => void;
  onClose: () => void;
}) {
  if (!credentials) return null;
  return (
    <Modal open={open && credentials !== null} onClose={() => { if (saved) onClose(); }} title="One-time credentials">
      <div className="space-y-4">
        <StudentInlineError>Save this password now. It will not be shown again. Login uses emailed OTP — this password is a fallback.</StudentInlineError>
        {[['Email', credentials.email], ['Password', credentials.password]].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-lumina-muted/60 p-4">
            <p className="text-[10px] font-medium text-lumina-muted-foreground">{label}</p>
            <p className="mt-1 break-all font-mono text-sm text-lumina-foreground">{value}</p>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Btn variant="outline" onClick={() => { void navigator.clipboard?.writeText(`${credentials.email}\n${credentials.password}`); onSavedChange(true); }}>Copy credentials</Btn>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={saved} onChange={(event) => onSavedChange(event.target.checked)} />
            I saved these credentials
          </label>
          <Btn tone="trust" disabled={!saved} onClick={onClose}>Done</Btn>
        </div>
      </div>
    </Modal>
  );
}

export function DeleteCollegeModal({
  target,
  pending,
  onConfirm,
  onClose,
}: {
  target: CollegeRow | null;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  useEffect(() => { setName(''); setReason(''); }, [target?.id]);
  return (
    <Modal open={target !== null} onClose={onClose} title="Delete college account">
      {target ? (
        <div className="space-y-4">
          <StudentInlineError>This disables the college login and removes the profile from active lists. History is retained.</StudentInlineError>
          <p className="text-sm">Type <strong>{target.name}</strong> to confirm.</p>
          <TInput value={name} onChange={(event) => setName(event.target.value)} />
          <Field label="Reason"><TInput value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
          <Btn tone="danger" disabled={name !== target.name || !reason || pending} onClick={() => onConfirm(reason)}>Delete college</Btn>
        </div>
      ) : null}
    </Modal>
  );
}

export function NoteModal({
  open,
  title,
  label,
  required,
  pending,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  label: string;
  required?: boolean;
  pending: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  useEffect(() => { if (open) setNote(''); }, [open]);
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <Field label={label} required={required}>
          <TInput value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <Btn
          tone="trust"
          disabled={pending || (required && !note.trim())}
          onClick={() => onConfirm(note.trim())}
        >
          Confirm
        </Btn>
      </div>
    </Modal>
  );
}
