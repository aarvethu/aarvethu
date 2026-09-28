// features/college/tabs/courses.tsx — the college portal Courses editor tab.
'use client';
import { useState } from 'react';
import { Btn, Card, TInput } from '@/components/ui';
import { useCourseActions } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { T, C } from '@/lib/tokens';
import { fmtMoney } from '@/lib/admissions-constants';
import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';

export function CoursesTab({ c, notify }: { c: CollegeDetail; notify: (m: string) => void }) {
  const actions = useCourseActions();
  const [form, setForm] = useState({ name: '', degree: '', department: '', duration: '', eligibility: '', exam: '', seatsTotal: '', tuition: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});

  function addCourse() {
    if (!form.name) { notify('Course name is required.'); return; }
    actions.add.mutate({
      name: form.name, degree: form.degree, department: form.department, duration: form.duration,
      eligibility: form.eligibility, exam: form.exam, seats_total: +form.seatsTotal || 0, tuition: +form.tuition || 0,
    } as Record<string, unknown>, {
      onSuccess: () => {
        notify('Course added.');
        setForm({ name: '', degree: '', department: '', duration: '', eligibility: '', exam: '', seatsTotal: '', tuition: '' });
      },
      onError: (err) => notify(err instanceof Error ? err.message : 'Could not add the course.'),
    });
  }

  function startEdit(co: CourseDetail) {
    setEditingId(co.id);
    setEditForm({ name: co.name, degree: co.degree, department: co.department, duration: co.duration, eligibility: co.eligibility, exam: co.exam, tuition: String(co.fees.tuition || '') });
  }
  function saveEdit(id: string) {
    actions.update.mutate(
      { id, data: { ...editForm, tuition: Number(editForm.tuition) || 0 } },
      {
        onSuccess: () => { setEditingId(null); notify('Course updated.'); },
        onError: (err) => notify(err instanceof Error ? err.message : 'Could not update the course.'),
      },
    );
  }
  function removeCourse(co: CourseDetail) {
    if (!window.confirm(`Delete "${co.name}"? If it has linked application records it will be archived (hidden from new applications) rather than deleted, to preserve those records.`)) return;
    actions.remove.mutate(co.id, { onSuccess: (res) => notify((res as { message?: string }).message || 'Course removed.') });
  }
  function restoreCourse(co: CourseDetail) {
    actions.restore.mutate(co.id, { onSuccess: () => notify('Course restored.') });
  }

  return (
    <div className="space-y-3">
      {c.courses.map((co) => (
        <Card key={co.id} className="p-4" style={co.archived ? { opacity: 0.6 } : {}}>
          {editingId === co.id ? (
            <div className="space-y-2">
              <div className="grid md:grid-cols-2 gap-2">
                <TInput value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="Course name" />
                <TInput value={editForm.degree} onChange={(e) => setEditForm({ ...editForm, degree: e.target.value })} placeholder="Degree" />
                <TInput value={editForm.department} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })} placeholder="Department" />
                <TInput value={editForm.duration} onChange={(e) => setEditForm({ ...editForm, duration: e.target.value })} placeholder="Duration" />
                <TInput value={editForm.eligibility} onChange={(e) => setEditForm({ ...editForm, eligibility: e.target.value })} placeholder="Eligibility" />
                <TInput value={editForm.exam} onChange={(e) => setEditForm({ ...editForm, exam: e.target.value })} placeholder="Entrance exam" />
                <TInput inputMode="numeric" value={editForm.tuition} onChange={(e) => setEditForm({ ...editForm, tuition: e.target.value.replace(/\D/g, '') })} placeholder="Tuition fee (₹/yr)" />
              </div>
              <div className="flex gap-2">
                <Btn className="!text-xs" onClick={() => saveEdit(co.id)}>Save</Btn>
                <Btn variant="ghost" className="!text-xs" onClick={() => setEditingId(null)}>Cancel</Btn>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <p className="font-semibold text-sm">{co.name} · {co.degree}{co.archived && <span style={{ color: C.faint }}> (archived)</span>}</p>
                  <p className="text-xs mt-0.5" style={{ color: '#475569' }}>
                    {co.department} · {co.duration} · {fmtMoney(co.fees.tuition)}/yr · Entrance: {co.exam || 'None'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Btn variant="ghost" className="!text-xs" onClick={() => startEdit(co)}>Edit</Btn>
                  {co.archived ? (
                    <button onClick={() => restoreCourse(co)} className="text-xs underline font-medium" style={{ color: T.growth }}>Restore</button>
                  ) : (
                    <button onClick={() => removeCourse(co)} className="text-xs underline font-medium" style={{ color: '#E11D48' }}>Delete</button>
                  )}
                </div>
              </div>
            </>
          )}
        </Card>
      ))}
      {c.courses.length === 0 && <p className="text-sm" style={{ color: '#94A3B8' }}>No courses added yet — add your first course below.</p>}

      <Card className="p-4">
        <p className="text-sm font-bold mb-3">Add a course</p>
        <div className="grid md:grid-cols-2 gap-3">
          <TInput placeholder="Course name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TInput placeholder="Degree (e.g. B.Tech)" value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} />
          <TInput placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          <TInput placeholder="Duration (e.g. 4 years)" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
          <TInput placeholder="Eligibility" value={form.eligibility} onChange={(e) => setForm({ ...form, eligibility: e.target.value })} />
          <TInput placeholder="Entrance exam" value={form.exam} onChange={(e) => setForm({ ...form, exam: e.target.value })} />
          <TInput inputMode="numeric" placeholder="Sanctioned intake" value={form.seatsTotal} onChange={(e) => setForm({ ...form, seatsTotal: e.target.value.replace(/\D/g, '') })} />
          <TInput inputMode="numeric" placeholder="Tuition fee (₹/yr)" value={form.tuition} onChange={(e) => setForm({ ...form, tuition: e.target.value.replace(/\D/g, '') })} />
        </div>
        <Btn className="mt-3 w-full sm:w-auto" onClick={addCourse}>Add course</Btn>
      </Card>
    </div>
  );
}
