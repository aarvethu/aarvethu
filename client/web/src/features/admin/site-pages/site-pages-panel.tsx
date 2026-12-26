// site-pages-panel.tsx — the Super Admin Site Pages editor (migrations
// 083/084). One instance per document (Contact, Terms, Privacy, Refund, Fees,
// Service Levels), mounted by AdminArea for the matching ?tab= id.
//
// It composes Lumina primitives only: version badges, a Word-like canvas
// (WordCanvas), a draft-to-localStorage affordance, a Preview, and a versioned
// Publish. Publishing is never in place: the server writes a new row and an
// append-only audit entry. The Contact tab additionally edits the structured
// company profile (system.app_config 'company_profile').
'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Btn, Modal, TInput, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard, StudentCardHeader, StudentCardTitle } from '@/components/ui/student-card';
import { RichText } from '@/components/rich-text';
import { ApiError } from '@/lib/api-client';
import { useToast } from '@/lib/toast-context';
import { ADMIN_HELP } from '../help-content';
import {
  useSitePage, useSiteHistory, usePublishSitePage,
  useCompanyProfileAdmin, useUpdateCompanyProfile,
  type SitePageDoc, type CompanyProfile,
} from '../hooks';
import { WordCanvas } from './word-canvas';

const PAGE_LABELS: Record<string, string> = {
  contact: 'Contact & Grievances',
  terms: 'Terms & Conditions',
  privacy: 'Privacy Notice',
  refund_policy: 'Refund Policy',
  fee_schedule: 'Fee & Charges',
  service_levels: 'Service Levels',
  guide_partner_agreement: 'Guide Partner Agreement',
};
const PAGE_ROUTES: Record<string, string> = {
  contact: '/contact',
  terms: '/terms',
  privacy: '/privacy',
  refund_policy: '/refund-policy',
  fee_schedule: '/fees',
  service_levels: '/support-sla',
  guide_partner_agreement: '/guide-agreement',
};
const PAGE_HELP: Record<string, string> = {
  contact: 'site.contact',
  terms: 'site.terms',
  privacy: 'site.privacy',
  refund_policy: 'site.refund',
  fee_schedule: 'site.fees',
  service_levels: 'site.sla',
  guide_partner_agreement: 'site.guide-agreement',
};

/** Convert the legacy `## Heading` plain-text body into canvas HTML. */
function legacyToHtml(content: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return content
    .split('\n\n')
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      const heading = /^#{1,3}\s+(.*)$/.exec(trimmed);
      if (heading) return `<h2>${esc(heading[1].trim())}</h2>`;
      return `<p>${esc(trimmed).replace(/\n/g, '<br>')}</p>`;
    })
    .join('');
}

function nextVersion(current: string): string {
  const m = /^(\d+)\.(\d+)$/.exec(current || '');
  if (!m) return '1.1';
  return `${m[1]}.${Number(m[2]) + 1}`;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function SitePagesPanel({ docKey }: { docKey: string }) {
  const label = PAGE_LABELS[docKey] ?? docKey;
  const route = PAGE_ROUTES[docKey] ?? '/';
  const draftKey = `site-page-draft:${docKey}`;
  const isSplit = docKey === 'contact' || docKey === 'guide_partner_agreement';
  const [inlinePreview, setInlinePreview] = useState(false);

  const { data, isLoading, error } = useSitePage(docKey);
  const { data: historyData } = useSiteHistory(docKey);
  const publish = usePublishSitePage();
  const { notify } = useToast();

  const [content, setContent] = useState('');
  const [version, setVersion] = useState('1.1');
  const [effectiveDate, setEffectiveDate] = useState(todayISO());
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<SitePageDoc | null>(null);
  const initializedFor = useRef<string | null>(null);

  // Load the current version (or a browser draft, if one is newer) once the
  // row arrives. The id guard means a background refetch never clobbers edits.
  useEffect(() => {
    if (!data?.page) return;
    if (initializedFor.current === data.page.id) return;
    const draft = typeof window !== 'undefined' ? window.localStorage.getItem(draftKey) : null;
    const body = data.content_html ? data.page.content : legacyToHtml(data.page.content);
    setContent(draft ?? body);
    setVersion(nextVersion(data.page.version));
    setEffectiveDate(todayISO());
    initializedFor.current = data.page.id;
  }, [data, draftKey]);

  // Keep a browser draft so a refresh or a section switch does not lose work.
  useEffect(() => {
    if (initializedFor.current == null) return;
    try {
      window.localStorage.setItem(draftKey, content);
    } catch {
      /* storage full or disabled — drafting is a convenience, not a guarantee */
    }
  }, [content, draftKey]);

  const dirty = useMemo(() => {
    if (!data?.page) return content.trim().length > 0;
    const serverBody = data.content_html ? data.page.content : legacyToHtml(data.page.content);
    return content !== serverBody;
  }, [content, data]);

  function doPublish() {
    publish.mutate(
      { key: docKey, content_html: content, version, effective_date: effectiveDate },
      {
        onSuccess: (res) => {
          window.localStorage.removeItem(draftKey);
          // Do NOT pin initializedFor here: the invalidated query refetches the
          // new (sanitized) row, and the effect then reloads the editor from the
          // stored truth so the canvas cannot drift from what was saved.
          notify(`${label} published as v${res.page.version}.`);
        },
        onError: (e) => notify(e instanceof Error ? e.message : 'Could not publish.'),
      },
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <StudentSkeleton className="h-16 w-full" />
        <StudentSkeleton className="h-[480px] w-full" />
      </div>
    );
  }
  // A not-yet-published page (404) is a publication state, not a failure: the
  // editor still renders so the first version can be authored and published.
  const unpublished = error instanceof ApiError && error.status === 404;
  if (error && !unpublished) {
    return <StudentInlineError>Unable to load {label}. Please retry.</StudentInlineError>;
  }

  const published = historyData?.history ?? [];

  return (
    <div className="space-y-6">
      <StudentCard>
        <StudentCardHeader className="flex flex-wrap items-center justify-between gap-3 pb-2">
          <div>
            <div className="flex items-center gap-1">
              <StudentCardTitle className="text-lg">{label}</StudentCardTitle>
              <InfoButton entry={ADMIN_HELP[PAGE_HELP[docKey]]} />
            </div>
            <p className="mt-0.5 text-xs text-lumina-muted-foreground">
              Public page: <span className="font-medium text-lumina-foreground">{route}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data?.page ? (
              <>
                <StudentBadge variant="info">Current v{data.page.version}</StudentBadge>
                <StudentBadge variant="info">Effective {data.page.effective_date}</StudentBadge>
                {data.page.published_by && (
                  <StudentBadge variant="info">by {data.page.published_by}</StudentBadge>
                )}
              </>
            ) : (
              <StudentBadge variant="warning">Not published</StudentBadge>
            )}
            {dirty && <StudentBadge variant="warning">Unsaved changes</StudentBadge>}
          </div>
        </StudentCardHeader>
      </StudentCard>

      {docKey === 'contact' && <CompanyProfileCard />}

      <StudentCard className={isSplit ? 'max-w-3xl p-4 md:p-5' : 'p-4 md:p-5'}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-lumina-foreground">Page content</p>
          {isSplit ? (
            <div className="inline-flex rounded-xl border border-lumina-border p-1" role="group" aria-label="Editor mode">
              <button
                type="button"
                aria-pressed={!inlinePreview}
                onClick={() => setInlinePreview(false)}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold ${!inlinePreview ? 'bg-lumina-primary text-white' : 'text-lumina-foreground'}`}
              >
                Edit
              </button>
              <button
                type="button"
                aria-pressed={inlinePreview}
                onClick={() => setInlinePreview(true)}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold ${inlinePreview ? 'bg-lumina-primary text-white' : 'text-lumina-foreground'}`}
              >
                Preview
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="text-xs font-semibold text-lumina-primary underline underline-offset-2"
            >
              Preview
            </button>
          )}
        </div>
        {isSplit && inlinePreview ? (
          <div className="rounded-2xl border border-lumina-border p-4">
            <RichText content={content} />
          </div>
        ) : (
          <WordCanvas value={content} onChange={setContent} />
        )}
      </StudentCard>

      <StudentCard className="p-6">
        <StudentCardTitle className="text-base">Publish a new version</StudentCardTitle>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Publishing writes a new version and retires the current one — the previous text is kept and can be
          restored from History. Super Admin only.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-lumina-muted-foreground">New version</label>
            <TInput value={version} onChange={(e) => setVersion(e.target.value)} placeholder="e.g. 1.1" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-lumina-muted-foreground">Effective date</label>
            <TInput
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Btn onClick={doPublish} disabled={publish.isPending || !content.trim() || !version.trim()}>
            {publish.isPending ? 'Publishing…' : `Publish v${version}`}
          </Btn>
          <button
            type="button"
            className="text-xs font-medium text-lumina-muted-foreground hover:underline"
            onClick={() => {
              const serverBody = data?.page
                ? data.content_html
                  ? data.page.content
                  : legacyToHtml(data.page.content)
                : '';
              setContent(serverBody);
              window.localStorage.removeItem(draftKey);
              notify('Draft discarded.');
            }}
          >
            Discard changes
          </button>
        </div>
      </StudentCard>

      <StudentCard className="p-6">
        <StudentCardTitle className="text-base">History</StudentCardTitle>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          The last published versions, newest first.
        </p>
        {published.length === 0 ? (
          <p className="mt-3 text-sm text-lumina-muted-foreground">No versions published yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-lumina-border">
            {published.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-lumina-foreground">v{doc.version}</span>
                  <StudentBadge variant={doc.is_current ? 'success' : 'info'}>
                    {doc.is_current ? 'Current' : 'Superseded'}
                  </StudentBadge>
                  <span className="text-xs text-lumina-muted-foreground">
                    Effective {doc.effective_date}
                    {doc.published_by ? ` · ${doc.published_by}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="text-xs font-medium text-lumina-primary hover:underline"
                    onClick={() => {
                      setPreviewDoc(doc);
                      setPreviewOpen(true);
                    }}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    className="text-xs font-medium text-lumina-muted-foreground hover:underline"
                    onClick={() => {
                      setContent(legacyToHtml(doc.content));
                      notify(`Loaded v${doc.version} into the editor. Publish to make it current.`);
                    }}
                  >
                    Load into editor
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </StudentCard>

      <Modal
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewDoc(null);
        }}
        title={previewDoc ? `${label} — v${previewDoc.version} (preview)` : `${label} — preview`}
        wide
      >
        <div className="max-h-[70vh] overflow-y-auto">
          <RichText content={previewDoc ? previewDoc.content : content} />
        </div>
      </Modal>
    </div>
  );
}

// ─── Structured company profile (Contact tab only) ──────────────────────────

const PROFILE_FIELDS: { key: keyof CompanyProfile; label: string; type?: string }[] = [
  { key: 'legal_name', label: 'Legal entity name' },
  { key: 'trading_name', label: 'Trading name' },
  { key: 'registered_office', label: 'Registered office' },
  { key: 'support_email', label: 'Support email', type: 'email' },
  { key: 'support_phone', label: 'Support phone' },
  { key: 'support_hours', label: 'Support hours' },
  { key: 'grievance_designation', label: 'Grievance officer title' },
  { key: 'grievance_email', label: 'Grievance officer email', type: 'email' },
  { key: 'refund_email', label: 'Refund email', type: 'email' },
  { key: 'grievance_ack_days', label: 'Acknowledgement target' },
  { key: 'grievance_resolve_days', label: 'Resolution target' },
];

const EMPTY_PROFILE: CompanyProfile = {
  legal_name: '',
  trading_name: '',
  registered_office: '',
  support_email: '',
  support_phone: '',
  support_hours: '',
  grievance_designation: '',
  grievance_email: '',
  refund_email: '',
  grievance_ack_days: '',
  grievance_resolve_days: '',
};

function CompanyProfileCard() {
  const { data, isLoading, error } = useCompanyProfileAdmin();
  const update = useUpdateCompanyProfile();
  const { notify } = useToast();
  const [form, setForm] = useState<CompanyProfile>(EMPTY_PROFILE);
  const seeded = useRef(false);

  useEffect(() => {
    if (seeded.current || !data?.profile) return;
    setForm({ ...EMPTY_PROFILE, ...data.profile });
    seeded.current = true;
  }, [data]);

  if (isLoading) return <StudentSkeleton className="h-40 w-full" />;
  if (error) return <StudentInlineError>Unable to load the company profile. Please retry.</StudentInlineError>;

  return (
    <StudentCard className="p-6">
      <div className="flex items-center gap-1">
        <StudentCardTitle className="text-base">Company profile</StudentCardTitle>
        <InfoButton entry={ADMIN_HELP['site.company-profile']} />
      </div>
      <p className="mt-1 text-sm text-lumina-muted-foreground">
        The structured contacts shown on /contact. Leave a field blank to fall back to the built-in default.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {PROFILE_FIELDS.map((f) => (
          <div key={String(f.key)}>
            <label className="mb-1 block text-xs font-medium text-lumina-muted-foreground">{f.label}</label>
            <TInput
              type={f.type ?? 'text'}
              value={form[f.key]}
              onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <div className="mt-4">
        <Btn
          disabled={update.isPending}
          onClick={() =>
            update.mutate(form, {
              onSuccess: () => notify('Company profile saved.'),
              onError: (e) => notify(e instanceof Error ? e.message : 'Could not save the profile.'),
            })
          }
        >
          {update.isPending ? 'Saving…' : 'Save company profile'}
        </Btn>
      </div>
    </StudentCard>
  );
}