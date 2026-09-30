// features/admin/profile-schema-panel.tsx — Super-Admin Profile Form Builder
// (user-directed 2026-09-28). Section and field definitions live in
// system.profile_sections / system.profile_fields (migration 064) and drive the
// college editor, the read tiles and the public profile. The admin owns labels,
// types, required/completion flags and limits; validation regexes stay in code.
'use client';
import { useEffect, useState } from 'react';
import { Btn, Card, Field, TInput, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { useToast } from '@/lib/toast-context';
import { ADMIN_HELP } from './help-content';
import {
  SchemaField, SchemaSection,
  useProfileSchema, useCreateSchemaField, useDeleteSchemaField,
  useUpdateSchemaField, useUpdateSchemaSection, useDeleteSchemaSection,
} from './hooks';

const INPUT_TYPES = ['text', 'textarea', 'number', 'email', 'url', 'tel', 'year', 'date', 'select', 'checkbox'];
const COMPLETION_KINDS = ['all_required', 'any_required', 'custom', 'none'];

function FieldEditor({ f, onSaved }: { f: SchemaField; onSaved: (msg: string) => void }) {
  const update = useUpdateSchemaField();
  const del = useDeleteSchemaField();
  const [draft, setDraft] = useState(f);
  useEffect(() => setDraft(f), [f]);
  const patch = (p: Partial<SchemaField>) => setDraft({ ...draft, ...p });

  async function save() {
    try {
      await update.mutateAsync(draft);
      onSaved('Field saved.');
    } catch (e) {
      onSaved(e instanceof Error ? e.message : 'Could not save.');
    }
  }

  return (
    <div className="rounded-2xl border border-lumina-border p-3">
      <div className="grid gap-2 md:grid-cols-3">
        <Field label="Label" info={<InfoButton entry={ADMIN_HELP['schema.field.label']} />}><TInput value={draft.label} onChange={(e) => patch({ label: e.target.value })} /></Field>
        <Field label="Input type" info={<InfoButton entry={ADMIN_HELP['schema.field.input_type']} />}>
          <select className="w-full rounded-xl border border-lumina-border bg-white px-3 py-2 text-sm"
            value={draft.input_type} onChange={(e) => patch({ input_type: e.target.value })}>
            {INPUT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Max length" info={<InfoButton entry={ADMIN_HELP['schema.field.max_length']} />}>
          <TInput type="number" value={draft.max_length == null ? '' : String(draft.max_length)}
            onChange={(e) => patch({ max_length: e.target.value === '' ? undefined : Number(e.target.value) })} />
        </Field>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-lumina-muted-foreground">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.required} onChange={(e) => patch({ required: e.target.checked })} /> required (save gate)</label>
        <InfoButton entry={ADMIN_HELP['schema.field.required']} />
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.completion} onChange={(e) => patch({ completion: e.target.checked })} /> counts toward completion</label>
        <InfoButton entry={ADMIN_HELP['schema.field.completion']} />
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.has_min} onChange={(e) => patch({ has_min: e.target.checked })} /> has minimum limit</label>
        <InfoButton entry={ADMIN_HELP['schema.field.has_min']} />
        {draft.has_min && <TInput type="number" className="!w-24" value={draft.min_value == null ? '' : String(draft.min_value)} onChange={(e) => patch({ min_value: e.target.value === '' ? undefined : Number(e.target.value) })} />}
        {draft.has_min && <InfoButton entry={ADMIN_HELP['schema.field.min_value']} />}
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.has_max} onChange={(e) => patch({ has_max: e.target.checked })} /> has maximum limit</label>
        <InfoButton entry={ADMIN_HELP['schema.field.has_max']} />
        {draft.has_max && <TInput type="number" className="!w-24" value={draft.max_value == null ? '' : String(draft.max_value)} onChange={(e) => patch({ max_value: e.target.value === '' ? undefined : Number(e.target.value) })} />}
        {draft.has_max && <InfoButton entry={ADMIN_HELP['schema.field.max_value']} />}
        <span className="ml-auto flex items-center gap-1 font-mono text-[11px]">
          {draft.source === 'column' ? `${draft.source_table}.${draft.source_column}` : 'custom'}
          <InfoButton entry={ADMIN_HELP['schema.field.source']} />
        </span>
      </div>
      {update.error && <StudentInlineError>{update.error.message}</StudentInlineError>}
      <div className="mt-2 flex justify-end gap-2">
        <Btn tone="trust" variant="outline" className="!text-xs" onClick={() => del.mutate(draft.id, { onSuccess: () => onSaved('Field disabled.') })}>Disable</Btn>
        <Btn tone="trust" className="!text-xs" onClick={save} disabled={update.isPending}>Save field</Btn>
      </div>
    </div>
  );
}

function SectionCard({ s, fields, onSaved }: { s: SchemaSection; fields: SchemaField[]; onSaved: (msg: string) => void }) {
  const [open, setOpen] = useState(false);
  const updateSection = useUpdateSchemaSection();
  const deleteSection = useDeleteSchemaSection();
  const createField = useCreateSchemaField();
  const [meta, setMeta] = useState(s);
  useEffect(() => setMeta(s), [s]);

  async function addField() {
    try {
      await createField.mutateAsync({
        section_key: s.key, key: `field_${Date.now().toString(36)}`, label: 'New field',
        input_type: 'text', required: false, completion: false, has_min: false, has_max: false,
        placeholder: '', help_text: '', source: 'custom', active: true, sort_order: fields.length + 1,
      });
      onSaved('Field added.');
    } catch (e) {
      onSaved(e instanceof Error ? e.message : 'Could not add field.');
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="flex items-center gap-2" onClick={() => setOpen(!open)}>
          <I.ChevronRight size={14} className={open ? 'rotate-90 transition' : 'transition'} />
          <span className="text-sm font-bold text-lumina-foreground">{meta.title}</span>
        </button>
        <InfoButton entry={ADMIN_HELP['schema.section.title']} />
        <StudentBadge variant={meta.active ? 'success' : 'info'}>{meta.active ? 'Active' : 'Disabled'}</StudentBadge>
        <StudentBadge variant="info">{meta.kind}</StudentBadge>
        <InfoButton entry={ADMIN_HELP['schema.section.kind']} />
        <StudentBadge variant="info">{meta.completion_kind}</StudentBadge>
        <InfoButton entry={ADMIN_HELP['schema.section.completion_kind']} />
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1 text-xs text-lumina-muted-foreground">
            <input type="checkbox" checked={meta.active} onChange={(e) => setMeta({ ...meta, active: e.target.checked })} /> active
          </label>
          <InfoButton entry={ADMIN_HELP['schema.section.active']} />
          <Btn tone="trust" variant="outline" className="!text-xs"
            onClick={() => updateSection.mutate(meta, { onSuccess: () => onSaved('Section saved.') })}>Save section</Btn>
        </div>
      </div>

      {open && (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-3">
            <Field label="Title" info={<InfoButton entry={ADMIN_HELP['schema.section.title']} />}><TInput value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></Field>
            <Field label="Subtitle" info={<InfoButton entry={ADMIN_HELP['schema.section.subtitle']} />}><TInput value={meta.subtitle} onChange={(e) => setMeta({ ...meta, subtitle: e.target.value })} /></Field>
            <Field label="Completion rule" info={<InfoButton entry={ADMIN_HELP['schema.section.completion_kind']} />}>
              <select className="w-full rounded-xl border border-lumina-border bg-white px-3 py-2 text-sm"
                value={meta.completion_kind} onChange={(e) => setMeta({ ...meta, completion_kind: e.target.value as SchemaSection['completion_kind'] })}>
                {COMPLETION_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-lumina-muted-foreground">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={meta.include_in_completion} onChange={(e) => setMeta({ ...meta, include_in_completion: e.target.checked })} /> included in completion %</label>
            <InfoButton entry={ADMIN_HELP['schema.section.include_in_completion']} />
          </div>
          {meta.kind === 'custom' && <p className="text-xs text-lumina-muted-foreground">This card&apos;s widget is code-owned; the builder controls its title, order and visibility.</p>}

          <div className="space-y-2">
            {fields.map((f) => <FieldEditor key={f.id} f={f} onSaved={onSaved} />)}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Btn tone="trust" variant="outline" className="!text-xs" onClick={addField} disabled={createField.isPending}>Add field</Btn>
              <InfoButton entry={ADMIN_HELP['schema.addField']} />
            </div>
            <div className="flex items-center gap-2">
              <Btn tone="trust" variant="outline" className="!text-xs text-red-600"
                onClick={() => deleteSection.mutate(s.id, { onSuccess: () => onSaved('Section disabled.') })}>Disable section</Btn>
              <InfoButton entry={ADMIN_HELP['schema.disableSection']} />
            </div>
          </div>
          {updateSection.error && <StudentInlineError>{updateSection.error.message}</StudentInlineError>}
        </div>
      )}
    </Card>
  );
}

export function ProfileSchemaPanel() {
  const { notify } = useToast();
  const { data, isLoading } = useProfileSchema();
  if (isLoading) return <StudentSkeleton className="h-64 rounded-2xl" />;
  const sections = (data?.sections ?? []).filter((s) => true).sort((a, b) => a.sort_order - b.sort_order);
  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex items-center gap-1.5">
          <p className="text-base font-bold text-lumina-foreground">Profile Form Builder</p>
          <InfoButton entry={ADMIN_HELP['schema.intro']} variant="modal" />
        </div>
        <p className="text-xs text-lumina-muted-foreground">Section and field definitions drive the college editor, read tiles and public profile. Changing a field&apos;s completion flag changes the completion % and public visibility.</p>
      </Card>
      {sections.map((s) => (
        <SectionCard key={s.id} s={s} fields={(data?.fields ?? []).filter((f) => f.section_key === s.key)} onSaved={notify} />
      ))}
    </div>
  );
}
