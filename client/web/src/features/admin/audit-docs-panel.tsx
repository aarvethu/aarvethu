// audit-docs-panel.tsx — Super-Admin "Audit Docs" console tab. Lists the four
// read-only requirements/impact audit documents (docs/audit/*.md) that were
// produced for the external-admission verification + student-benefits module,
// and opens each one. The documents are served as static Markdown mirrors
// under public/docs/audit/ so the console needs no API route; the repository
// copy in docs/audit/ stays the source of truth (README.md, docs/ index).
// Nothing here writes data — read-only documentation, not a console action.
'use client';
import { Card, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { ADMIN_HELP } from './help-content';
import { T, C } from '@/lib/tokens';

type AuditDoc = {
  file: string;
  title: string;
  purpose: string;
  covers: string[];
};

const AUDIT_DOCS: AuditDoc[] = [
  {
    file: 'AARVETHU_REQUIREMENTS_TO_CODEBASE_MAPPING.md',
    title: 'Requirements → codebase mapping',
    purpose:
      'Compares each external-admission / student-benefits requirement with the implementation that exists today and records a classification per requirement.',
    covers: ['Current baseline', 'Requirement classification', 'Missing sources'],
  },
  {
    file: 'AARVETHU_EXTERNAL_ADMISSION_IMPACT_ANALYSIS.md',
    title: 'External admission impact analysis',
    purpose:
      'Traces the intended workflow step by step, its transitions and failure states, the separation from normal admissions, and the impact on each layer.',
    covers: ['Workflow trace', 'Separation guards', 'Layer-by-layer impact'],
  },
  {
    file: 'AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md',
    title: 'Unresolved business decisions',
    purpose:
      'Separates confirmed requirements, existing implementation facts, engineering recommendations and the decisions that management must settle.',
    covers: ['Confirmed requirements', 'Engineering recommendations', 'Open decisions'],
  },
  {
    file: 'AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md',
    title: 'Implementation and test plan',
    purpose:
      'The planned work packages in dependency order, the acceptance tests, the regression-risk controls and the verification path.',
    covers: ['Work packages', 'Acceptance tests', 'Regression controls'],
  },
];

export function AuditDocsPanel() {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1">
        <p className="text-sm font-bold">Audit Docs</p>
        <InfoButton entry={ADMIN_HELP['admin.audit-docs']} />
      </div>
      <p className="text-xs" style={{ color: C.body }}>
        Read-only audit artefacts for the external-admission verification and
        student-benefits module. The repository copy in&nbsp;
        <code>docs/audit/</code> is the source of truth; each document opens as
        a static Markdown mirror.
      </p>

      <div className="grid gap-3 lg:grid-cols-2">
        {AUDIT_DOCS.map((doc) => (
          <Card key={doc.file} className="flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold" style={{ color: T.trust }}>
                  {doc.title}
                </p>
                <p className="truncate text-[11px]" style={{ color: C.faint }}>
                  docs/audit/{doc.file}
                </p>
              </div>
              <StudentBadge variant="info">Read-only</StudentBadge>
            </div>

            <p className="text-xs" style={{ color: C.body }}>
              {doc.purpose}
            </p>

            <div className="flex flex-wrap gap-1.5">
              {doc.covers.map((c) => (
                <StudentBadge key={c} variant="success">
                  {c}
                </StudentBadge>
              ))}
            </div>

            <a
              href={`/docs/audit/${doc.file}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
              style={{ borderColor: C.border, color: T.trust }}
            >
              <I.File size={13} />
              Open document
              <I.ExternalLink size={12} />
            </a>
          </Card>
        ))}
      </div>
    </div>
  );
}
