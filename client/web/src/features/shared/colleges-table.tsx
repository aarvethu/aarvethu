'use client';

// features/shared/colleges-table.tsx — shared Admin/Support college directory.
// CollegesDirectory owns server-side search/filter/pagination (GET /admin/colleges
// params q, listing_type, partner_status, limit, offset) and renders the shared
// CollegesTable rows; both consoles use this one component.

import { useEffect, useState } from 'react';
import type { AdminCollegesParams, CollegeRow } from '@/features/admin/hooks';
import { useAdminColleges } from '@/features/admin/hooks';
import { Btn, EmptyState, TInput, TSelect } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentBadge, StudentInlineError, StudentSkeleton, studentStatusVariant } from '@/components/ui/student-feedback';
import { I } from '@/components/ui/icons';
import { COLLEGE_STATUS_LABEL } from '@/lib/admissions-constants';

const PAGE_SIZE = 50;

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export function listingLabel(row: Pick<CollegeRow, 'listing_type'>): string {
  return row.listing_type === 'information_listing' ? 'Information Listing' : 'Verified Partner';
}

export function provenanceLabel(value?: string): string {
  if (!value) return 'Manual';
  const v = value.trim().toLowerCase();
  if (v === 'aishe' || v === 'aishe_curated') return 'AISHE';
  if (v === 'demo' || v === 'seed') return 'Demo';
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');
}

export function CollegesTable({ colleges, loading, publishAdminOnly, onEdit, onResetPassword, onDelete, onViewDetails, onVerify, onCorrect, onSuspend, onRestore, onPublish }: {
  colleges?: CollegeRow[];
  loading?: boolean;
  publishAdminOnly?: boolean;
  onEdit?: (college: CollegeRow) => void;
  onResetPassword?: (college: CollegeRow) => void;
  onDelete?: (college: CollegeRow) => void;
  onViewDetails?: (college: CollegeRow) => void;
  onVerify?: (college: CollegeRow) => void;
  onCorrect?: (college: CollegeRow) => void;
  onSuspend?: (college: CollegeRow) => void;
  onRestore?: (college: CollegeRow) => void;
  onPublish?: (college: CollegeRow, publish: boolean) => void;
}) {
  if (loading) return <div className="space-y-3">{[0, 1, 2].map((item) => <StudentSkeleton key={item} className="h-28 rounded-[32px]" />)}</div>;
  if (!colleges?.length) return <EmptyState title="No colleges match" description="Adjust the search or filters, or create a new college." icon={<I.Building size={26} />} />;
  return (
    <div className="space-y-3">
      {colleges.map((college) => (
        <StudentCard key={college.id} className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-lumina-foreground">{college.name}</p>
                <StudentBadge variant="info">{listingLabel(college)}</StudentBadge>
                <StudentBadge variant="purple">{provenanceLabel(college.source_provenance)}</StudentBadge>
                {college.is_published ? <StudentBadge variant="success">Published</StudentBadge> : <StudentBadge variant="warning">Unpublished</StudentBadge>}
              </div>
              <p className="mt-1 text-xs text-lumina-muted-foreground">{college.city}, {college.state} · {college.completion_percent ?? college.completion ?? 0}% complete</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StudentBadge variant={studentStatusVariant(college.partner_status)}>{COLLEGE_STATUS_LABEL[college.partner_status] || college.partner_status}</StudentBadge>
              {onViewDetails ? <Btn variant="outline" tone="trust" size="sm" onClick={() => onViewDetails(college)}>View details</Btn> : null}
              {onEdit ? <Btn variant="outline" tone="trust" size="sm" onClick={() => onEdit(college)}>Edit profile</Btn> : null}
              {onResetPassword ? <Btn variant="outline" className="!text-xs !py-1.5" onClick={() => onResetPassword(college)}>Reset password</Btn> : null}
              {(college.partner_status === 'submitted' || college.partner_status === 'under_verification') && onVerify ? <Btn className="!text-xs !py-1.5" onClick={() => onVerify(college)}>Approve</Btn> : null}
              {(college.partner_status === 'submitted' || college.partner_status === 'under_verification') && onCorrect ? <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => onCorrect(college)}>Request correction</Btn> : null}
              {college.partner_status === 'verified' && onPublish && !publishAdminOnly ? (
                <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => onPublish(college, !college.is_published)}>
                  {college.is_published ? 'Unpublish' : 'Publish'}
                </Btn>
              ) : null}
              {publishAdminOnly && college.partner_status === 'verified' ? <span className="text-[11px] text-lumina-muted-foreground" title="Only a Super Admin can publish or unpublish">Publish: Admin only</span> : null}
              {college.partner_status === 'verified' && onSuspend ? <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => onSuspend(college)}>Suspend</Btn> : null}
              {college.partner_status === 'suspended' && onRestore ? <Btn className="!text-xs !py-1.5" onClick={() => onRestore(college)}>Restore</Btn> : null}
              {onDelete ? <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => onDelete(college)}>Delete</Btn> : null}
            </div>
          </div>
        </StudentCard>
      ))}
    </div>
  );
}

export function CollegesDirectory({
  enabled = true,
  publishAdminOnly,
  onEdit,
  onResetPassword,
  onDelete,
  onViewDetails,
  onVerify,
  onCorrect,
  onSuspend,
  onRestore,
  onPublish,
}: {
  enabled?: boolean;
  publishAdminOnly?: boolean;
  onEdit?: (college: CollegeRow) => void;
  onResetPassword?: (college: CollegeRow) => void;
  onDelete?: (college: CollegeRow) => void;
  onViewDetails?: (college: CollegeRow) => void;
  onVerify?: (college: CollegeRow) => void;
  onCorrect?: (college: CollegeRow) => void;
  onSuspend?: (college: CollegeRow) => void;
  onRestore?: (college: CollegeRow) => void;
  onPublish?: (college: CollegeRow, publish: boolean) => void;
}) {
  const [q, setQ] = useState('');
  const debouncedQ = useDebounced(q, 300);
  const [listingType, setListingType] = useState<'' | 'verified_partner' | 'information_listing'>('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);

  useEffect(() => { setOffset(0); }, [debouncedQ, listingType, status]);

  const params: AdminCollegesParams = {
    q: debouncedQ.trim() || undefined,
    listing_type: listingType || undefined,
    partner_status: status || undefined,
    limit: PAGE_SIZE,
    offset,
  };
  const colleges = useAdminColleges(params, enabled);
  const total = colleges.data?.total ?? 0;
  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[220px] flex-1">
          <TInput
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search name, short name, city or email"
            aria-label="Search colleges"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Listing type">
          {([['', 'All'], ['verified_partner', 'Verified Partners'], ['information_listing', 'Information Listings']] as const).map(([value, label]) => (
            <Btn
              key={value || 'all'}
              size="sm"
              variant={listingType === value ? 'solid' : 'outline'}
              onClick={() => setListingType(value)}
            >
              {label}
            </Btn>
          ))}
        </div>
        <div className="w-[180px]">
          <TSelect value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status filter">
            <option value="">All statuses</option>
            {Object.entries(COLLEGE_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </TSelect>
        </div>
      </div>

      {colleges.error ? <StudentCard className="p-5"><StudentInlineError>{colleges.error instanceof Error ? colleges.error.message : 'Unable to load colleges.'}</StudentInlineError></StudentCard> : null}

      <CollegesTable
        colleges={colleges.data?.colleges}
        loading={colleges.isLoading}
        publishAdminOnly={publishAdminOnly}
        onViewDetails={onViewDetails}
        onEdit={onEdit}
        onResetPassword={onResetPassword}
        onDelete={onDelete}
        onVerify={onVerify}
        onPublish={onPublish}
        onCorrect={onCorrect}
        onSuspend={onSuspend}
        onRestore={onRestore}
      />

      {total > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-lumina-muted-foreground">
          <span>Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}</span>
          <div className="flex items-center gap-2">
            <Btn size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Previous</Btn>
            <span>Page {page} of {pages}</span>
            <Btn size="sm" variant="outline" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</Btn>
          </div>
        </div>
      ) : null}
    </div>
  );
}
