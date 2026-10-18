// features/college/tabs/reviews.tsx — the college portal Reviews tab (reply to
// student reviews).
'use client';
import { useState } from 'react';
import { Card, Btn, TInput } from '@/components/ui';
import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
import { useReviewReply } from '@/features/college/hooks';
import { T, C } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function ReviewsTab({ c, notify }: { c: CollegeDetail; notify: (m: string) => void }) {
  const reply = useReviewReply();
  const [texts, setTexts] = useState<Record<string, string>>({});
  if (c.reviews.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No reviews yet.</p>;
  return (
    <div className="space-y-3">
      {c.reviews.map((r) => (
        <Card key={r.id} className="p-4">
          <StudentBadge variant={studentStatusVariant(r.status)}>{r.status}</StudentBadge>
          <p className="text-sm mt-2">{r.text}</p>
          {r.college_response && (
            <p className="text-xs mt-2 pt-2 border-t" style={{ borderColor: C.border, color: '#475569' }}>
              <span className="font-semibold">College response: </span>{r.college_response}
            </p>
          )}
          {!r.college_response && (
            <div className="flex flex-col sm:flex-row gap-2 mt-2 items-stretch sm:items-center">
              <TInput value={texts[r.id] || ''} onChange={(e) => setTexts({ ...texts, [r.id]: e.target.value })} placeholder="Respond to this review…" className="!text-xs sm:flex-1" />
              <Btn className="w-full shrink-0 !text-xs sm:w-auto" disabled={reply.isPending} onClick={() => { const t = (texts[r.id] || '').trim(); if (t) reply.mutate({ id: r.id, response: t }, { onSuccess: () => { notify('Reply posted.'); setTexts({ ...texts, [r.id]: '' }); } }); }}>{reply.isPending ? 'Posting…' : 'Reply'}</Btn>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
