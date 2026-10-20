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
// Two create paths (user-directed 2026-10-20):
//   • "Add college" keeps the fast 10-field modal (credentials shown inline).
//   • "Add full profile" opens CollegeCreateWizard at ?create=1, provisions the
//     same draft, then routes to ?college=<id>&create=1 where the full
//     CollegeProfileEditorPage renders every edit card. Composition only: all
//     writes still ride /admin/colleges/{id}/*, with the existing validation,
//     audit, auth and completion rules.

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Btn, Field, Modal, TInput, TSelect } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentBadge, StudentInlineError, StudentProgress, StudentSkeleton } from '@/components/ui/student-feedback';
import { CollegesTable } from '@/features/shared/colleges-table';
import { CollegeEditScopeProvider } from '@/features/college/edit-scope';
import { CollegeProfileEditorPage, COMPLETION_SECTION, PROFILE_SECTION_IDS } from '@/features/college/profile/profile-editor-page';
import { useCollegePortal } from '@/features/college/hooks';
import { progressTone } from '@/lib/progress-status';
import { I } from '@/components/ui/icons';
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
import { CollegeCreateWizard, EMPTY_CREATE_FORM, officialEmailIssue } from './college-create-wizard';
import { PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import { emailError, isEmailShape } from '@/lib/email';

const SETUP_SECTION_TITLES: Record<string, string> = {
  hero: 'Hero & gallery',
  basic: 'Basic information',
  categories: 'Categories',
  legal: 'Legal & recognition',
  representative: 'Official representative',
  location: 'Contact & location',
  bank: 'Bank details',
  courses: 'Courses',
  admission: 'Admission process',
  placement: 'Placement',
  startup: 'Startup & career support',
  infrastructure: 'Infrastructure',
  hostel: 'Hostel & food',
  scholarships: 'Scholarships',
};

function ScopedCollegeEditor({ createMode, onShowCredentials, hasCredentials }: { createMode: boolean; onShowCredentials?: () => void; hasCredentials: boolean }) {
  const portal = useCollegePortal();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (portal.isLoading) return <div className="space-y-4"><StudentSkeleton className="h-40 rounded-[32px]" /><StudentSkeleton className="h-72 rounded-[32px]" /></div>;
  if (portal.error) return <StudentCard className="p-5"><StudentInlineError>{portal.error instanceof Error ? portal.error.message : 'Unable to load the college profile.'}</StudentInlineError></StudentCard>;
  if (!portal.data) return null;

  const { college, completion } = portal.data;
  const categories = portal.data.categories ?? [];
  const missing = new Set(completion.missing_sections || []);

  // Every edit card is reachable from the setup checklist, so "all fields in
  // create" is provable card-by-card. Completion labels come from the shared
  // COMPLETION_SECTION map; the three cards without a completion label are
  // derived from the portal payload exactly as the editor header does.
  function sectionComplete(id: string): boolean {
    if (id === 'categories') return categories.length > 0;
    if (id === 'bank') return !!college.bank_details?.account_name;
    if (id === 'scholarships') return !!college.scholarships;
    const labels = Object.entries(COMPLETION_SECTION)
      .filter(([, section]) => section === id)
      .map(([label]) => label);
    return labels.length > 0 && labels.every((label) => !missing.has(label));
  }

  function openSection(id: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    params.set('s', id);
    params.set('edit', '1');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-4">
      {createMode ? (
        <StudentCard className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-lumina-foreground">New college setup</h2>
              <p className="mt-1 text-sm text-lumina-muted-foreground">
                The draft account exists. Open each card below, fill it, and press its one <b>Save changes</b> — the same profile every college edits. Logo, cover photo and gallery live in <b>Hero &amp; gallery</b>: hover the image (or press Edit) to upload.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasCredentials && onShowCredentials ? <Btn variant="outline" onClick={onShowCredentials}>Show credentials</Btn> : null}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <StudentProgress value={completion.percent} tone={progressTone(completion.percent).tone} label="Profile completion" className="max-w-sm flex-1" />
            <span className="text-sm font-bold">{completion.percent}%</span>
          </div>

          <div className="mt-4">
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-lumina-foreground">Setup checklist</h3>
            <p className="mb-3 text-xs text-lumina-muted-foreground">All 14 profile cards. Open any card to fill its fields and save.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROFILE_SECTION_IDS.map((id) => {
                const complete = sectionComplete(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => openSection(id)}
                    className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-lumina-border bg-white px-3 py-2 text-left text-sm font-semibold text-lumina-foreground transition-colors hover:bg-lumina-muted/50"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <I.Check size={14} className={complete ? 'text-emerald-600' : 'text-lumina-muted-foreground'} />
                      <span className="truncate">{SETUP_SECTION_TITLES[id] ?? id}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StudentBadge variant={complete ? 'success' : 'warning'}>{complete ? 'Complete' : 'Incomplete'}</StudentBadge>
                      <I.ArrowR size={14} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </StudentCard>
      ) : null}
      <CollegeProfileEditorPage
        college={portal.data.college}
        completion={portal.data.completion}
        arv={portal.data.arv}
        categories={portal.data.categories}
        tabId="colleges"
        title={createMode ? 'Complete college profile' : 'College profile'}
        subtitle={createMode ? 'Fill every card to publish the profile. Login uses the official email + emailed OTP.' : 'Edit the profile exactly as the college sees it.'}
      />
    </div>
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
  const create = useCreateCollegeAccount();
  const reset = useResetCollegePassword();
  const remove = useDeleteCollege();
  const verify = useVerifyCollege();
  const correct = useCorrectCollege();
  const suspend = useSuspendCollege();
  const { data: categoryData } = useCollegeCategories();
  const categories = categoryData ?? [];
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<CreateCollegeInput>(EMPTY_CREATE_FORM);
  const [credentials, setCredentials] = useState<CollegeCredentials | null>(null);
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [savedCredentials, setSavedCredentials] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CollegeRow | null>(null);
  const [deleteName, setDeleteName] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [officialEmailTouched, setOfficialEmailTouched] = useState(false);
  const [repEmailTouched, setRepEmailTouched] = useState(false);
  const [formError, setFormError] = useState('');

  const pushCollege = (collegeId: string | null, withCreate = false) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    if (collegeId) params.set('college', collegeId); else params.delete('college');
    if (withCreate) params.set('create', '1'); else params.delete('create');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const openCollege = (college: CollegeRow | null) => pushCollege(college?.id ?? null, false);

  const openWizard = () => {
    setShowCreate(false);
    pushCollege(null, true);
  };

  const showCredentials = (value: CollegeCredentials) => {
    setCredentials(value);
    setCredentialsOpen(true);
    setSavedCredentials(false);
  };

  const startFullProfile = (value: CollegeCredentials) => {
    showCredentials(value);
    // Land on the Hero & gallery card in edit mode so logo, cover and gallery
    // uploads are the first thing available after the draft exists (gallery
    // cannot be created before the college_id does).
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'colleges');
    params.set('college', value.college_id);
    params.set('create', '1');
    params.set('s', 'hero');
    params.set('edit', '1');
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (selectedId) return (
    <div className="space-y-4">
      <Btn variant="outline" onClick={() => openCollege(null)}>← Back to colleges</Btn>
      <CollegeEditScopeProvider collegeId={selectedId}>
        <ScopedCollegeEditor
          createMode={createMode}
          hasCredentials={credentials !== null}
          onShowCredentials={() => { setSavedCredentials(false); setCredentialsOpen(true); }}
        />
      </CollegeEditScopeProvider>
      <CredentialsDialog credentials={credentials} open={credentialsOpen} saved={savedCredentials} onSavedChange={setSavedCredentials} onClose={() => setCredentialsOpen(false)} />
    </div>
  );

  if (createMode) return (
    <CollegeCreateWizard onCreated={startFullProfile} onCancel={() => pushCollege(null, false)} />
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-lumina-foreground">College Management</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">Provision draft accounts and maintain college profiles.</p>
          <p className="mt-1 text-xs text-lumina-muted-foreground"><b>Add college</b> creates a quick draft the college completes itself; <b>Add full profile</b> creates a draft and opens all 14 profile cards for you to fill now.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="outline" onClick={() => setShowCreate(true)}>Add college</Btn>
          <Btn tone="trust" onClick={openWizard}>Add full profile →</Btn>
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
          create.mutate(form, { onSuccess: (value) => { setShowCreate(false); setForm(EMPTY_CREATE_FORM); showCredentials(value); } });
        }}>
          {formError ? <StudentInlineError>{formError}</StudentInlineError> : null}
          {create.error ? <StudentInlineError>{create.error instanceof Error ? create.error.message : 'Unable to create the account.'}</StudentInlineError> : null}
          <p className="text-xs text-lumina-muted-foreground">Creates a draft profile and a login email. The college signs in at <b>/login → College Partner</b> with an emailed OTP and completes its own profile. Use <b>Add full profile</b> to fill the whole profile now.</p>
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

      <CredentialsDialog credentials={credentials} open={credentialsOpen} saved={savedCredentials} onSavedChange={setSavedCredentials} onClose={() => setCredentialsOpen(false)} />

      <Modal open={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Delete college account">
        {deleteTarget ? <div className="space-y-4"><StudentInlineError>This disables the college login and removes the profile from active lists. History is retained.</StudentInlineError><p className="text-sm">Type <strong>{deleteTarget.name}</strong> to confirm.</p><TInput value={deleteName} onChange={(event) => setDeleteName(event.target.value)} /><Field label="Reason"><TInput value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} /></Field><Btn tone="danger" disabled={deleteName !== deleteTarget.name || !deleteReason || remove.isPending} onClick={() => remove.mutate({ id: deleteTarget.id, reason: deleteReason }, { onSuccess: () => setDeleteTarget(null) })}>Delete college</Btn></div> : null}
      </Modal>
    </div>
  );
}
