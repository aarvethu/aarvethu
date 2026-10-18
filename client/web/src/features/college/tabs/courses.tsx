// features/college/tabs/courses.tsx — the college portal Courses editor tab.
//
// Since migration 086 a college does not design a course. This tab used to be
// seven free-text inputs (name, degree, department, duration, eligibility, exam,
// seats) plus tuition, and every one of those identity fields was a chance to
// invent a spelling the platform could not filter on — "btech" vs "B.Tech",
// "Computer Science" vs "CSE Dept" — which is what made the student search
// filters disagree with their own counts.
//
// It is now two selects (degree → branch) fed by the platform-owned taxonomy
// (hooks/use-course-definitions.ts), a read-only preview of the derived name, and
// the operational fields the college genuinely owns: sanctioned intake, tuition,
// eligibility, entrance exam. Those stay per-course because a college really can
// set them differently for the same programme.
import { useMemo, useState } from 'react';
import { Btn, Card, Field, TInput, TSelect } from '@/components/ui';
import { useCourseActions } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { T, C } from '@/lib/tokens';
import { fmtMoney } from '@/lib/admissions-constants';
import {
  branchesForDegree, courseDisplayName, degreesIn, useCourseDefinitions,
} from '@/hooks/use-course-definitions';
import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';

/** Operational fields only — identity is no longer editable text. */
interface OperationalForm {
  eligibility: string;
  exam: string;
  seatsTotal: string;
  tuition: string;
}

const emptyOperational = (): OperationalForm => ({
  eligibility: '', exam: '', seatsTotal: '', tuition: '',
});

/** levelLabels turns the stored level into a readable word for the row. */
function useLevelLabels() {
  const { data } = useCourseDefinitions();
  return (level: string) => data?.levels?.[level] ?? level.toUpperCase();
}

export function CoursesTab({ c, notify }: { c: CollegeDetail; notify: (m: string) => void }) {
  const actions = useCourseActions();
  const { data: taxonomy } = useCourseDefinitions();
  const levelLabel = useLevelLabels();
  const definitions = useMemo(() => taxonomy?.definitions ?? [], [taxonomy]);

  const degrees = useMemo(() => degreesIn(definitions), [definitions]);
  // The two selects of the add form. `branch` resets whenever `degree` changes,
  // because a branch is only meaningful under its own degree.
  const [newDegree, setNewDegree] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [newForm, setNewForm] = useState<OperationalForm>(emptyOperational());

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDegree, setEditDegree] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editForm, setEditForm] = useState<OperationalForm>(emptyOperational());

  // The definition the add form currently describes, for the derived-name
  // preview. Exactly one row can match (shortform is unique per degree).
  const selectedDefinition = useMemo(
    () => definitions.find((d) => d.active && d.degree === newDegree && d.branch === newBranch),
    [definitions, newDegree, newBranch],
  );
  const editBranches = useMemo(
    () => (editDegree ? branchesForDegree(definitions, editDegree) : []),
    [definitions, editDegree],
  );

  const addCourse = () => {
    if (!selectedDefinition) {
      notify('Pick a degree and a course.');
      return;
    }
    actions.add.mutate(
      {
        course_definition_id: selectedDefinition.id,
        eligibility: newForm.eligibility,
        exam: newForm.exam,
        seats_total: Number(newForm.seatsTotal) || 0,
        tuition: Number(newForm.tuition) || 0,
      },
      {
        onSuccess: () => {
          notify(`${courseDisplayName(selectedDefinition)} added.`);
          setNewDegree('');
          setNewBranch('');
          setNewForm(emptyOperational());
        },
        onError: (err) => notify(err instanceof Error ? err.message : 'Could not add the course.'),
      },
    );
  };

  const startEdit = (co: CourseDetail) => {
    setEditingId(co.id);
    setEditDegree(co.degree);
    setEditBranch(co.branch);
    setEditForm({
      eligibility: co.eligibility,
      exam: co.exam,
      seatsTotal: '',
      tuition: String(co.fees.tuition || ''),
    });
  };

  const saveEdit = (co: CourseDetail) => {
    // Only send course_definition_id when the college actually changed the
    // course — an empty value means "leave the identity alone", which is what an
    // operational-only edit (a fee change, a corrected eligibility line) needs.
    const definition = definitions.find(
      (d) => d.active && d.degree === editDegree && d.branch === editBranch,
    );
    const body: Record<string, unknown> = {
      eligibility: editForm.eligibility,
      exam: editForm.exam,
      tuition: Number(editForm.tuition) || 0,
    };
    if (definition && definition.id !== co.course_definition_id) {
      body.course_definition_id = definition.id;
    }
    actions.update.mutate({ id: co.id, data: body }, {
      onSuccess: () => { setEditingId(null); notify('Course updated.'); },
      onError: (err) => notify(err instanceof Error ? err.message : 'Could not update the course.'),
    });
  };

  const removeCourse = (co: CourseDetail) => {
    if (!window.confirm(`Delete "${co.name}"? If it has linked application records it will be archived (hidden from new applications) rather than deleted, to preserve those records.`)) return;
    actions.remove.mutate(co.id, { onSuccess: (res) => notify((res as { message?: string }).message || 'Course removed.') });
  };

  const restoreCourse = (co: CourseDetail) => {
    actions.restore.mutate(co.id, { onSuccess: () => notify('Course restored.') });
  };

  const OperationalFields = ({
    form, onChange, seatsLabel,
  }: {
    form: OperationalForm;
    onChange: (next: OperationalForm) => void;
    seatsLabel?: string;
  }) => (
    <div className="grid md:grid-cols-2 gap-3">
      {seatsLabel !== undefined && (
        <Field label={seatsLabel}>
          <TInput
            inputMode="numeric"
            value={form.seatsTotal}
            onChange={(e) => onChange({ ...form, seatsTotal: e.target.value.replace(/\D/g, '') })}
            placeholder="60"
          />
        </Field>
      )}
      <Field label="Tuition fee (₹/year)">
        <TInput
          inputMode="numeric"
          value={form.tuition}
          onChange={(e) => onChange({ ...form, tuition: e.target.value.replace(/\D/g, '') })}
          placeholder="120000"
        />
      </Field>
      <Field label="Eligibility">
        <TInput
          value={form.eligibility}
          onChange={(e) => onChange({ ...form, eligibility: e.target.value })}
          placeholder="10+2 PCM, min 60%"
        />
      </Field>
      <Field label="Entrance exam">
        <TInput
          value={form.exam}
          onChange={(e) => onChange({ ...form, exam: e.target.value })}
          placeholder="JEE Main"
        />
      </Field>
    </div>
  );

  return (
    <div className="space-y-3">
      <p className="text-sm" style={{ color: C.body }}>
        Courses come from the AARVETHU course catalogue. Pick the ones you offer, then
        add your intake, fees, eligibility and entrance exam.
      </p>

      {c.courses.map((co) => (
        <Card key={co.id} className="p-4" style={co.archived ? { opacity: 0.6 } : {}}>
          {editingId === co.id ? (
            <div className="space-y-3">
              <div className="grid md:grid-cols-2 gap-2">
                <TSelect
                  value={editDegree}
                  aria-label="Degree"
                  onChange={(e) => { setEditDegree(e.target.value); setEditBranch(''); }}
                >
                  <option value="">Select a degree</option>
                  {degrees.map((d) => <option key={d} value={d}>{d}</option>)}
                </TSelect>
                <TSelect
                  value={editBranch}
                  aria-label="Course"
                  disabled={!editDegree}
                  onChange={(e) => setEditBranch(e.target.value)}
                >
                  <option value="">{editDegree ? 'Select a course' : 'Pick a degree first'}</option>
                  {editBranches.map((b) => <option key={b} value={b}>{b}</option>)}
                </TSelect>
              </div>
              <OperationalFields form={editForm} onChange={setEditForm} />
              <div className="flex gap-2">
                <Btn className="!text-xs" disabled={actions.update.isPending} onClick={() => saveEdit(co)}>{actions.update.isPending ? 'Saving…' : 'Save'}</Btn>
                <Btn variant="ghost" className="!text-xs" onClick={() => setEditingId(null)}>Cancel</Btn>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="min-w-0">
                <p className="font-semibold text-sm">
                  {co.degree} {co.shortform}
                  {co.archived && <span style={{ color: C.faint }}> (archived)</span>}
                </p>
                <p className="text-xs mt-0.5" style={{ color: '#475569' }}>
                  {co.branch} · {co.duration} · {levelLabel(co.level)} · {fmtMoney(co.fees.tuition)}/yr
                  · Entrance: {co.exam || 'None'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Btn variant="ghost" className="!text-xs" onClick={() => startEdit(co)}>Edit</Btn>
                {co.archived ? (
                  <button disabled={actions.restore.isPending} onClick={() => restoreCourse(co)} className="text-xs underline font-medium disabled:opacity-50" style={{ color: T.growth }}>Restore</button>
                ) : (
                  <button disabled={actions.remove.isPending} onClick={() => removeCourse(co)} className="text-xs underline font-medium disabled:opacity-50" style={{ color: '#E11D48' }}>Delete</button>
                )}
              </div>
            </div>
          )}
        </Card>
      ))}
      {c.courses.length === 0 && (
        <p className="text-sm" style={{ color: '#94A3B8' }}>No courses added yet — add your first course below.</p>
      )}

      <Card className="p-4">
        <p className="text-sm font-bold mb-3">Add a course</p>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Degree" required>
            <TSelect
              value={newDegree}
              aria-label="Degree"
              onChange={(e) => { setNewDegree(e.target.value); setNewBranch(''); }}
            >
              <option value="">Select a degree</option>
              {degrees.map((d) => <option key={d} value={d}>{d}</option>)}
            </TSelect>
          </Field>
          <Field label="Course" required>
            <TSelect
              value={newBranch}
              aria-label="Course"
              disabled={!newDegree}
              onChange={(e) => setNewBranch(e.target.value)}
            >
              <option value="">{newDegree ? 'Select a course' : 'Pick a degree first'}</option>
              {branchesForDegree(definitions, newDegree).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </TSelect>
          </Field>
        </div>
        {selectedDefinition && (
          <p className="text-xs mt-2" style={{ color: C.body }}>
            Students will see <b style={{ color: T.ink }}>{courseDisplayName(selectedDefinition)}</b> ·{' '}
            {selectedDefinition.branch} · {selectedDefinition.duration} ·{' '}
            {levelLabel(selectedDefinition.level)}
          </p>
        )}
        <div className="mt-3">
          <OperationalFields form={newForm} onChange={setNewForm} seatsLabel="Sanctioned intake" />
        </div>
        <Btn className="mt-3 w-full sm:w-auto" onClick={addCourse} disabled={!selectedDefinition || actions.add.isPending}>
          {actions.add.isPending ? 'Adding…' : 'Add course'}
        </Btn>
      </Card>
    </div>
  );
}