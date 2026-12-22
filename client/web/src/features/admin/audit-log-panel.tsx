// features/admin/audit-log-panel.tsx — GET /admin/audit-log, read-only.
// Filters resolve server-side (q/role/result) so pagination stays accurate.
'use client';
import { useState } from 'react';
import { useAdminAuditLog } from './hooks';
import { Card, EmptyState, TInput, TSelect } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { C } from '@/lib/tokens';

const ROLES = ['', 'admin', 'support', 'guide', 'college', 'student'];
const RESULTS = ['', 'success', 'failure', 'allowed', 'denied'];

export function AuditLogPanel() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [result, setResult] = useState('');
  const { data, isLoading, error } = useAdminAuditLog({ q: q.trim() || undefined, role: role || undefined, result: result || undefined });

  const rows = data?.audit_log ?? [];

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">Audit Log</p>
        <span className="text-xs" style={{ color: C.faint }}>{data?.total ?? 0} rows</span>
      </div>
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <TInput size="sm" type="search" placeholder="Search action, resource, email" value={q} onChange={(e) => setQ(e.target.value)} />
        <TSelect size="sm" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
          {ROLES.map((r) => <option key={r} value={r}>{r || 'All roles'}</option>)}
        </TSelect>
        <TSelect size="sm" value={result} onChange={(e) => setResult(e.target.value)} aria-label="Filter by result">
          {RESULTS.map((r) => <option key={r} value={r}>{r || 'All results'}</option>)}
        </TSelect>
      </div>
      {isLoading ? (
        <StudentSkeleton className="h-24 w-full" />
      ) : error ? (
        <p className="text-sm text-red-600">Could not load the audit log.</p>
      ) : rows.length === 0 ? (
        <EmptyState title="No audit entries" description="Nothing matches these filters." />
      ) : (
        <div className="aur-scroll-x aur-scroll-fade overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="uppercase tracking-wide" style={{ color: C.faint }}>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Resource</th>
                <th className="py-2">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lumina-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 whitespace-nowrap" style={{ color: C.faint }}>{r.created_at}</td>
                  <td className="py-2 pr-3">{r.user_email || '—'}</td>
                  <td className="py-2 pr-3 capitalize">{r.role || '—'}</td>
                  <td className="py-2 pr-3 font-medium">{r.action}</td>
                  <td className="py-2 pr-3">{r.resource}</td>
                  <td className="py-2 capitalize">{r.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
