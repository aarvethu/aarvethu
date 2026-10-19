'use client';

// features/admin/college-management-panel.tsx — Super-Admin college management.
//
// This is the admin-owned sibling of features/support/college-management.tsx.
// §5 forbids features/admin importing features/support internals, so the card
// list + create/reset/delete flows are adapted here (not moved) against the same
// shared CollegesTable and the same admin hooks. One intentional difference:
// Super Admin owns the bank reveal, so the scoped editor renders without
// bankReadOnly (Support passes bankReadOnly). Server-side enforcement is
// unchanged — Support bank writes are still rejected independently.

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Btn, Field, Modal, TInput, TSelect } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { CollegesTable } from '@/features/shared/colleges-table';
import { CollegeEditScopeProvider } from '@/features/college/edit-scope';
import { CollegeProfileEditorPage } from '@/features/college/profile/profile-editor-page';
import { useCollegePortal } from '@/features/college/hooks';
import {
  CollegeCredentials,
  CollegeRow,
  CreateCollegeInput,
  useAdminColleges,
  useCorrectCollege,
  useCreateCollegeAccount,
  useDeleteCollege,
  useResetCollegePassword,
  useSuspendCollege,
  useVerifyCollege,
} from './hooks';
import { PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import { emailError, isEmailShape } from '@/lib/email';
import { INSTITUTIONAL_EMAIL_MESSAGE, isInstitutionalEmail } from '@/lib/college-email';

const EMPTY_FORM: CreateCollegeInput = { name: '', category_ids: [], ownership: '', state: '', city: '', official_email: '', rep_name: '', rep_designation: '', rep_email: '', rep_mobile: '' };

// officialEmailIssue mirrors the Go collegeemail.IsFreeMail check pre-send,
// shape first. Staff-typed addresses remain blur-shape-only (Option A,
// user-directed 2026-10-13); the institutional policy still blocks an unknown
// free-mail college because the server refuses it authoritatively.
function officialEmailIssue(value: string): string {
  if (!value.trim()) return 'Please enter a valid official email.';
  if (!isEmailShape(value)) return emailError(value) ?? 'Please enter a valid official email.';
  if (!isInstitutionalEmail(value)) return INSTITUTIONAL_EMAIL_MESSAGE;
  return '';
}

function ScopedCollegeEditor() {
  const portal = useCollegePortal();
  if (portal.isLoading) return <div className="space-y-4"><StudentSkeleton className="h-40 rounded-[32px]" /><StudentSkeleton className="h-72 rounded-[32px]" /></div>;
  if (portal.error) return <StudentCard className="p-5"><StudentInlineError>{portal.error instanceof Error ? portal.error.message : 'Unable to load the college profile.'}</StudentInlineError></StudentCard>;
  if (!portal.data) return null;
  return <CollegeProfileEditorPage college={portal.data.college} completion={portal.data.completion} arv={portal.data.arv} categories={portal.data.categories} />;
}

export function CollegeManagementPanel({ onViewDetails }: { onViewDetails?: (college: CollegeRow) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get('college');
  const colleges = useAdminColleges();
  const create = useCreateCollegeAccount();
  const reset = useResetCollegePassword();
  const remove = useDeleteCollege();
  const verify = useVerifyCollege();
  const correct = useCorrectCollege();
  const suspend = useSuspendCollege();
  const { data: categoryData } = useCollegeCategories();
  const categories = categoryData ?? [];
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<CreateCollegeInput>(EMPTY_FORM);
  const [credentials, setCredentials] = useState<CollegeCredentials | null>(null);
  const [savedCredentials, setSavedCredentials] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CollegeRow | null>(null);
  const [deleteName, setDeleteName] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [officialEmailTouched, setOfficialEmailTouched] = useState(false);
  const [repEmailTouched, setRepEmailTouched] = useState(false);
  const [formError, setFormError] = useState('');

  const openCollege = (college: CollegeRow | null) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    if (college) params.set('college', college.id); else params.delete('college');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const showCredentials = (value: CollegeCredentials) => {
    setCredentials(value);
    setSavedCredentials(false);
  };

  if (selectedId) return (
    <div className="space-y-4">
      <Btn variant="outline" onClick={() => openCollege(null)}>← Back to colleges</Btn>
      <CollegeEditScopeProvider collegeId={selectedId}><ScopedCollegeEditor /></CollegeEditScopeProvider>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-2xl font-semibold text-lumina-foreground">College Management</h2><p className="mt-1 text-sm text-lumina-muted-foreground">Provision draft accounts and maintain college profiles.</p></div>
        <Btn tone="trust" onClick={() => setShowCreate(true)}>Add college</Btn>
      </div>
      {colleges.error ? <StudentCard className="p-5"><StudentInlineError>{colleges.error instanceof Error ? colleges.error.message : 'Unable to load colleges.'}</StudentInlineError></StudentCard> : null}
      <CollegesTable
        colleges={colleges.data?.colleges}
        loading={colleges.isLoading}
        onViewDetails={onViewDetails}
        onEdit={openCollege}
        onResetPassword={(college) => reset.mutate(college.id, { onSuccess: (value) => showCredentials({ ...value, email: value.email || `College login for ${college.name}` }) })}
        onDelete={(college) => { setDeleteTarget(college); setDeleteName(''); setDeleteReason(''); }}
        onVerify={(college) => verify.mutate(college.id)}
        onCorrect={(college) => { const note = window.prompt('Correction note'); if (note) correct.mutate({ id: college.id, note }); }}
        onSuspend={(college) => { const reason = window.prompt('Suspend reason'); if (reason) suspend.mutate({ id: college.id, reason }); }}
        onRestore={(college) => suspend.mutate({ id: college.id, reason: '' })}
      />

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Add college account">
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          setOfficialEmailTouched(true);
          setRepEmailTouched(true);
          const issue = officialEmailIssue(form.official_email);
          if (issue) {
            setFormError(issue);
            return;
          }
          if (form.rep_email && !isEmailShape(form.rep_email)) {
            setFormError('Please enter a valid representative email.');
            return;
          }
          setFormError('');
          create.mutate(form, { onSuccess: (value) => { setShowCreate(false); setForm(EMPTY_FORM); showCredentials(value); } });
        }}>
          {formError ? <StudentInlineError>{formError}</StudentInlineError> : null}
          {create.error ? <StudentInlineError>{create.error instanceof Error ? create.error.message : 'Unable to create the account.'}</StudentInlineError> : null}
          <p className="text-xs text-lumina-muted-foreground">Creates a draft profile and a login email. The college signs in at <b>/login → College Partner</b> with an emailed OTP and completes its own profile.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Institution name"><TInput required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label="Official / login email"><TInput required type="email" value={form.official_email} onChange={(event) => setForm({ ...form, official_email: event.target.value })} onBlur={() => setOfficialEmailTouched(true)} />{officialEmailTouched && officialEmailIssue(form.official_email) ? <p className="mt-1 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">{officialEmailIssue(form.official_email)}</p> : null}</Field>
            <Field label="Institution type"><TSelect required value={form.category_ids[0] ?? ''} disabled={categories.length === 0} onChange={(event) => setForm({ ...form, category_ids: event.target.value ? [event.target.value] : [] })}><option value="">{categories.length === 0 ? 'Loading…' : 'Select type'}</option>{categories.map((c) => { const id = c.id ?? c.slug ?? c.category; return <option key={id} value={id}>{c.category}</option>; })}</TSelect></Field>
            <Field label="Ownership"><TSelect required value={form.ownership} onChange={(event) => setForm({ ...form, ownership: event.target.value })}><option value="">Select ownership</option>{PARTNER_OWNERSHIP_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}</TSelect></Field>
            <Field label="State"><TInput required value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} /></Field>
            <Field label="City"><TInput required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></Field>
            <Field label="Representative name"><TInput required value={form.rep_name} onChange={(event) => setForm({ ...form, rep_name: event.target.value })} /></Field>
            <Field label="Representative designation"><TInput value={form.rep_designation} onChange={(event) => setForm({ ...form, rep_designation: event.target.value })} /></Field>
            <Field label="Representative email"><TInput type="email" value={form.rep_email} onChange={(event) => setForm({ ...form, rep_email: event.target.value })} onBlur={() => setRepEmailTouched(true)} />{repEmailTouched && emailError(form.rep_email ?? '') ? <p className="mt-1 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">{emailError(form.rep_email ?? '')}</p> : null}</Field>
            <Field label="Representative mobile"><TInput inputMode="tel" value={form.rep_mobile} onChange={(event) => setForm({ ...form, rep_mobile: event.target.value })} /></Field>
          </div>
          <button type="submit" disabled={create.isPending || form.category_ids.length === 0} className="min-h-[44px] rounded-xl bg-lumina-primary px-4 py-2 text-sm font-semibold text-lumina-primary-foreground disabled:opacity-50">{create.isPending ? 'Creating…' : 'Create account'}</button>
        </form>
      </Modal>

      <Modal open={credentials !== null} onClose={() => { if (savedCredentials) setCredentials(null); }} title="One-time credentials">
        {credentials ? <div className="space-y-4">
          <StudentInlineError>Save this password now. It will not be shown again. Login uses emailed OTP — this password is a fallback.</StudentInlineError>
          {[['Email', credentials.email], ['Password', credentials.password]].map(([label, value]) => <div key={label} className="rounded-2xl bg-lumina-muted/60 p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{label}</p><div className="mt-2 flex items-center justify-between gap-3"><code className="break-all text-sm font-semibold">{value}</code><Btn variant="outline" className="!text-xs" onClick={() => navigator.clipboard.writeText(value)}>Copy</Btn></div></div>)}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={savedCredentials} onChange={(event) => setSavedCredentials(event.target.checked)} /> I&apos;ve saved the password</label>
          <Btn disabled={!savedCredentials} onClick={() => setCredentials(null)}>Done</Btn>
        </div> : null}
      </Modal>

      <Modal open={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Delete college account">
        {deleteTarget ? <div className="space-y-4"><StudentInlineError>This disables the college login and removes the profile from active lists. History is retained.</StudentInlineError><p className="text-sm">Type <strong>{deleteTarget.name}</strong> to confirm.</p><TInput value={deleteName} onChange={(event) => setDeleteName(event.target.value)} /><Field label="Reason"><TInput value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} /></Field><Btn tone="danger" disabled={deleteName !== deleteTarget.name || !deleteReason || remove.isPending} onClick={() => remove.mutate({ id: deleteTarget.id, reason: deleteReason }, { onSuccess: () => setDeleteTarget(null) })}>Delete college</Btn></div> : null}
      </Modal>
    </div>
  );
}
