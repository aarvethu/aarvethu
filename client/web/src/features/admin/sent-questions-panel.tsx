// features/admin/sent-questions-panel.tsx — GET /admin/questions, read-only.
'use client';
import { useAdminQuestions } from './hooks';
import { Card, EmptyState } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { C } from '@/lib/tokens';

export function SentQuestionsPanel() {
  const { data, isLoading, error } = useAdminQuestions();
  const rows = data?.questions ?? [];

  return (
    <Card className="mt-4 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-bold">Sent Questions</p>
        <span className="text-xs" style={{ color: C.faint }}>{rows.length}</span>
      </div>
      {isLoading ? (
        <StudentSkeleton className="h-16 w-full" />
      ) : error ? (
        <p className="text-sm text-red-600">Could not load questions.</p>
      ) : rows.length === 0 ? (
        <EmptyState title="No questions" description="Raised questions will appear here." />
      ) : (
        <div className="divide-y divide-lumina-border">
          {rows.map((q) => (
            <div key={q.id} className="py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{q.subject}</span>
                <span className="capitalize" style={{ color: C.faint }}>{q.status}</span>
              </div>
              <p className="mt-0.5" style={{ color: C.body }}>{q.message}</p>
              <p className="mt-0.5" style={{ color: C.faint }}>
                {q.from_email} → {q.to_user_email || q.to_college_id || '—'} · {q.created_at}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
