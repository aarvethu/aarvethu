// features/college/tabs/seats.tsx — the college portal Seats editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TInput, TSelect } from '@/components/ui';
import { useCourseActions } from '@/features/college/hooks';
import type { SeatUpdateHealth } from '@/features/college/hooks';
import { I } from '@/components/ui/icons';
import { useToast } from '@/lib/toast-context';
import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';

export function SeatsTab({ c, health, readOnly = false }: { c: CollegeDetail; health?: SeatUpdateHealth; readOnly?: boolean }) {
  const { notify } = useToast();
  const actions = useCourseActions();
  if (c.courses.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No courses added yet — add courses first.</p>;
  const days = health ? Math.floor(health.hours_overdue / 24) : 0;
  return (
    <div className="space-y-3">
      {readOnly && (
        <Card className="border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          Editing is disabled while your account is suspended. Restore your listing to update seats again.
        </Card>
      )}
      {health?.due && (
        <Card className={`border p-4 ${health.deducted ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <I.Alert size={16} />
            {health.deducted
              ? 'Seat data is overdue — your score is being reduced'
              : 'Seat data update due within 24 hours'}
          </p>
          <p className="mt-1 text-xs">
            Last refreshed {days > 0 ? `${days} day${days === 1 ? '' : 's'}` : `${health.hours_overdue} hours`} ago across {health.courses} course
            {health.courses === 1 ? '' : 's'}. Update your seat counts to protect your AARVETHU Score.
          </p>
        </Card>
      )}
      {c.courses.map((co) => (
        <SeatsRow key={co.id} co={co} readOnly={readOnly} pending={actions.seats.isPending} onSave={(data) => actions.seats.mutate({ id: co.id, data }, { onSuccess: () => notify(`Seats for ${co.name} updated.`) })} />
      ))}
    </div>
  );
}

function SeatsRow({ co, onSave, readOnly = false, pending = false }: { co: CourseDetail; onSave: (data: Record<string, unknown>) => void; readOnly?: boolean; pending?: boolean }) {
  const [total, setTotal] = useState(String(co.seats_total));
  const [remaining, setRemaining] = useState(String(co.seats_remaining));
  const [status, setStatus] = useState(co.seat_status);
  return (
    <Card className="p-4">
      <p className="font-semibold text-sm mb-3">{co.name}</p>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 md:grid-cols-4">
        <Field label="Total seats"><TInput size="sm" type="number" inputMode="numeric" disabled={readOnly} value={total} onChange={(e) => setTotal(e.target.value)} /></Field>
        <Field label="Remaining"><TInput size="sm" type="number" inputMode="numeric" disabled={readOnly} value={remaining} onChange={(e) => setRemaining(e.target.value)} /></Field>
        <Field label="Status">
          <TSelect size="sm" value={status} disabled={readOnly} onChange={(e) => setStatus(e.target.value)}>
            <option value="live_verified">Live verified</option>
            <option value="recently_verified">Recently verified</option>
            <option value="information_only">Information only</option>
          </TSelect>
        </Field>
        <Btn className="w-full !text-xs" disabled={readOnly || pending} onClick={() => onSave({ seats_total: +total || 0, seats_remaining: +remaining || 0, seat_status: status })}>
          {pending ? 'Saving…' : 'Save'}
        </Btn>
      </div>
    </Card>
  );
}
