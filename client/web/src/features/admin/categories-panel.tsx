// features/admin/categories-panel.tsx — Super-Admin college category taxonomy
// console (user-directed 2026-10-10). system.college_categories (migration 074)
// is the single source for the landing tabs, the search "Popular streams" and
// every college picker. Definitions are SELECT-open; writes are admin-only.
'use client';
import { useState } from 'react';
import { Btn, Card, Field, TInput, Modal } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useToast } from '@/lib/toast-context';
import { categoryVisual } from '@/lib/category-icons';
import {
  AdminCategory, CategoryInput,
  useAdminCategories, useCreateCategory, useUpdateCategory, useDeleteCategory,
} from './hooks';

const ICON_OPTIONS = [
  'university', 'building', 'stethoscope', 'scale', 'flask', 'briefcase',
  'palette', 'wrench', 'leaf', 'heart-pulse', 'graduation-cap', 'cpu',
  'pen-tool', 'hotel', 'plane', 'book-open', 'landmark', 'shield', 'globe',
  'sparkles',
];

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const emptyForm = (): CategoryInput => ({
  slug: '', name: '', icon: 'university', color: '', active: true, sort_order: 0,
});

export function CategoriesPanel() {
  const { data, isLoading } = useAdminCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const { notify } = useToast();

  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CategoryInput>(emptyForm());
  const [slugTouched, setSlugTouched] = useState(false);

  const categories = data?.categories ?? [];
  const icons = data?.icons?.length ? data.icons : ICON_OPTIONS;

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm(), sort_order: categories.length + 1 });
    setSlugTouched(false);
    setOpen(true);
  };

  const openEdit = (c: AdminCategory) => {
    setEditing(c);
    setForm({ slug: c.slug, name: c.name, icon: c.icon, color: c.color ?? '', active: c.active, sort_order: c.sort_order });
    setSlugTouched(true);
    setOpen(true);
  };

  const save = () => {
    const payload = { ...form, name: form.name.trim(), slug: form.slug.trim() };
    const onError = (err: unknown) => notify(err instanceof Error ? err.message : 'Could not save category.');
    const onSuccess = () => {
      notify(editing ? 'Category updated.' : 'Category created.');
      setOpen(false);
    };
    if (editing) update.mutate({ id: editing.id, ...payload }, { onSuccess, onError });
    else create.mutate(payload, { onSuccess, onError });
  };

  const del = (c: AdminCategory) => {
    remove.mutate(c.id, {
      onSuccess: () => notify('Category deleted.'),
      onError: (err) => notify(err instanceof Error ? err.message : 'Could not delete category.'),
    });
  };

  const saving = create.isPending || update.isPending;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm" style={{ color: 'var(--lumina-muted, #64748B)' }}>
          Categories power the landing tabs, search filters and every college picker.
        </p>
        <Btn onClick={openCreate} className="shrink-0">
          <I.Plus size={15} /> Add category
        </Btn>
      </div>

      {isLoading ? (
        <StudentSkeleton className="h-64 w-full" />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide" style={{ color: 'var(--lumina-muted, #64748B)' }}>
                  <th className="px-4 py-3 font-bold">Category</th>
                  <th className="px-4 py-3 font-bold">Slug</th>
                  <th className="px-4 py-3 font-bold">Colleges</th>
                  <th className="px-4 py-3 font-bold">Order</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => {
                  const { Icon, color } = categoryVisual(c.name, c.icon, c.color);
                  return (
                    <tr key={c.id} className="border-t" style={{ borderColor: 'var(--lumina-border, #E5E7EB)' }}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'var(--lumina-bubble, #F1F5F9)', color }}>
                            <Icon size={16} />
                          </span>
                          <span className="font-semibold">{c.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{c.slug}</td>
                      <td className="px-4 py-3 tabular-nums">{c.college_count}</td>
                      <td className="px-4 py-3 tabular-nums">{c.sort_order}</td>
                      <td className="px-4 py-3">
                        <StudentBadge variant={c.active ? 'success' : 'info'}>
                          {c.active ? 'Active' : 'Inactive'}
                        </StudentBadge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openEdit(c)}
                            className="text-xs font-semibold rounded-xl px-2.5 min-h-[36px]"
                            style={{ color: 'var(--lumina-primary, #0052CC)' }}
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => del(c)}
                            className="text-xs font-semibold rounded-xl px-2.5 min-h-[36px] text-red-600"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {categories.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center" style={{ color: 'var(--lumina-muted, #64748B)' }}>
                      No categories yet. Add the first one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit category' : 'New category'}>
        <div className="flex flex-col gap-3">
          <Field label="Name" required>
            <TInput
              value={form.name}
              maxLength={60}
              onChange={(e) => {
                const name = e.target.value;
                setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }));
              }}
              placeholder="Engineering College"
            />
          </Field>
          <Field label="Slug" required>
            <TInput
              value={form.slug}
              onChange={(e) => { setSlugTouched(true); setForm((f) => ({ ...f, slug: e.target.value })); }}
              placeholder="engineering-college"
            />
          </Field>
          <Field label="Icon">
            <select
              value={form.icon}
              onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
              className="w-full rounded-xl border px-3 min-h-[44px] text-sm bg-white"
              style={{ borderColor: 'var(--lumina-border, #E5E7EB)' }}
            >
              {icons.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Color (optional)">
              <TInput
                value={form.color ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                placeholder="#0EA5E9"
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
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
            />
            Active (visible in pickers, landing and search)
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Btn tone="trust" variant="outline" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn onClick={save} disabled={saving || !form.name.trim() || !form.slug.trim()}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create category'}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
