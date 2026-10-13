// features/admin/users-panel.tsx — Super-Admin staff account management
// (user-directed 2026-10-11; OTP-only 2026-10-12). Admin + support accounts
// only; students/colleges are managed from their own tabs. Staff have no
// password — an account is created by email and the holder signs in through the
// isolated /superadmin | /supportadmin OTP portal.
'use client';
import { useState } from 'react';
import { Card, Btn, Modal, TInput, Field } from '@/components/ui';
import { StudentBadge } from '@/components/ui/student-feedback';
import { C } from '@/lib/tokens';
import { emailError, isEmailShape } from '@/lib/email';
import {
  useStaffUsers, useCreateStaffUser, useUpdateStaffUser, useDeleteStaffUser,
} from './hooks';

export function UsersPanel() {
  const [q, setQ] = useState('');
  const { data, isLoading } = useStaffUsers(q);
  const create = useCreateStaffUser();
  const update = useUpdateStaffUser();
  const remove = useDeleteStaffUser();

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ email: '', name: '', role: 'support' });
  const [error, setError] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);

  const users = data?.users ?? [];

  // Staff-typed address is blur-shape-only by design (Option A, user-directed
  // 2026-10-13): the superadmin does not own the mailbox, so inline OTP is
  // uncompletable — the holder proves it at their first /superadmin OTP login.
  // Save stays blocked on a malformed shape only.
  const submitCreate = () => {
    setError('');
    setEmailTouched(true);
    if (!isEmailShape(form.email)) {
      setError('Please enter a valid email');
      return;
    }
    if (!form.name) {
      setError('Name is required.');
      return;
    }
    create.mutate(form, {
      onSuccess: () => { setShowCreate(false); setForm({ email: '', name: '', role: 'support' }); },
      onError: (e) => setError((e as { body?: { error?: string } })?.body?.error || 'Could not create account'),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold">Staff accounts</p>
        <StudentBadge variant="info">{users.length}</StudentBadge>
        <div className="flex-1" />
        <TInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search email or name" className="max-w-xs" />
        <Btn onClick={() => { setError(''); setShowCreate(true); }}>New account</Btn>
      </div>

      {isLoading ? (
        <p className="text-sm" style={{ color: C.faint }}>Loading…</p>
      ) : users.length === 0 ? (
        <Card className="p-6 text-center text-sm" style={{ color: C.faint }}>No staff accounts yet.</Card>
      ) : (
        <div className="space-y-2">
          {users.map((u) => (
            <Card key={u.id} className="p-4 flex items-center justify-between flex-wrap gap-3">
              <div>
                <p className="font-semibold text-sm flex items-center gap-2">
                  {u.name}
                  <StudentBadge variant={u.role === 'admin' ? 'info' : 'success'}>{u.role}</StudentBadge>
                  {u.suspended && <StudentBadge variant="danger">Suspended</StudentBadge>}
                </p>
                <p className="text-xs" style={{ color: C.body }}>{u.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <Btn
                  variant="outline"
                  tone={u.suspended ? 'jade' : 'danger'}
                  className="!text-xs !py-1.5"
                  onClick={() => update.mutate({ id: u.id, suspend: !u.suspended, reason: u.suspended ? '' : 'Suspended by super admin' })}
                >
                  {u.suspended ? 'Restore' : 'Suspend'}
                </Btn>
                <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => remove.mutate(u.id)}>
                  Delete
                </Btn>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New staff account">
        <div className="space-y-3">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 text-red-700 text-xs px-3 py-2">{error}</div>
          )}
          <Field label="Email">
            <TInput
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              onBlur={() => setEmailTouched(true)}
              placeholder="staff@aarvethu.com"
            />
          </Field>
          {emailTouched && emailError(form.email) && (
            <p className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {emailError(form.email)}
            </p>
          )}
          <Field label="Full name">
            <TInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" />
          </Field>
          <Field label="Role">
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            >
              <option value="support">Support</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
          <p className="text-[11px]" style={{ color: C.body }}>
            The account signs in with an emailed one-time code at the matching portal — there is no password.
          </p>
          <Btn full onClick={submitCreate} disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create account'}
          </Btn>
        </div>
      </Modal>
    </div>
  );
}
