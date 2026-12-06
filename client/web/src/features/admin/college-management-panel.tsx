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
//
// One create path (user-directed 2026-10-20e): "Add college" opens the full
// CollegeCreateFullForm at ?create=1, collects every profile section on one page
// and provisions the account in a single submit. The former two-step wizard and
// the draft-then-edit detour are gone. Composition only: every write still rides
// /admin/colleges/{id}/*, with the existing validation, audit, auth and
// completion rules.

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Btn, Field, Modal, TInput } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { CollegesTable } from '@/features/shared/colleges-table';
import { CollegeEditScopeProvider } from '@/features/college/edit-scope';
import { CollegeProfileEditorPage } from '@/features/college/profile/profile-editor-page';
import { useCollegePortal } from '@/features/college/hooks';
import {
  CollegeCredentials,
  CollegeRow,
  useAdminColleges,
  useCorrectCollege,
  useDeleteCollege,
  useResetCollegePassword,
  useSuspendCollege,
  usePublishCollege,
  useVerifyCollege,
} from './hooks';
import { CollegeCreateFullForm } from './college-create-full-form';
import { CollegeClassificationEditor } from './college-classification-editor';

function ScopedCollegeEditor() {
  const portal = useCollegePortal();

  if (portal.isLoading) return <div className="space-y-4"><StudentSkeleton className="h-40 rounded-[32px]" /><StudentSkeleton className="h-72 rounded-[32px]" /></div>;
  if (portal.error) return <StudentCard className="p-5"><StudentInlineError>{portal.error instanceof Error ? portal.error.message : 'Unable to load the college profile.'}</StudentInlineError></StudentCard>;
  if (!portal.data) return null;

  return (
    <CollegeProfileEditorPage
      college={portal.data.college}
      completion={portal.data.completion}
      arv={portal.data.arv}
      categories={portal.data.categories}
      classificationEditor={
        <CollegeClassificationEditor
          ownership={portal.data.college.ownership}
          categories={portal.data.categories ?? []}
        />
      }
      tabId="colleges"
      title="College profile"
      subtitle="Edit the profile exactly as the college sees it."
    />
  );
}

function CredentialsDialog({ credentials, open, saved, onSavedChange, onClose }: {
  credentials: CollegeCredentials | null;
  open: boolean;
  saved: boolean;
  onSavedChange: (value: boolean) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open && credentials !== null} onClose={() => { if (saved) onClose(); }} title="One-time credentials">
      {credentials ? <div className="space-y-4">
        <StudentInlineError>Save this password now. It will not be shown again. Login uses emailed OTP — this password is a fallback.</StudentInlineError>
        {[['Email', credentials.email], ['Password', credentials.password]].map(([label, value]) => <div key={label} className="rounded-2xl bg-lumina-muted/60 p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{label}</p><div className="mt-2 flex items-center justify-between gap-3"><code className="break-all text-sm font-semibold">{value}</code><Btn variant="outline" className="!text-xs" onClick={() => navigator.clipboard.writeText(value)}>Copy</Btn></div></div>)}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saved} onChange={(event) => onSavedChange(event.target.checked)} /> I&apos;ve saved the password</label>
        <Btn disabled={!saved} onClick={onClose}>Done</Btn>
      </div> : null}
    </Modal>
  );
}

export function CollegeManagementPanel({ onViewDetails }: { onViewDetails?: (college: CollegeRow) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get('college');
  const createMode = searchParams.get('create') === '1';
  const colleges = useAdminColleges();
  const reset = useResetCollegePassword();
  const remove = useDeleteCollege();
  const verify = useVerifyCollege();
  const publish = usePublishCollege();
  const correct = useCorrectCollege();
  const suspend = useSuspendCollege();
  const [credentials, setCredentials] = useState<CollegeCredentials | null>(null);
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [savedCredentials, setSavedCredentials] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CollegeRow | null>(null);
  const [deleteName, setDeleteName] = useState('');
  const [deleteReason, setDeleteReason] = useState('');

  const pushCollege = (collegeId: string | null, withCreate = false) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    if (collegeId) params.set('college', collegeId); else params.delete('college');
    if (withCreate) params.set('create', '1'); else params.delete('create');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const openCollege = (college: CollegeRow | null) => pushCollege(college?.id ?? null, false);

  const openCreate = () => {
    pushCollege(null, true);
  };

  const showCredentials = (value: CollegeCredentials) => {
    setCredentials(value);
    setCredentialsOpen(true);
    setSavedCredentials(false);
  };

  // The account, every section and the media are already written when this
  // fires. Show the one-time credentials and return to the list — replace() so
  // Back does not land on a blank create form.
  const finishCreate = (value: CollegeCredentials) => {
    showCredentials(value);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    params.delete('college');
    params.delete('create');
    params.delete('s');
    params.delete('edit');
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (selectedId) return (
    <div className="space-y-4">
      <Btn variant="outline" onClick={() => openCollege(null)}>← Back to colleges</Btn>
      <CollegeEditScopeProvider collegeId={selectedId}>
        <ScopedCollegeEditor />
      </CollegeEditScopeProvider>
      <CredentialsDialog credentials={credentials} open={credentialsOpen} saved={savedCredentials} onSavedChange={setSavedCredentials} onClose={() => setCredentialsOpen(false)} />
    </div>
  );

  if (createMode) return (
    <CollegeCreateFullForm onCreated={finishCreate} onCancel={() => pushCollege(null, false)} />
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-lumina-foreground">College Management</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">Provision college accounts and maintain their profiles.</p>
          <p className="mt-1 text-xs text-lumina-muted-foreground"><b>Add college</b> opens every profile section on one page — fill it once and press <b>Create college</b>. Login uses the official email + emailed OTP.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="trust" onClick={openCreate}>Add college</Btn>
        </div>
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
        onPublish={(college, published) => publish.mutate({ id: college.id, published })}
        onCorrect={(college) => { const note = window.prompt('Correction note'); if (note) correct.mutate({ id: college.id, note }); }}
        onSuspend={(college) => { const reason = window.prompt('Suspend reason'); if (reason) suspend.mutate({ id: college.id, reason }); }}
        onRestore={(college) => suspend.mutate({ id: college.id, reason: '' })}
      />

      <CredentialsDialog credentials={credentials} open={credentialsOpen} saved={savedCredentials} onSavedChange={setSavedCredentials} onClose={() => setCredentialsOpen(false)} />

      <Modal open={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Delete college account">
        {deleteTarget ? <div className="space-y-4"><StudentInlineError>This disables the college login and removes the profile from active lists. History is retained.</StudentInlineError><p className="text-sm">Type <strong>{deleteTarget.name}</strong> to confirm.</p><TInput value={deleteName} onChange={(event) => setDeleteName(event.target.value)} /><Field label="Reason"><TInput value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} /></Field><Btn tone="danger" disabled={deleteName !== deleteTarget.name || !deleteReason || remove.isPending} onClick={() => remove.mutate({ id: deleteTarget.id, reason: deleteReason }, { onSuccess: () => setDeleteTarget(null) })}>Delete college</Btn></div> : null}
      </Modal>
    </div>
  );
}
