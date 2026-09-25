// features/college/tabs/hostel.tsx — the college portal Hostel editor tab.
'use client';
import { useState } from 'react';
import { Card, Btn, Field, TInput, TSelect } from '@/components/ui';
import { useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { T } from '@/lib/tokens';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const HOSTEL_AMENITIES = ['Wi-Fi', 'Study room', 'Common room', 'CCTV', '24x7 Security', 'Resident warden', 'Medical support on-call', 'Laundry'];
const ROOM_TYPES = ['1-seater', '2-seater', '3-seater', '4-seater'];

export function HostelTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const h = c.hostel || ({} as NonNullable<CollegeDetail['hostel']>);
  const [form, setForm] = useState<Record<string, unknown>>({
    boys_available: !!h.boys_available,
    boys_capacity: h.boys_capacity ?? '',
    boys_room_types: h.boys_room_types || [],
    girls_available: !!h.girls_available,
    girls_capacity: h.girls_capacity ?? '',
    girls_room_types: h.girls_room_types || [],
    fee: h.fee ?? '',
    deposit: h.deposit ?? '',
    mess_fee: h.mess_fee ?? '',
    curfew: h.curfew || '',
    visitor_rules: h.visitor_rules || '',
    distance_from_academic: h.distance_from_academic || '',
    amenities: h.amenities || [],
  });

  function toggleAmenity(a: string) {
    const list = (form.amenities as string[]) || [];
    setForm({ ...form, amenities: list.includes(a) ? list.filter((x) => x !== a) : [...list, a] });
  }
  function toggleRoom(gender: 'boys_room_types' | 'girls_room_types', t: string) {
    const list = (form[gender] as string[]) || [];
    setForm({ ...form, [gender]: list.includes(t) ? list.filter((x) => x !== t) : [...list, t] });
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Boys hostel available">
          <TSelect value={form.boys_available ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, boys_available: e.target.value === 'yes' })}>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </TSelect>
        </Field>
        <Field label="Girls hostel available">
          <TSelect value={form.girls_available ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, girls_available: e.target.value === 'yes' })}>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </TSelect>
        </Field>
        <Field label="Boys capacity"><TInput inputMode="numeric" value={String(form.boys_capacity ?? '')} onChange={(e) => setForm({ ...form, boys_capacity: e.target.value })} /></Field>
        <Field label="Girls capacity"><TInput inputMode="numeric" value={String(form.girls_capacity ?? '')} onChange={(e) => setForm({ ...form, girls_capacity: e.target.value })} /></Field>
        <Field label="Hostel fee (₹/yr)"><TInput inputMode="decimal" value={String(form.fee ?? '')} onChange={(e) => setForm({ ...form, fee: e.target.value })} /></Field>
        <Field label="Security deposit"><TInput inputMode="decimal" value={String(form.deposit ?? '')} onChange={(e) => setForm({ ...form, deposit: e.target.value })} /></Field>
        <Field label="Mess fee"><TInput inputMode="decimal" value={String(form.mess_fee ?? '')} onChange={(e) => setForm({ ...form, mess_fee: e.target.value })} /></Field>
        <Field label="Curfew"><TInput value={String(form.curfew ?? '')} onChange={(e) => setForm({ ...form, curfew: e.target.value })} /></Field>
        <Field label="Visitor rules"><TInput value={String(form.visitor_rules ?? '')} onChange={(e) => setForm({ ...form, visitor_rules: e.target.value })} /></Field>
        <Field label="Distance from academic block"><TInput value={String(form.distance_from_academic ?? '')} onChange={(e) => setForm({ ...form, distance_from_academic: e.target.value })} /></Field>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div>
          <p className="text-xs font-semibold mb-2" style={{ color: T.trust }}>Boys room types</p>
          <div className="flex flex-wrap gap-3">
            {ROOM_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={((form.boys_room_types as string[]) || []).includes(t)} onChange={() => toggleRoom('boys_room_types', t)} /> {t}
              </label>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold mb-2" style={{ color: T.trust }}>Girls room types</p>
          <div className="flex flex-wrap gap-3">
            {ROOM_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={((form.girls_room_types as string[]) || []).includes(t)} onChange={() => toggleRoom('girls_room_types', t)} /> {t}
              </label>
            ))}
          </div>
        </div>
      </div>

      <p className="text-xs font-semibold" style={{ color: T.trust }}>Amenities<span aria-hidden className="text-red-500"> *</span><span className="sr-only"> (required)</span></p>
      <div className="flex flex-wrap gap-3">
        {HOSTEL_AMENITIES.map((a) => (
          <label key={a} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={((form.amenities as string[]) || []).includes(a)} onChange={() => toggleAmenity(a)} /> {a}
          </label>
        ))}
      </div>

      <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'hostel', data: form }, { onSuccess: () => notify('Saved.') })}>
        Save hostel
      </Btn>
    </Card>
  );
}
