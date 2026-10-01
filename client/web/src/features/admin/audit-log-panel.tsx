// audit-log-panel.tsx — Super-Admin audit console (client-web-architecture
// §6.1aj). One Lumina page: header + retention note, a compact filter bar, a
// clickable card feed and the shared detail dialog. Mirrors the incidents panel
// vocabulary (Card hover, StudentBadge, EmptyState, StudentSkeleton), minus the
// metrics machinery.
'use client';
import { useState } from 'react';
import { Card, EmptyState, InfoButton, TInput, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton, StudentBadgeVariant } from '@/components/ui/student-feedback';
import { ADMIN_HELP } from './help-content';
import { useAdminAuditLog, AuditFilter, AuditRow } from './hooks';
import { AuditDetailDialog } from './audit-detail-dialog';

function resultVariant(result: string): StudentBadgeVariant {
  return result === 'success' ? 'success' : 'danger';
}

const ROLES = ['', 'student', 'guide', 'college', 'admin', 'support'];
const RESULTS = ['', 'success', 'failure'];

export function AuditLogPanel() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [result, setResult] = useState('');
  const [selected, setSelected] = useState<AuditRow | null>(null);

  const filter: AuditFilter = { q, role, result, limit: 100 };
  const { data, isLoading } = useAdminAuditLog(filter);
  const rows = data?.audit_log ?? [];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1">
        <p className="text-sm font-bold">Audit Logs</p>
        <InfoButton entry={ADMIN_HELP['admin.auditlogs']} />
      </div>
      <p className="text-xs" style={{ color: 'var(--lumina-muted-foreground)' }}>
        7-day rolling window · cleared nightly at 00:00 IST
      </p>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Search</label>
            <TInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Action, resource or email…" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Role</label>
            <TSelect value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => <option key={r || 'all'} value={r}>{r || 'All roles'}</option>)}
            </TSelect>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Result</label>
            <TSelect value={result} onChange={(e) => setResult(e.target.value)}>
              {RESULTS.map((r) => <option key={r || 'all'} value={r}>{r || 'All results'}</option>)}
            </TSelect>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <StudentSkeleton key={i} className="h-16 w-full rounded-2xl" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No audit entries"
          description="Nothing matches the current filter, or the 7-day window has not recorded any privileged action yet."
          icon={<I.Lock size={28} />}
        />
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <button key={row.id} onClick={() => setSelected(row)} className="w-full text-left">
              <Card hover className="p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{row.action}</p>
                    <p className="truncate text-xs" style={{ color: 'var(--lumina-muted-foreground)' }}>
                      {row.user_email || '—'} · {row.resource}
                    </p>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--lumina-muted-foreground)' }}>
                      {row.created_at}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StudentBadge variant={resultVariant(row.result)}>{row.result}</StudentBadge>
                    {row.role && <StudentBadge variant="info">{row.role}</StudentBadge>}
                  </div>
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      {selected && <AuditDetailDialog row={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
