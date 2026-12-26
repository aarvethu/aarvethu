'use client';

// features/shared/college-management-panel.tsx — the single Admin/Support
// College Management hub: shared directory (search/filter/pagination),
// unified CollegeCreateFlow, shared credential/delete/note modals, and the
// scoped profile editor. Admin and Support both mount this component; Support
// gets bankReadOnly + publish disabled (labeled "Admin only").

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Btn } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { CollegesDirectory } from '@/features/shared/colleges-table';
import { CredentialsModal, DeleteCollegeModal, NoteModal } from '@/features/shared/college-modals';
import { CollegeCreateFlow } from '@/features/shared/college-create-flow';
import { CollegeEditScopeProvider } from '@/features/college/edit-scope';
import { CollegeProfileEditorPage } from '@/features/college/profile/profile-editor-page';
import { useCollegePortal } from '@/features/college/hooks';
import { CollegeClassificationEditor } from '@/features/admin/college-classification-editor';
import {
  type CollegeCredentials,
  type CollegeRow,
  useCorrectCollege,
  useDeleteCollege,
  usePublishCollege,
  useResetCollegePassword,
  useSuspendCollege,
  useVerifyCollege,
} from '@/features/admin/hooks';

function ScopedCollegeEditor({ bankReadOnly, withClassification }: { bankReadOnly: boolean; withClassification: boolean }) {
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
      bankReadOnly={bankReadOnly}
      classificationEditor={withClassification ? (
        <CollegeClassificationEditor
          ownership={portal.data.college.ownership}
          categories={portal.data.categories ?? []}
        />
      ) : undefined}
      tabId="colleges"
      title="College profile"
      subtitle="Edit the profile exactly as the college sees it."
    />
  );
}

export function CollegeManagementPanel({
  onViewDetails,
  support = false,
}: {
  onViewDetails?: (college: CollegeRow) => void;
  support?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get('college');
  const createMode = searchParams.get('create') === '1';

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
  const [noteModal, setNoteModal] = useState<{ kind: 'correct' | 'suspend'; college: CollegeRow } | null>(null);

  const pushCollege = (collegeId: string | null, withCreate = false) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    if (!params.get('sub')) params.set('sub', 'directory');
    if (collegeId) params.set('college', collegeId); else params.delete('college');
    if (withCreate) params.set('create', '1'); else params.delete('create');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const openCollege = (college: CollegeRow | null) => pushCollege(college?.id ?? null, false);

  const openCreate = () => pushCollege(null, true);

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
    params.set('sub', 'directory');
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
        <ScopedCollegeEditor bankReadOnly={support} withClassification={!support} />
      </CollegeEditScopeProvider>
      <CredentialsModal
        credentials={credentials}
        open={credentialsOpen}
        saved={savedCredentials}
        onSavedChange={setSavedCredentials}
        onClose={() => setCredentialsOpen(false)}
      />
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-lumina-foreground">College Management</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            {support
              ? 'Support college directory, creation and profile maintenance. Bank details, publishing and deletion stay Admin-only.'
              : 'Provision college accounts and maintain their profiles.'}
          </p>
          <p className="mt-1 text-xs text-lumina-muted-foreground">
            <b>Add college</b> starts with the listing type: a fast <b>Information Listing</b> or the 3-step <b>Verified Partner</b> wizard. Login uses the official email + emailed OTP.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="trust" onClick={openCreate}>Add college</Btn>
        </div>
      </div>

      <CollegesDirectory
        enabled
        publishAdminOnly={support}
        onViewDetails={onViewDetails}
        onEdit={openCollege}
        onResetPassword={(college) => reset.mutate(college.id, { onSuccess: (value) => showCredentials({ ...value, email: value.email || `College login for ${college.name}` }) })}
        onDelete={support ? undefined : (college) => setDeleteTarget(college)}
        onVerify={support ? undefined : (college) => verify.mutate(college.id)}
        onPublish={support ? undefined : (college, published) => publish.mutate({ id: college.id, published })}
        onCorrect={support ? undefined : (college) => setNoteModal({ kind: 'correct', college })}
        onSuspend={support ? undefined : (college) => setNoteModal({ kind: 'suspend', college })}
        onRestore={support ? undefined : (college) => suspend.mutate({ id: college.id, reason: '' })}
      />

      <CollegeCreateFlow
        open={createMode}
        onClose={() => pushCollege(null, false)}
        onCreated={finishCreate}
      />

      <CredentialsModal
        credentials={credentials}
        open={credentialsOpen}
        saved={savedCredentials}
        onSavedChange={setSavedCredentials}
        onClose={() => setCredentialsOpen(false)}
      />

      {!support && <DeleteCollegeModal
        target={deleteTarget}
        pending={remove.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={(reason) => {
          if (!deleteTarget) return;
          remove.mutate({ id: deleteTarget.id, reason }, { onSuccess: () => setDeleteTarget(null) });
        }}
      />}

      <NoteModal
        open={noteModal !== null}
        title={noteModal?.kind === 'suspend' ? 'Suspend college' : 'Request correction'}
        label={noteModal?.kind === 'suspend' ? `Reason for suspending ${noteModal?.college.name ?? ''}` : `Correction note for ${noteModal?.college.name ?? ''}`}
        required
        pending={correct.isPending || suspend.isPending}
        onClose={() => setNoteModal(null)}
        onConfirm={(text) => {
          if (!noteModal) return;
          if (noteModal.kind === 'suspend') {
            suspend.mutate({ id: noteModal.college.id, reason: text }, { onSuccess: () => setNoteModal(null) });
          } else {
            correct.mutate({ id: noteModal.college.id, note: text }, { onSuccess: () => setNoteModal(null) });
          }
        }}
      />
    </div>
  );
}
