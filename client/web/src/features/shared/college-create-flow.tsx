'use client';

// features/shared/college-create-flow.tsx — unified Admin + Support college
// creation. The operator first picks the listing type:
//   • Information Listing  — fast minimal create (identity, location, categories,
//     provenance + the server's mandatory contact fields).
//   • Verified Partner     — the 3-step CollegeCreateFullForm wizard.
// Both paths end at POST /admin/colleges and return one-time credentials.

import { useState } from 'react';
import { Btn, Field, Modal, TInput, TSelect } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import {
  useAdminCategories,
  useCreateCollegeAccount,
  type CollegeCredentials,
} from '@/features/admin/hooks';
import { CollegeCreateFullForm } from '@/features/admin/college-create-full-form';
import { INDIA_STATES_AND_UTS, PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import { isEmailShape } from '@/lib/email';

type ListingType = 'information_listing' | 'verified_partner';

const DEFAULT_CATEGORY_PROVENANCE = 'manual';

export function CollegeCreateFlow({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (credentials: CollegeCredentials) => void;
}) {
  const [listingType, setListingType] = useState<ListingType | null>(null);

  function reset() {
    setListingType(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleCreated(credentials: CollegeCredentials) {
    reset();
    onCreated(credentials);
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={listingType === null
        ? 'Add a college'
        : listingType === 'information_listing'
          ? 'New information listing'
          : 'New verified college partner'}
      wide
    >
      {listingType === null ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setListingType('information_listing')}
            className="rounded-2xl border border-lumina-border bg-white p-5 text-left transition-colors hover:border-lumina-trust hover:bg-lumina-muted/30"
          >
            <p className="text-base font-semibold text-lumina-foreground">AARVETHU Information Listing</p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Fast minimal create: name, short name, city/state, categories and source provenance. No claim of partnership; guidance only.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setListingType('verified_partner')}
            className="rounded-2xl border border-lumina-border bg-white p-5 text-left transition-colors hover:border-lumina-trust hover:bg-lumina-muted/30"
          >
            <p className="text-base font-semibold text-lumina-foreground">Verified College Partner</p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Chunked 3-step wizard: Identity &amp; Classification, Contacts &amp; Account, then Profile &amp; Media, with a live readiness checklist.
            </p>
          </button>
        </div>
      ) : null}

      {listingType === 'information_listing' ? (
        <InformationListingForm onCreated={handleCreated} onBack={reset} />
      ) : null}

      {listingType === 'verified_partner' ? (
        <div className="space-y-3">
          <button type="button" className="text-xs font-semibold text-lumina-trust underline" onClick={reset}>
            ← Choose a different listing type
          </button>
          <CollegeCreateFullForm
            onCreated={handleCreated}
            onCancel={handleClose}
            presetListingType="verified_partner"
            wizard
          />
        </div>
      ) : null}
    </Modal>
  );
}

function InformationListingForm({
  onCreated,
  onBack,
}: {
  onCreated: (credentials: CollegeCredentials) => void;
  onBack: () => void;
}) {
  const categories = useAdminCategories();
  const create = useCreateCollegeAccount();
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [ownership, setOwnership] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sourceProvenance, setSourceProvenance] = useState('manual');
  const [officialEmail, setOfficialEmail] = useState('');
  const [repName, setRepName] = useState('');
  const [error, setError] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!name.trim() || !shortName.trim() || !city.trim() || !state || !ownership || !categoryId) {
      setError('Complete all required fields.');
      return;
    }
    if (!isEmailShape(officialEmail.trim())) {
      setError('Please enter a valid official email.');
      return;
    }
    if (!repName.trim()) {
      setError('Representative name is required.');
      return;
    }
    create.mutate(
      {
        name: name.trim(),
        short_name: shortName.trim(),
        city: city.trim(),
        state,
        ownership,
        category_ids: [categoryId],
        official_email: officialEmail.trim(),
        rep_name: repName.trim(),
        listing_type: 'information_listing',
        source_provenance: sourceProvenance.trim() || DEFAULT_CATEGORY_PROVENANCE,
        last_checked_at: today,
        publish: true,
      },
      {
        onSuccess: (credentials) => onCreated(credentials),
        onError: (err) => setError(err instanceof Error ? err.message : 'Could not create the college.'),
      },
    );
  }

  return (
    <StudentCard className="p-4 sm:p-5">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-lumina-foreground">Information listing — minimal create</p>
          <button type="button" className="text-xs font-semibold text-lumina-trust underline" onClick={onBack}>
            ← Change listing type
          </button>
        </div>
        {error ? <StudentInlineError>{error}</StudentInlineError> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="College name" required>
            <TInput value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Short name" required>
            <TInput value={shortName} onChange={(e) => setShortName(e.target.value)} />
          </Field>
          <Field label="City" required>
            <TInput value={city} onChange={(e) => setCity(e.target.value)} />
          </Field>
          <Field label="State / UT" required>
            <TSelect value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">Select state</option>
              {INDIA_STATES_AND_UTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </TSelect>
          </Field>
          <Field label="Ownership" required>
            <TSelect value={ownership} onChange={(e) => setOwnership(e.target.value)}>
              <option value="">Select ownership</option>
              {PARTNER_OWNERSHIP_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}
            </TSelect>
          </Field>
          <Field label="Primary category" required>
            <TSelect value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Select category</option>
              {(categories.data?.categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </TSelect>
          </Field>
          <Field label="Source provenance" required hint="AISHE, Manual, Demo or the dataset name.">
            <TInput value={sourceProvenance} onChange={(e) => setSourceProvenance(e.target.value)} />
          </Field>
          <Field label="Official email" required>
            <TInput type="email" value={officialEmail} onChange={(e) => setOfficialEmail(e.target.value)} />
          </Field>
          <Field label="Representative name" required>
            <TInput value={repName} onChange={(e) => setRepName(e.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <Btn type="button" variant="outline" onClick={onBack}>Back</Btn>
          <Btn type="submit" tone="trust" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create information listing'}
          </Btn>
        </div>
      </form>
    </StudentCard>
  );
}
