// partners-panel.tsx — Super Admin "Landing Partners" tab (§6.1y).
//
// Manages the two landing rails (system.landing_partners): add / edit / delete /
// reorder partners and upload their WEBP logos. Lumina primitives only
// (StudentCard, Btn, Modal, TInput, TSelect, StudentBadge, StudentSkeleton,
// StudentInlineError).
'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Btn, Modal, TInput, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard, StudentCardHeader, StudentCardTitle } from '@/components/ui/student-card';
import { useToast } from '@/lib/toast-context';
import { useAuth } from '@/lib/auth-context';
import { apiErrorFields, apiErrorMessage } from '@/lib/api-client';
import { normalizeWebsiteInput, websiteError } from '@/lib/website-url';
import { ADMIN_HELP } from './help-content';
import {
  useAdminPartners, useCreatePartner, useUpdatePartner, useDeletePartner, useReorderPartners,
  type AdminPartner,
} from './hooks';
import { PartnersUploadDialog } from './partners-upload-dialog';
import { LandingHeroPanel } from './landing-hero-panel';

type Kind = 'learning' | 'career';

const KIND_LABEL: Record<Kind, string> = { learning: 'Learning Partners', career: 'Career Partners' };

// A partner read or mutation failure must show the server's named reason (e.g.
// the website-URL rejection) rather than generic copy, plus the request id for
// support triage. The server is the authoritative validator (trust rule §3.4);
// this only surfaces what it already said (§3.11 correlation).
const mutationErrorMessage = apiErrorMessage;

export function PartnersPanel() {
  // Admin reads wait for the exact role (§6.1): do not fire GET /admin/partners
  // until the session is restored and the admin role is known, avoiding 401s
  // while the initial /auth/me probe resolves.
  const { user, loading } = useAuth();
  const { data, isLoading, error } = useAdminPartners(!loading && user?.role === 'admin');
  const create = useCreatePartner();
  const update = useUpdatePartner();
  const remove = useDeletePartner();
  const reorder = useReorderPartners();
  const { notify } = useToast();

  const [addKind, setAddKind] = useState<Kind | null>(null);
  const [editTarget, setEditTarget] = useState<AdminPartner | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminPartner | null>(null);
  const [uploadTarget, setUploadTarget] = useState<AdminPartner | null>(null);
  // Server-authoritative field errors ({field: message}) from the last create/
  // edit 4xx, rendered inline on the exact input the server rejected (§3.4).
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const partners = data?.partners ?? [];
  const byKind = (kind: Kind) => partners.filter((p) => p.kind === kind);

  function move(kind: Kind, index: number, dir: -1 | 1) {
    const list = byKind(kind);
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    reorder.mutate(next.map((p) => p.id));
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LandingHeroPanel />
        <div className="space-y-4">
          {[0, 1].map((i) => <StudentSkeleton key={i} className="h-40 w-full" />)}
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-6">
        <LandingHeroPanel />
        <StudentInlineError>{mutationErrorMessage(error, 'Unable to load landing partners. Please retry.')}</StudentInlineError>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <LandingHeroPanel />
      {(['learning', 'career'] as const).map((kind) => {
        const list = byKind(kind);
        return (
          <StudentCard key={kind}>
            <StudentCardHeader className="flex items-center justify-between gap-3 pb-2">
              <div className="flex items-center gap-1">
                <StudentCardTitle className="text-lg">{KIND_LABEL[kind]}</StudentCardTitle>
                <InfoButton entry={ADMIN_HELP['partners.rails']} />
              </div>
              <Btn tone="trust" variant="outline" className="!text-xs !py-1.5" onClick={() => { setFormErrors({}); setAddKind(kind); }}>
                <I.Plus size={14} className="mr-1 inline" /> Add partner
              </Btn>
            </StudentCardHeader>
            <div className="px-6 pb-6 space-y-3">
              {list.length === 0 ? (
                <p className="text-sm text-lumina-muted-foreground">No partners yet.</p>
              ) : (
                list.map((p, index) => (
                  <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-lumina-border bg-lumina-card p-3">
                    <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-lumina-muted">
                      {p.image_url ? (
                        <Image src={p.image_url} alt={p.title} width={80} height={50} unoptimized className="h-12 w-20 object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-lumina-muted-foreground">No image</div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-lumina-foreground">{p.title}</p>
                      <a
                        href={p.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1 truncate text-[11px] text-lumina-muted-foreground hover:underline"
                      >
                        {p.website_url} <I.ExternalLink size={11} />
                      </a>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StudentBadge variant={p.uploaded ? 'success' : 'warning'}>
                          {p.uploaded ? `Logo ${p.width}×${p.height}` : 'Placeholder'}
                        </StudentBadge>
                        {!p.uploaded && <InfoButton entry={ADMIN_HELP['partners.placeholder']} />}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Btn variant="ghost" className="!min-h-[40px] !min-w-[40px] sm:!min-h-0 sm:!min-w-0 !px-2 !py-1" disabled={index === 0 || reorder.isPending} onClick={() => move(kind, index, -1)}>↑</Btn>
                      <Btn variant="ghost" className="!min-h-[40px] !min-w-[40px] sm:!min-h-0 sm:!min-w-0 !px-2 !py-1" disabled={index === list.length - 1 || reorder.isPending} onClick={() => move(kind, index, 1)}>↓</Btn>
                      <InfoButton entry={ADMIN_HELP['partners.row.reorder']} />
                      <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => setUploadTarget(p)}>Replace logo</Btn>
                      <InfoButton entry={ADMIN_HELP['partners.row.logo']} />
                      <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => { setFormErrors({}); setEditTarget(p); }}>
                        <I.Pencil size={12} className="mr-1 inline" /> Edit
                      </Btn>
                      <InfoButton entry={ADMIN_HELP['partners.row.edit']} />
                      <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => setDeleteTarget(p)}>
                        <I.Trash2 size={12} className="mr-1 inline" /> Delete
                      </Btn>
                      <InfoButton entry={ADMIN_HELP['partners.row.delete']} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </StudentCard>
        );
      })}

      {addKind && (
        <PartnerFormModal
          title={`Add ${KIND_LABEL[addKind]} partner`}
          submitting={create.isPending}
          serverErrors={formErrors}
          onClose={() => { setAddKind(null); setFormErrors({}); }}
          onSubmit={(title, website) => {
            create.mutate(
              { kind: addKind, title, website_url: website },
              {
                onSuccess: () => { notify('Partner added.'); setAddKind(null); setFormErrors({}); },
                onError: (e) => {
                  setFormErrors(apiErrorFields(e));
                  notify(mutationErrorMessage(e, 'Could not add partner.'), 'error');
                },
              },
            );
          }}
        />
      )}

      {editTarget && (
        <PartnerFormModal
          title="Edit partner"
          initialTitle={editTarget.title}
          initialWebsite={editTarget.website_url}
          submitting={update.isPending}
          serverErrors={formErrors}
          onClose={() => { setEditTarget(null); setFormErrors({}); }}
          onSubmit={(title, website) => {
            update.mutate(
              { id: editTarget.id, title, website_url: website },
              {
                onSuccess: () => { notify('Partner updated.'); setEditTarget(null); setFormErrors({}); },
                onError: (e) => {
                  setFormErrors(apiErrorFields(e));
                  notify(mutationErrorMessage(e, 'Could not update partner.'), 'error');
                },
              },
            );
          }}
        />
      )}

      {deleteTarget && (
        <Modal open onClose={() => setDeleteTarget(null)} title="Delete partner">
          <div className="space-y-4">
            <p className="text-sm">Delete <b>{deleteTarget.title}</b> from the landing rails? This also removes its uploaded logo.</p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Btn>
              <Btn
                tone="danger"
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(deleteTarget.id, {
                    onSuccess: () => { notify('Partner deleted.'); setDeleteTarget(null); },
                    onError: (e) => notify(mutationErrorMessage(e, 'Could not delete partner.'), 'error'),
                  });
                }}
              >
                {remove.isPending ? 'Deleting…' : 'Delete'}
              </Btn>
            </div>
          </div>
        </Modal>
      )}

      <PartnersUploadDialog
        partner={uploadTarget}
        open={!!uploadTarget}
        onClose={() => setUploadTarget(null)}
      />
    </div>
  );
}

// titleFieldError mirrors the server's validateTitle (1..120 runes) so the
// Save button is gated before any round-trip.
function titleFieldError(raw: string): string {
  const title = raw.trim();
  if (!title) return 'Title is required';
  if ([...title].length > 120) return 'Title must be 120 characters or fewer';
  return '';
}

function PartnerFormModal({ title, initialTitle = '', initialWebsite = '', serverErrors = {}, submitting, onClose, onSubmit }: {
  title: string;
  initialTitle?: string;
  initialWebsite?: string;
  serverErrors?: Record<string, string>;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (title: string, website: string) => void;
}) {
  const [value, setValue] = useState(initialTitle);
  const [website, setWebsite] = useState(initialWebsite);
  const [titleTouched, setTitleTouched] = useState(false);
  const [websiteTouched, setWebsiteTouched] = useState(false);

  const titleErr = titleFieldError(value);
  const websiteErr = websiteError(website, true);
  const valid = !titleErr && !websiteErr;
  const normalizedWebsite = normalizeWebsiteInput(website);
  const showsPrefix = valid && normalizedWebsite !== website.trim();

  return (
    <Modal open onClose={onClose} title={title}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-lumina-muted-foreground">Title</label>
          <TInput
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => setTitleTouched(true)}
            placeholder="e.g. Learning Partner A"
          />
          {titleTouched && titleErr
            ? <p className="mt-1 text-xs text-red-700">{titleErr}</p>
            : serverErrors.title && <p className="mt-1 text-xs text-red-700">{serverErrors.title}</p>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-lumina-muted-foreground">Website URL</label>
          <TInput
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            onBlur={() => setWebsiteTouched(true)}
            placeholder="https://example.com"
          />
          {websiteTouched && websiteErr
            ? <p className="mt-1 text-xs text-red-700">{websiteErr}</p>
            : serverErrors.website_url && <p className="mt-1 text-xs text-red-700">{serverErrors.website_url}</p>}
          {websiteTouched && !websiteErr && showsPrefix && (
            <p className="mt-1 text-xs text-lumina-muted-foreground">Saves as {normalizedWebsite}</p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Btn>
          <Btn tone="trust" disabled={!valid || submitting} onClick={() => onSubmit(value.trim(), website.trim())}>
            {submitting ? 'Saving…' : 'Save'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
