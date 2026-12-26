// incidents-panel.tsx — Super-Admin / Support incident console
// (client-web-architecture §6.1ag, server-architecture §5.18). One Lumina page:
// KPI tiles, an inline-SVG trend, a filter bar and a feed that opens the shared
// detail dialog. No chart dependency, no bespoke colours.
'use client';
import { useState } from 'react';
import { Card, EmptyState, InfoButton, TInput, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { StatusBadge } from '@/components/ui/status-badge';
import { PastelStatTile } from '@/components/ui/student-stats';
import { ADMIN_HELP } from './help-content';
import { useAdminIncidentMetrics, useAdminIncidents, IncidentFilter } from './hooks';
import { IncidentTrendChart } from './incident-trend-chart';
import { IncidentDetailDialog } from './incident-detail-dialog';

const QA_NOISE = /qa|test|mock|playwright|e2e|localhost/i;

function severityStatus(sev: string): string {
  if (sev === 'critical' || sev === 'error') return 'failed';
  if (sev === 'warn') return 'pending';
  return 'open';
}

const SEVERITIES = ['', 'critical', 'error', 'warn', 'info', 'debug'];
const SOURCES = ['', 'server', 'client'];
const STATUSES = ['', 'unresolved', 'resolved', 'ignored'];

export function IncidentsPanel() {
  const [severity, setSeverity] = useState('');
  const [source, setSource] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [hideQa, setHideQa] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const filter: IncidentFilter = { severity, source, status, q, limit: 100 };
  const { data, isLoading } = useAdminIncidents(filter);
  const { data: metricsData } = useAdminIncidentMetrics(24);
  const metrics = metricsData?.metrics;
  const allRows = data?.incidents ?? [];
  const rows = hideQa
    ? allRows.filter((inc) => !QA_NOISE.test(`${inc.error_message ?? ''} ${inc.http_path ?? ''} ${inc.service ?? ''} ${inc.error_type ?? ''}`))
    : allRows;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-1">
          <p className="text-sm font-bold">Incidents</p>
          <InfoButton entry={ADMIN_HELP['admin.incidents']} />
        </div>
        <button
          type="button"
          onClick={() => setHideQa((v) => !v)}
          aria-pressed={hideQa}
          className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 sm:min-h-[32px]"
        >
          {hideQa ? 'Showing non-QA only' : 'Hide QA noise'}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PastelStatTile tone="violet" label="Total incidents" value={metrics?.total ?? 0} icon={<I.Alert size={18} />} info={<InfoButton entry={ADMIN_HELP['incidents.total']} />} />
        <PastelStatTile tone="orange" label="Unresolved" value={metrics?.unresolved ?? 0} icon={<I.Alert size={18} />} info={<InfoButton entry={ADMIN_HELP['incidents.unresolved']} />} />
        <PastelStatTile tone="sky" label="Last 24h" value={metrics?.last_24h ?? 0} icon={<I.TrendingUp size={18} />} info={<InfoButton entry={ADMIN_HELP['incidents.last24']} />} />
        <PastelStatTile tone="indigo" label="Critical 24h" value={metrics?.critical_last_24h ?? 0} icon={<I.Shield size={18} />} info={<InfoButton entry={ADMIN_HELP['incidents.critical']} />} />
      </div>

      <Card className="p-4">
        <p className="mb-2 text-sm font-bold">24-hour trend</p>
        <IncidentTrendChart buckets={metricsData?.timeseries ?? []} />
      </Card>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Severity</label>
            <TSelect value={severity} onChange={(e) => setSeverity(e.target.value)}>
              {SEVERITIES.map((s) => <option key={s || 'all'} value={s}>{s || 'All severities'}</option>)}
            </TSelect>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Source</label>
            <TSelect value={source} onChange={(e) => setSource(e.target.value)}>
              {SOURCES.map((s) => <option key={s || 'all'} value={s}>{s || 'All sources'}</option>)}
            </TSelect>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Status</label>
            <TSelect value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s || 'all'} value={s}>{s || 'All statuses'}</option>)}
            </TSelect>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Search</label>
            <TInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code, correlation or message…" />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <StudentSkeleton key={i} className="h-16 w-full rounded-2xl" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No incidents"
          description="Nothing matches the current filter. A calm incident log is a healthy one."
          icon={<I.ShieldCheck size={28} />}
        />
      ) : (
        <div className="space-y-2">
          {rows.map((inc) => (
            <button key={inc.id} onClick={() => setSelected(inc.id)} className="w-full text-left">
              <Card hover className="p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      <span className="font-mono">{inc.incident_code}</span>
                      {inc.error_type ? ` · ${inc.error_type}` : ''}
                    </p>
                    <p className="truncate text-xs" style={{ color: 'var(--lumina-muted-foreground)' }}>
                      {inc.error_message || '(no message)'}
                    </p>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--lumina-muted-foreground)' }}>
                      {inc.http_method ? `${inc.http_method} ${inc.http_path}` : inc.service} · {inc.logged_at}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={severityStatus(inc.severity)} label={inc.severity} />
                    <StatusBadge status="info" label={inc.source} />
                    <StatusBadge status={inc.status} />
                  </div>
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      {selected && <IncidentDetailDialog id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
