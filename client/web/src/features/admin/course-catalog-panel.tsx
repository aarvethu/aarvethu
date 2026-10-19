// features/admin/course-catalog-panel.tsx — Super-Admin Course Catalog console
// (catalog.course_definitions, migration 086).
//
// This is the only place on the platform where the course vocabulary can change.
// A college's add-course form is two selects fed from here, so "can a college
// offer this?" is exactly the question this screen answers. It is therefore the
// screen to keep current as programmes change — no migration, no client release.
//
// The shape mirrors CategoriesPanel: a table of the taxonomy on the right, an
// add/edit modal, and a delete that refuses to orphan a college.
//
// Two rules the UI enforces so the console cannot become the source of the
// filter conflicts this migration removed:
//   • shortform is uppercased as you type (it is displayed inline, "B.Tech CSE"),
//   • level is a closed four-value select, never free text.
import { useMemo, useState } from 'react';
import { Btn, Card, EmptyState, Field, TInput, Modal, SelectMenu } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { ApiError, apiErrorMessage } from '@/lib/api-client';
import { useToast } from '@/lib/toast-context';
import {
  AdminCourseDefinition, CourseDefinitionInput,
  useAdminCourseDefinitions, useCreateCourseDefinition,
  useUpdateCourseDefinition, useDeleteCourseDefinition,
} from './hooks';
import {
  courseDefinitionConflictMatch, degreeFingerprint, suggestedBranchesForDegree,
} from './course-definition-identity';

// FALLBACK_LEVELS is LABELS ONLY. It is never a source of rows: an empty table
// rendered from a failed read would claim "No courses in the catalogue yet",
// which is a false statement about the platform's vocabulary.
const FALLBACK_LEVELS: Record<string, string> = {
  ug: 'Undergraduate',
  pg: 'Postgraduate',
  diploma: 'Diploma',
  phd: 'Doctorate',
};
const FALLBACK_LEVEL_ORDER = ['ug', 'pg', 'diploma', 'phd'];

const emptyForm = (sortOrder: number): CourseDefinitionInput => ({
  degree: '', branch: '', shortform: '', level: 'ug', duration: '3 years',
  active: true, sort_order: sortOrder,
});

// A failed read has three distinct causes and they read differently, so they get
// three different sentences (the legal-doc page splits the same way):
//   5xx  — our fault, and the server attached a public incident reference.
//   401/403 — the session is not an admin session (or expired mid-visit).
//   anything else — the reader's connection.
// The 5xx case is the one that matters operationally: it is what a binary
// deployed ahead of its migration looks like from the browser, so the panel
// names the cause instead of spinning or pretending the catalogue is empty.
function courseCatalogErrorView(error: unknown) {
  if (error instanceof ApiError && error.status >= 500) {
    return {
      title: 'Could not load the course catalogue',
      description: error.incidentId
        ? `The API is running a release the database has not caught up with. Reference: ${error.incidentId}`
        : 'The API is running a release the database has not caught up with. Please try again in a moment.',
      canRetry: true,
    };
  }
  if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
    return {
      title: 'Admin access required',
      description: 'This session is not signed in as a Super Admin. Staff sign in at /superadmin.',
      canRetry: false,
    };
  }
  return {
    title: 'Could not load the course catalogue',
    description: 'Please check your connection and try again.',
    canRetry: true,
  };
}

export function CourseCatalogPanel({ enabled = true }: { enabled?: boolean }) {
  const { data, isLoading, error, refetch, isFetching } = useAdminCourseDefinitions(enabled);
  const create = useCreateCourseDefinition();
  const update = useUpdateCourseDefinition();
  const remove = useDeleteCourseDefinition();
  const { notify } = useToast();

  const [editing, setEditing] = useState<AdminCourseDefinition | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CourseDefinitionInput>(emptyForm(1));
  // 'all' | 'active' | 'inactive' — a retired row has to stay visible (colleges
  // still offer it), so filtering it away entirely would hide live data.
  const [show, setShow] = useState<'all' | 'active' | 'inactive'>('all');
  const [query, setQuery] = useState('');

  const definitions = useMemo(() => data?.definitions ?? [], [data]);
  const levelLabels = data?.levels ?? FALLBACK_LEVELS;
  const levelOrder = data?.level_order ?? FALLBACK_LEVEL_ORDER;
  const errorView = courseCatalogErrorView(error);

  // Degree suggestions collapse 089-equivalent variants (B.Tech/BTech/B Tech),
  // so the owner sees one hint per real degree. They are hints only: both
  // identity fields below stay free-typable.
  const degrees = useMemo(() => {
    const seen = new Map<string, string>();
    for (const d of definitions) {
      const key = degreeFingerprint(d.degree);
      if (!key || seen.has(key)) continue;
      seen.set(key, d.degree.trim());
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [definitions]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return definitions.filter((d) => {
      if (show === 'active' && !d.active) return false;
      if (show === 'inactive' && d.active) return false;
      if (!q) return true;
      return [d.degree, d.branch, d.shortform].some((v) => v.toLowerCase().includes(q));
    });
  }, [definitions, show, query]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm(definitions.length + 1));
    setOpen(true);
  };

  const openEdit = (d: AdminCourseDefinition) => {
    setEditing(d);
    setForm({
      degree: d.degree, branch: d.branch, shortform: d.shortform,
      level: d.level, duration: d.duration, active: d.active, sort_order: d.sort_order,
    });
    setOpen(true);
  };

  const saving = create.isPending || update.isPending;

  const save = () => {
    // Re-entrancy guard. `disabled={saving}` only takes effect on the next
    // render, so a fast double-click, Enter+click, or a re-click while a slow
    // request is in flight would otherwise fire two POSTs. This closes that
    // window; the server's 089 unique indexes remain the authoritative wall.
    if (saving) return;
    const payload = {
      ...form,
      degree: form.degree.trim(),
      branch: form.branch.trim(),
      shortform: form.shortform.trim().toUpperCase(),
      duration: form.duration.trim(),
    };
    // Pre-flight the case/punctuation-insensitive identity against the list we
    // already hold and refuse a look-alike with the server's own wording, so an
    // admin fixes the duplicate instead of creating one. Stale data can only
    // miss this check, never wrongly block a save: the server still decides.
    const conflict = courseDefinitionConflictMatch(
      { id: editing?.id, degree: payload.degree, branch: payload.branch, shortform: payload.shortform },
      definitions,
    );
    if (conflict) {
      notify(conflict.message);
      return;
    }
    // apiErrorMessage keeps the server's named reason — a 409 "colleges still
    // offer this" must not collapse into a generic toast. On a real 409 the
    // modal stays open (onSuccess is the only path that closes it), so the
    // admin can correct the value rather than re-add.
    const onError = (err: unknown) =>
      notify(apiErrorMessage(err, 'Could not save the course.'));
    const onSuccess = () => {
      notify(editing ? 'Course updated.' : 'Course added to the catalogue.');
      setOpen(false);
    };
    if (editing) update.mutate({ id: editing.id, ...payload }, { onSuccess, onError });
    else create.mutate(payload, { onSuccess, onError });
  };

  const del = (d: AdminCourseDefinition) => {
    if (!window.confirm(
      `Delete "${d.degree} ${d.shortform}"? This only works when no college offers it. ` +
      `If colleges do, deactivate it instead — their listings stay intact.`,
    )) return;
    remove.mutate(d.id, {
      onSuccess: () => notify('Course deleted.'),
      onError: (err) => notify(apiErrorMessage(err, 'Could not delete the course.')),
    });
  };

  // Fingerprint-aware suggestions: typing "BTech" still offers the branches
  // filed under "B.Tech". The branch input itself never locks.
  const suggestedBranches = useMemo(
    () => suggestedBranchesForDegree(form.degree, definitions),
    [form.degree, definitions],
  );
  // Live pre-flight: surface the collision (and the row) before the round-trip.
  // Empty fields are skipped because the save button is disabled until all three
  // identity values are present.
  const identityConflict = useMemo(() => {
    if (!form.degree.trim() || !form.branch.trim() || !form.shortform.trim()) return null;
    return courseDefinitionConflictMatch(
      { id: editing?.id, degree: form.degree, branch: form.branch, shortform: form.shortform },
      definitions,
    );
  }, [editing?.id, form.degree, form.branch, form.shortform, definitions]);
  // Preview of what students will actually see, using the same derivation the
  // server applies — no second formula to drift.
  const previewName = [form.degree.trim(), form.shortform.trim().toUpperCase()]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm" style={{ color: 'var(--lumina-muted, #64748B)' }}>
          Colleges pick from this catalogue — they can&apos;t invent a course. Adding one here
          makes it available to every college immediately.
        </p>
        <Btn onClick={openCreate} className="shrink-0">
          <I.Plus size={15} /> Add course
        </Btn>
      </div>

      {/* Hidden on a failed read: searching and filtering a list that did not
          load produces a table of zero matches, which reads as an answer. */}
      {!error && (
      <div className="flex items-center gap-2 flex-wrap">
        <TInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search degree, course or shortform…"
          aria-label="Search course catalogue"
          className="max-w-xs"
        />
        <div className="flex gap-1" role="group" aria-label="Filter by status">
          {(['all', 'active', 'inactive'] as const).map((key) => (
            <button
              key={key}
              onClick={() => setShow(key)}
              className="rounded-xl px-3 min-h-[36px] text-xs font-semibold"
              style={{
                background: show === key ? 'var(--lumina-bubble, #F1F5F9)' : 'transparent',
                color: show === key ? 'var(--lumina-primary, #0052CC)' : 'var(--lumina-muted, #64748B)',
              }}
            >
              {key === 'all' ? 'All' : key === 'active' ? 'Active' : 'Retired'}
            </button>
          ))}
        </div>
      </div>
      )}

      {isLoading ? (
        <StudentSkeleton className="h-64 w-full" />
      ) : error ? (
        // Rendered in place of the table, never as an empty table: on a failed
        // read `definitions` is [] and the zero-row cell would tell the admin the
        // catalogue is empty — the exact opposite of the truth, and a false claim
        // about a vocabulary colleges depend on.
        <EmptyState
          title={errorView.title}
          description={errorView.description}
          icon={<I.Info size={28} />}
          action={
            errorView.canRetry ? (
              <Btn tone="trust" variant="outline" onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? 'Retrying…' : 'Retry'}
              </Btn>
            ) : undefined
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide" style={{ color: 'var(--lumina-muted, #64748B)' }}>
                  <th className="px-4 py-3 font-bold">Course</th>
                  <th className="px-4 py-3 font-bold">Branch</th>
                  <th className="px-4 py-3 font-bold">Shortform</th>
                  <th className="px-4 py-3 font-bold">Level</th>
                  <th className="px-4 py-3 font-bold">Duration</th>
                  <th className="px-4 py-3 font-bold">Offered by</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => (
                  <tr key={d.id} className="border-t" style={{ borderColor: 'var(--lumina-border, #E5E7EB)' }}>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">{d.degree}</td>
                    <td className="px-4 py-3">{d.branch}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ background: 'var(--lumina-bubble, #F1F5F9)' }}>
                        {d.shortform}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{levelLabels[d.level] ?? d.level}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{d.duration}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {d.offering_count === 0 ? (
                        <span style={{ color: 'var(--lumina-muted, #64748B)' }}>—</span>
                      ) : (
                        `${d.offering_count} college${d.offering_count === 1 ? '' : 's'}`
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StudentBadge variant={d.active ? 'success' : 'info'}>
                        {d.active ? 'Active' : 'Retired'}
                      </StudentBadge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(d)}
                          className="text-xs font-semibold rounded-xl px-2.5 min-h-[36px]"
                          style={{ color: 'var(--lumina-primary, #0052CC)' }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => del(d)}
                          disabled={d.offering_count > 0}
                          title={d.offering_count > 0
                            ? 'Colleges still offer this course — retire it instead of deleting.'
                            : undefined}
                          className="text-xs font-semibold rounded-xl px-2.5 min-h-[36px] text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center" style={{ color: 'var(--lumina-muted, #64748B)' }}>
                      {definitions.length === 0
                        ? 'No courses in the catalogue yet. Add the first one.'
                        : 'No courses match this filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit course' : 'New course'}>
        <div className="flex flex-col gap-3">
          <Field
            label="Degree"
            required
            hint="Type any degree, e.g. B.Tech — suggestions are shortcuts, not limits"
          >
            <TInput
              value={form.degree}
              list="aarvethu-known-degrees"
              maxLength={40}
              onChange={(e) => setForm((f) => ({ ...f, degree: e.target.value }))}
              placeholder="B.Tech"
            />
            <datalist id="aarvethu-known-degrees">
              {degrees.map((d) => <option key={d} value={d} />)}
            </datalist>
          </Field>

          <Field
            label="Branch / course"
            required
            hint="Type any subject, e.g. Computer Science — suggestions are shortcuts, not limits"
          >
            <TInput
              value={form.branch}
              list="aarvethu-known-branches"
              maxLength={80}
              onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
              placeholder="Computer Science"
            />
            <datalist id="aarvethu-known-branches">
              {suggestedBranches.map((b) => <option key={b} value={b} />)}
            </datalist>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Shortform" required hint="Shown as “B.Tech CSE”">
              <TInput
                value={form.shortform}
                maxLength={12}
                onChange={(e) => setForm((f) => ({ ...f, shortform: e.target.value.toUpperCase() }))}
                placeholder="CSE"
                style={{ textTransform: 'uppercase' }}
              />
            </Field>
            <Field label="Level" required>
              <SelectMenu
                value={form.level}
                onChange={(v) => setForm((f) => ({ ...f, level: v }))}
                options={levelOrder.map((l) => ({ value: l, label: levelLabels[l] ?? l }))}
                ariaLabel="Course level"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Duration" required>
              <TInput
                value={form.duration}
                maxLength={40}
                onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                placeholder="4 years"
              />
            </Field>
            <Field label="Order">
              <TInput
                type="number"
                value={String(form.sort_order)}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: Number(e.target.value) || 0 }))}
              />
            </Field>
          </div>

          {previewName && (
            <p className="text-xs" style={{ color: 'var(--lumina-muted, #64748B)' }}>
              Students will see <b>{previewName}</b>
              {form.branch.trim() ? ` · ${form.branch.trim()}` : ''}
              {form.duration.trim() ? ` · ${form.duration.trim()}` : ''}
              {' · '}{(levelLabels[form.level] ?? form.level)}
            </p>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
            />
            Available to colleges (uncheck to retire — colleges already offering it keep their listing)
          </label>

          {editing && editing.offering_count > 0 && !form.active && (
            <p className="text-xs" style={{ color: '#B45309' }}>
              {editing.offering_count} college{editing.offering_count === 1 ? '' : 's'} still
              offer this course. Retiring it hides it from the picker; their existing listings
              keep showing it.
            </p>
          )}

          {identityConflict && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <p className="font-semibold">{identityConflict.message}</p>
              <p className="mt-1">
                Already in the catalogue:{' '}
                <b>{identityConflict.definition.degree} {identityConflict.definition.branch}</b>{' '}
                ({identityConflict.definition.shortform}) —{' '}
                {identityConflict.definition.active ? 'Active' : 'Retired'}
                {identityConflict.definition.offering_count > 0
                  ? `, offered by ${identityConflict.definition.offering_count} college${identityConflict.definition.offering_count === 1 ? '' : 's'}`
                  : ', not offered by any college yet'}.
              </p>
              <div className="mt-2">
                <Btn
                  size="sm"
                  tone="trust"
                  variant="outline"
                  onClick={() => openEdit(identityConflict.definition)}
                >
                  Edit existing instead
                </Btn>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Btn tone="trust" variant="outline" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn
              onClick={save}
              disabled={saving || !form.degree.trim() || !form.branch.trim() || !form.shortform.trim() || !form.duration.trim()}
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add course'}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}