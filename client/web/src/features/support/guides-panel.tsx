// features/support/guides-panel.tsx — support console guide (consultant)
// management (user-directed 2026-10-11): list, create, verify, suspend,
// delete. Guide accounts are provisioned here or via the public /partner hub's
// guide tab; the credentials are ordinary staff credentials (email + password).
'use client';
import { useState } from 'react';
import { Card, Btn, Modal, TInput, Field } from '@/components/ui';
import { StudentBadge } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { useGuides, useCreateGuide, useUpdateGuide, useDeleteGuide } from './hooks';

const empty = {
  email: '', password: '', name: '', display_name: '', headline: '',
  specialties: '', regions: '', experience_years: 0, guidance_fee_default: 0,
};

export function GuidesPanel() {
  const { data, isLoading } = useGuides();
  const create = useCreateGuide();
  const update = useUpdateGuide();
  const remove = useDeleteGuide();

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');

  const guides = data?.guides ?? [];

  const submit = () => {
    setError('');
    if (!form.email || !form.name || form.password.length < 8) {
      setError('Email, name and an 8+ character password are required.');
      return;
    }
    create.mutate(
      {
        email: form.email,
        password: form.password,
        name: form.name,
        display_name: form.display_name || form.name,
        headline: form.headline,
        specialties: form.specialties ? form.specialties.split(',').map((s) => s.trim()).filter(Boolean) : [],
        regions: form.regions ? form.regions.split(',').map((s) => s.trim()).filter(Boolean) : [],
        experience_years: Number(form.experience_years) || 0,
        guidance_fee_default: Number(form.guidance_fee_default) || 0,
      },
      {
        onSuccess: () => { setShowCreate(false); setForm(empty); },
        onError: (e) => setError((e as { body?: { error?: string } })?.body?.error || 'Could not create guide'),
      }
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <p className="text-sm font-bold">Guides</p>
        <StudentBadge variant="info">{guides.length}</StudentBadge>
        <div className="flex-1" />
        <Btn onClick={() => { setError(''); setShowCreate(true); }}>New guide</Btn>
      </div>

      {isLoading ? (
        <p className="text-sm" style={{ color: C.faint }}>Loading…</p>
      ) : guides.length === 0 ? (
        <Card className="p-6 text-center text-sm" style={{ color: C.faint }}>No guides yet.</Card>
      ) : (
        <div className="space-y-2">
          {guides.map((g) => (
            <Card key={g.id} className="p-4 flex items-center justify-between flex-wrap gap-3">
              <div>
                <p className="font-semibold text-sm flex items-center gap-2">
                  {g.name}
                  {g.verified && <StudentBadge variant="success">Verified</StudentBadge>}
                  {g.suspended && <StudentBadge variant="danger">Suspended</StudentBadge>}
                </p>
                <p className="text-xs" style={{ color: C.body }}>
                  {g.email}
                  {g.headline ? ` · ${g.headline}` : ''}
                  {g.specialties?.length ? ` · ${g.specialties.join(', ')}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Btn
                  variant="outline"
                  tone={g.verified ? 'trust' : 'jade'}
                  className="!text-xs !py-1.5"
                  onClick={() => update.mutate({ id: g.id, verified: !g.verified })}
                >
                  {g.verified ? 'Unverify' : 'Verify'}
                </Btn>
                <Btn
                  variant="outline"
                  tone={g.suspended ? 'jade' : 'danger'}
                  className="!text-xs !py-1.5"
                  onClick={() => update.mutate({ id: g.id, suspend: !g.suspended, reason: g.suspended ? '' : 'Suspended by support' })}
                >
                  {g.suspended ? 'Restore' : 'Suspend'}
                </Btn>
                <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => remove.mutate(g.id)}>
                  Delete
                </Btn>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New guide account">
        <div className="space-y-3">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 text-red-700 text-xs px-3 py-2">{error}</div>
          )}
          <Field label="Email"><TInput value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="guide@example.com" /></Field>
          <Field label="Full name"><TInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" /></Field>
          <Field label="Temporary password"><TInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" /></Field>
          <Field label="Display name (optional)"><TInput value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="Shown to students" /></Field>
          <Field label="Headline (optional)"><TInput value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="e.g. Engineering admissions mentor" /></Field>
          <Field label="Specialties (comma-separated)"><TInput value={form.specialties} onChange={(e) => setForm({ ...form, specialties: e.target.value })} placeholder="Engineering, Medicine" /></Field>
          <Field label="Regions (comma-separated)"><TInput value={form.regions} onChange={(e) => setForm({ ...form, regions: e.target.value })} placeholder="Tamil Nadu, Kerala" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Experience (years)"><TInput type="number" value={String(form.experience_years)} onChange={(e) => setForm({ ...form, experience_years: Number(e.target.value) })} /></Field>
            <Field label="Guidance fee (credits)"><TInput type="number" value={String(form.guidance_fee_default)} onChange={(e) => setForm({ ...form, guidance_fee_default: Number(e.target.value) })} /></Field>
          </div>
          <Btn full onClick={submit} disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create guide'}</Btn>
        </div>
      </Modal>
    </div>
  );
}
