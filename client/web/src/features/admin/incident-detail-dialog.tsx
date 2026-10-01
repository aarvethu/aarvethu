// incident-detail-dialog.tsx — the blueprint's split view for one incident
// (client-web-architecture §6.1ag). Lumina: Modal (rounded-2xl), StudentBadge
// for severity/status, no new colours.
'use client';
import { useState } from 'react';
import { Btn, Modal } from '@/components/ui';
import { StudentBadge, studentStatusVariant, StudentBadgeVariant } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { useAdminIncident, useUpdateIncidentStatus } from './hooks';

function severityVariant(sev: string): StudentBadgeVariant {
  if (sev === 'critical' || sev === 'error') return 'danger';
  if (sev === 'warn') return 'warning';
  return 'info';
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className="text-xs font-medium" style={{ color: C.body }}>{label}</span>
      <span className="text-xs text-right break-all" style={{ color: T.ink }}>{children}</span>
    </div>
  );
}

export function IncidentDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, isLoading } = useAdminIncident(id);
  const update = useUpdateIncidentStatus();
  const [showStack, setShowStack] = useState(false);

  const copy = (value?: string) => {
    if (value && typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value);
    }
  };

  return (
    <Modal open onClose={onClose} title={data?.incident_code || 'Incident'} wide>
      {isLoading || !data ? (
        <p className="text-sm" style={{ color: C.faint }}>Loading…</p>
      ) : (
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <StudentBadge variant={severityVariant(data.severity)} appearance="solid">
              {data.severity.toUpperCase()}
            </StudentBadge>
            <StudentBadge variant={studentStatusVariant(data.status)}>{data.status}</StudentBadge>
            <StudentBadge variant="info">{data.source}</StudentBadge>
          </div>

          <div className="rounded-2xl p-3" style={{ background: C.bubble }}>
            <Row label="Incident code"><span className="font-mono font-semibold">{data.incident_code}</span></Row>
            <Row label="Occurrences">{data.occurrence_count}</Row>
            <Row label="First seen">{data.logged_at}</Row>
            <Row label="Last seen">{data.last_seen_at}</Row>
            <Row label="Correlation id">{data.correlation_id || '—'}</Row>
            <Row label="Service / env">{data.service} · {data.environment}{data.release ? ` · ${data.release}` : ''}</Row>
            <Row label="User">{data.user_id ? `${data.user_id} (${data.user_role || '—'})` : '—'}</Row>
            <Row label="College">{data.college_id || '—'}</Row>
          </div>

          <div className="rounded-2xl p-3" style={{ background: C.bubble }}>
            <p className="mb-1 text-xs font-bold" style={{ color: T.ink }}>Request</p>
            <Row label="HTTP">{data.http_method ? `${data.http_method} ${data.http_path}` : '—'}</Row>
            <Row label="Status / duration">
              {data.http_status ? `${data.http_status}` : '—'}{data.duration_ms ? ` · ${data.duration_ms} ms` : ''}
            </Row>
            {/* Full IP is stored for abuse triage; the console masks it by
                default (an audited reveal is a future increment). */}
            <Row label="Client IP">{data.client_ip_masked || '—'}</Row>
            <Row label="User agent">{data.user_agent || '—'}</Row>
          </div>

          {data.error_message && (
            <div>
              <p className="mb-1 text-xs font-bold" style={{ color: T.ink }}>Error message</p>
              <pre className="whitespace-pre-wrap break-all rounded-2xl bg-lumina-muted p-3 text-xs" style={{ color: T.ink }}>
                {data.error_message}
              </pre>
            </div>
          )}

          {data.stack_trace && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <p className="text-xs font-bold" style={{ color: T.ink }}>Stack trace</p>
                <button className="text-xs underline font-medium" style={{ color: T.trust }} onClick={() => setShowStack(!showStack)}>
                  {showStack ? 'Hide' : 'Show'}
                </button>
              </div>
              {showStack && (
                <div className="relative">
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-2xl bg-lumina-muted p-3 text-[11px]" style={{ color: T.ink }}>
                    {data.stack_trace}
                  </pre>
                  <button className="absolute right-2 top-2 text-[11px] underline" style={{ color: T.trust }} onClick={() => copy(data.stack_trace)}>
                    Copy
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: C.border }}>
            <Btn variant="outline" size="sm" onClick={() => copy(data.incident_code)}>Copy code</Btn>
            <Btn variant="outline" size="sm" onClick={() => copy(data.correlation_id)} disabled={!data.correlation_id}>Copy correlation</Btn>
            {data.status !== 'resolved' && (
              <Btn size="sm" tone="growth" onClick={() => update.mutate({ id: data.id, status: 'resolved' })} disabled={update.isPending}>
                Mark resolved
              </Btn>
            )}
            {data.status !== 'ignored' && (
              <Btn size="sm" variant="ghost" onClick={() => update.mutate({ id: data.id, status: 'ignored' })} disabled={update.isPending}>
                Ignore
              </Btn>
            )}
            {data.status !== 'unresolved' && (
              <Btn size="sm" variant="ghost" onClick={() => update.mutate({ id: data.id, status: 'unresolved' })} disabled={update.isPending}>
                Reopen
              </Btn>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
