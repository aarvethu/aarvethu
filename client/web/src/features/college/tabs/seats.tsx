// features/college/tabs/seats.tsx — the college portal Seats editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TInput, TSelect } from '@/components/ui';
import { useCourseActions } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';

export function SeatsTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const actions = useCourseActions();
  if (c.courses.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No courses added yet — add courses first.</p>;
  return (
    <div className="space-y-3">
      {c.courses.map((co) => (
        <SeatsRow key={co.id} co={co} onSave={(data) => actions.seats.mutate({ id: co.id, data }, { onSuccess: () => notify(`Seats for ${co.name} updated.`) })} />
      ))}
    </div>
  );
}

function SeatsRow({ co, onSave }: { co: CourseDetail; onSave: (data: Record<string, unknown>) => void }) {
  const [total, setTotal] = useState(String(co.seats_total));
  const [remaining, setRemaining] = useState(String(co.seats_remaining));
  const [status, setStatus] = useState(co.seat_status);
  return (
    <Card className="p-4">
      <p className="font-semibold text-sm mb-3">{co.name}</p>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 md:grid-cols-4">
        <Field label="Total seats"><TInput type="number" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} /></Field>
        <Field label="Remaining"><TInput type="number" inputMode="numeric" value={remaining} onChange={(e) => setRemaining(e.target.value)} /></Field>
        <Field label="Status">
          <TSelect value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="live_verified">Live verified</option>
            <option value="recently_verified">Recently verified</option>
            <option value="information_only">Information only</option>
          </TSelect>
        </Field>
        <Btn className="w-full !text-xs" onClick={() => onSave({ seats_total: +total || 0, seats_remaining: +remaining || 0, seat_status: status })}>
          Save
        </Btn>
      </div>
    </Card>
  );
}
