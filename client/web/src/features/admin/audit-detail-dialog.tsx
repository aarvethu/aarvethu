// audit-detail-dialog.tsx — the full stored audit record for one row
// (client-web-architecture §6.1aj). The list row is the entire stored record, so
// there is no second fetch: the dialog receives the selected row as a prop. No
// action buttons — the record is immutable by design. Lumina: Modal (rounded-2xl),
// StudentBadge, no new colours.
'use client';
import { Btn, Modal } from '@/components/ui';
import { StudentBadge, StudentBadgeVariant } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { AuditRow } from './hooks';
import { Row } from './incident-detail-dialog';

function resultVariant(result: string): StudentBadgeVariant {
  return result === 'success' ? 'success' : 'danger';
}

export function AuditDetailDialog({ row, onClose }: { row: AuditRow; onClose: () => void }) {
  const copy = (value?: string | null) => {
    if (value && typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value);
    }
  };

  const metadata =
    row.metadata === null || row.metadata === undefined
      ? '—'
      : JSON.stringify(row.metadata, null, 2);

  return (
    <Modal open onClose={onClose} title={row.action} wide>
      <div className="space-y-4 text-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <StudentBadge variant={resultVariant(row.result)} appearance="solid">
            {row.result}
          </StudentBadge>
          {row.role && <StudentBadge variant="info">{row.role}</StudentBadge>}
        </div>

        <div className="rounded-2xl p-3" style={{ background: C.bubble }}>
          <Row label="Record id">
            <span className="font-mono">{row.id}</span>
          </Row>
          <Row label="Action">
            <span className="font-semibold">{row.action}</span>
          </Row>
          <Row label="Resource">{row.resource}</Row>
          <Row label="Actor">{row.user_email || '—'}</Row>
          <Row label="Role">{row.role || '—'}</Row>
          <Row label="Result">{row.result}</Row>
          <Row label="Occurred">{row.created_at}</Row>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold" style={{ color: T.ink }}>Metadata</p>
          <pre className="whitespace-pre-wrap break-all rounded-2xl bg-lumina-muted p-3 text-xs" style={{ color: T.ink }}>
            {metadata}
          </pre>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: C.border }}>
          <Btn variant="outline" size="sm" onClick={() => copy(row.id)}>Copy id</Btn>
          <span className="text-xs" style={{ color: C.faint }}>
            Append-only record · cannot be edited
          </span>
        </div>
      </div>
    </Modal>
  );
}
