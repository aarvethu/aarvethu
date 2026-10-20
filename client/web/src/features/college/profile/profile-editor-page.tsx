'use client';

import { useEffect, useState } from 'react';
import { Btn, EmptyState, Field } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentProgress } from '@/components/ui/student-feedback';
import { progressTone } from '@/lib/progress-status';
import { StudentCard } from '@/components/ui/student-card';
import {
  SectionSaveContext,
  SectionSaveFooter,
  useSectionDraft,
  useSectionSaveAction,
  useSectionSaveRegistry,
} from './section-save';
import { ProfileHero } from '@/components/college-profile/profile-hero';
import {
  CoursesTab as CoursesRead,
  PlacementsTab as PlacementRead,
  ScholarshipsTab as ScholarshipsRead,
} from '@/components/college-profile/profile-tab-content';
import { useSectionParam } from '@/lib/use-section-param';
import { useToast } from '@/lib/toast-context';
import { useUpdateScholarships, useUpdateCollegeCategories } from '@/features/college/hooks';
import type { ARVResult, CollegeCompletion, CollegeCategoryRef } from '@/features/college/hooks';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { BasicInfoPanel } from '../tabs/profile-basic';
import { ContactPanel } from '../tabs/profile-sections';
import { CoursesTab } from '../tabs/courses';
import { PlacementTab } from '../tabs/placement';
import { StartupTab } from '../tabs/startup';
import { CareerTab } from '../tabs/career';
import { HostelTab } from '../tabs/hostel';
import { FoodTab } from '../tabs/food';
import { SchemaFieldsPanel, SchemaTiles } from './schema-fields';
import { EditableCoverPhoto, EditableGallery, EditableLogo } from './editable-images';

export const PROFILE_SECTION_IDS = [
  'hero', 'basic', 'categories', 'legal', 'representative', 'location', 'bank',
  'courses', 'admission', 'placement', 'startup', 'infrastructure', 'hostel',
  'scholarships',
] as const;

type SectionId = (typeof PROFILE_SECTION_IDS)[number];

export const COMPLETION_SECTION: Record<string, SectionId> = {
	'Hero & gallery': 'hero',
  'Basic details': 'basic',
  'Legal & recognition': 'legal',
  'Official representative': 'representative',
  Location: 'location',
  Infrastructure: 'infrastructure',
  Courses: 'courses',
  'Admission process': 'admission',
  'Placement data': 'placement',
  'Startup & innovation': 'startup',
  'Career support': 'startup',
  Hostel: 'hostel',
  'Food & mess': 'hostel',
};

function SectionCard({ id, title, complete, editing, onEdit, onSaved, readOnlyNote, children }: {
  id: SectionId;
  title: string;
  complete: boolean;
  editing: boolean;
  onEdit: () => void;
  onSaved?: () => void;
  readOnlyNote?: string;
  children: React.ReactNode;
}) {
  const { notify } = useToast();
  const { value, hasActions, dirty, pending, invalid, error, saveAll } = useSectionSaveRegistry();

  async function runSave() {
    try {
      await saveAll();
    } catch {
      return; // the failing panel surfaces its server message in the footer
    }
    notify('All changes saved');
    onSaved?.();
  }

  return (
    <StudentCard id={`profile-section-${id}`} className="scroll-mt-6 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold text-lumina-foreground">{title}</h2>
          <StudentBadge variant={complete ? 'success' : 'warning'}>
            {complete ? <><I.ShieldCheck size={13} /> Complete</> : 'Incomplete'}
          </StudentBadge>
        </div>
        {readOnlyNote ? <StudentBadge variant="info">{readOnlyNote}</StudentBadge> : editing ? (
          hasActions ? <StudentBadge variant="info">Editing</StudentBadge> : <Btn tone="trust" variant="outline" className="!text-xs" onClick={onEdit}>Close</Btn>
        ) : <Btn tone="trust" variant={complete ? 'outline' : 'solid'} className="!text-xs" onClick={onEdit}>
          {complete ? <><I.Pencil size={13} className="mr-1 inline" /> Edit</> : <>Complete now <I.ArrowR size={13} className="ml-1 inline" /></>}
        </Btn>}
      </div>
      {editing ? (
        <SectionSaveContext.Provider value={value}>
          {children}
          {hasActions && (
            <SectionSaveFooter
              dirty={dirty}
              pending={pending}
              error={error}
              invalid={invalid}
              invalidMessage="Fill every required field (marked *) before saving."
              onSave={() => { void runSave(); }}
              onCancel={onEdit}
            />
          )}
        </SectionSaveContext.Provider>
      ) : children}
    </StudentCard>
  );
}

function TileGrid({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-2xl bg-lumina-muted/60 p-4">
          <dt className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold text-lumina-foreground">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function FlagBadges({ flags }: { flags: Record<string, unknown> }) {
  const enabled = Object.entries(flags).filter(([key, value]) => key !== 'available' && value === true);
  if (!enabled.length) return <p className="text-sm text-lumina-muted-foreground">Not provided yet.</p>;
  return <div className="flex flex-wrap gap-2">{enabled.map(([key]) => <StudentBadge key={key} variant="success">{key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</StudentBadge>)}</div>;
}

function ScholarshipsEditor({ college }: { college: CollegeDetail }) {
  const update = useUpdateScholarships();
  const draft = useSectionDraft(college.scholarships || '');
  const error = update.error ? (update.error instanceof Error ? update.error.message : 'Could not save.') : null;

  async function save() {
    await update.mutateAsync(draft.value);
    draft.markSaved();
  }

  const { inCard } = useSectionSaveAction('scholarships', {
    dirty: draft.dirty,
    pending: update.isPending,
    error,
    save,
  });

  return (
    <div>
      <Field label="Scholarship schemes and eligibility">
        <textarea value={draft.value} maxLength={4000} rows={6} onChange={(event) => draft.setValue(event.target.value)} className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none" placeholder="Describe merit, government, sports and other scholarship schemes…" />
      </Field>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[11px] text-lumina-muted-foreground">{draft.value.length}/4000</span>
      </div>
      {!inCard && (
        <SectionSaveFooter dirty={draft.dirty} pending={update.isPending} error={error} onSave={save} />
      )}
    </div>
  );
}

// CategoriesEditor — the college's category membership (migration 074). Chips
// are fed by the public taxonomy; at least one is required. Registers one write
// so the card footer runs it with the card's other actions (§3.8d).
function CategoriesEditor({ current }: { current: string[] }) {
  const update = useUpdateCollegeCategories();
  const { data } = useCollegeCategories();
  const options = data ?? [];
  const draft = useSectionDraft<string[]>(current);
  const error = update.error ? (update.error instanceof Error ? update.error.message : 'Could not save.') : null;
  const invalid = draft.value.length === 0;

  async function save() {
    await update.mutateAsync(draft.value);
    draft.markSaved();
  }

  const { inCard } = useSectionSaveAction('categories', {
    dirty: draft.dirty,
    pending: update.isPending,
    error,
    invalid,
    save,
  });

  return (
    <div>
      <p className="mb-3 text-sm text-lumina-muted-foreground">Pick one or more categories. At least one is required.</p>
      <div className="flex flex-wrap gap-2">
        {options.map((c) => {
          const id = c.id ?? c.slug ?? c.category;
          const on = draft.value.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => draft.setValue(on ? draft.value.filter((x) => x !== id) : [...draft.value, id])}
              className="rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors"
              style={{
                background: on ? 'var(--lumina-primary, #0052CC)' : '#fff',
                color: on ? '#fff' : 'var(--lumina-foreground, #0F172A)',
                borderColor: on ? 'var(--lumina-primary, #0052CC)' : 'var(--lumina-border, #E5E7EB)',
              }}
            >
              {c.category}
            </button>
          );
        })}
      </div>
      {!inCard && (
        <SectionSaveFooter
          dirty={draft.dirty}
          pending={update.isPending}
          error={error}
          invalid={invalid}
          invalidMessage="Pick at least one category."
          onSave={save}
        />
      )}
    </div>
  );
}

export function CollegeProfileEditorPage({ college, completion, arv, categories = [], verificationAction, bankReadOnly = false, classificationEditor, tabId = 'profile', title = 'My Profile', subtitle = 'Your editable profile mirrors what students see publicly.' }: {
  college: CollegeDetail;
  completion: CollegeCompletion;
  arv: ARVResult;
  categories?: CollegeCategoryRef[];
  verificationAction?: React.ReactNode;
  bankReadOnly?: boolean;
  // Super-Admin-only identity controls (institution type + ownership). The
  // admin wrapper supplies them; the shared college/Support editor never does,
  // so verified classification stays read-only outside Super Admin (§3.4).
  classificationEditor?: React.ReactNode;
  // The console tab that owns this editor. Admin/Support host it under
  // 'colleges'; the college console keeps the default 'profile' (§6.1ai).
  tabId?: string;
  title?: string;
  subtitle?: string;
}) {
  const { notify } = useToast();
  const { activeSection, editing, setSection, setEditing } = useSectionParam(PROFILE_SECTION_IDS, 'hero', tabId);
  const missingList = completion.missing_sections || [];
  const missing = new Set(missingList);
  const isEditing = (id: SectionId) => activeSection === id && editing;

  useEffect(() => {
    if (!editing) return;
    document.getElementById(`profile-section-${activeSection}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeSection, editing]);

  function toggle(id: SectionId) {
    if (isEditing(id)) setEditing(false);
    else setSection(id, true);
  }

  function closeEditor() {
    setEditing(false);
  }

  function complete(label: string) {
    return !missing.has(label);
  }

  const admissionMissing = missing.has('Admission process');

  return (
    <div className="space-y-5">
      <StudentCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="type-h1 text-lumina-foreground">{title}</h1>
              <StudentBadge variant="info" appearance="solid">ARV {arv.level.name} · {arv.score}</StudentBadge>
            </div>
            <p className="mt-1 text-sm text-lumina-muted-foreground">{subtitle}</p>
            {completion.percent < 100 && (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                Complete your profile to 100% — currently your college won&apos;t show for students.
              </div>
            )}
            <div className="mt-4 flex items-center gap-3"><StudentProgress value={completion.percent} tone={progressTone(completion.percent).tone} label="Profile completion" className="max-w-sm flex-1" /><span className="text-sm font-bold">{completion.percent}%</span></div>
          </div>
          {arv.next_level && <p className="text-xs text-lumina-muted-foreground">Next: {arv.next_level.name} at {arv.next_level.min}</p>}
        </div>
        {college.correction_note && <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Correction requested: {college.correction_note}</div>}
        {missingList.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {missingList.map((label) => {
              const target = COMPLETION_SECTION[label];
              return target ? (
                <button key={label} type="button" onClick={() => setSection(target, true)} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-lumina-primary px-4 py-2 text-sm font-semibold text-lumina-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 sm:w-auto">
                  Complete {label} <I.ArrowR size={14} />
                </button>
              ) : <StudentBadge key={label} variant="warning">Missing: {label}</StudentBadge>;
            })}
          </div>
        ) : <div className="mt-4"><StudentBadge variant="success"><I.ShieldCheck size={13} /> All profile checks complete</StudentBadge></div>}
        {verificationAction && <div className="mt-4 flex justify-end">{verificationAction}</div>}
      </StudentCard>

      <SectionCard id="hero" title="Hero & gallery" complete={complete('Hero & gallery')} editing={isEditing('hero')} onEdit={() => toggle('hero')}>
        <ProfileHero college={college} variant="self-edit" editableLogo={<EditableLogo college={college} />} editableCover={<EditableCoverPhoto college={college} />} />
        {isEditing('hero') && <div className="mt-5"><h3 className="mb-3 text-sm font-bold uppercase tracking-wide">Gallery</h3><EditableGallery college={college} /></div>}
      </SectionCard>

      <SectionCard id="basic" title="Basic information" complete={complete('Basic details')} editing={isEditing('basic')} onEdit={() => toggle('basic')} onSaved={closeEditor}>
        {isEditing('basic') ? (
          <div className="space-y-5">
            {classificationEditor}
            <BasicInfoPanel c={college} embedded classificationEditable={Boolean(classificationEditor)} />
          </div>
        ) : <div className="space-y-5"><TileGrid rows={[["Name", college.name], ["Short name", college.short_name], ["Established", college.established_year], ["Website", college.website], ["Official email", college.official_email], ["Official phone", college.official_phone], ["Students", college.students_count]]} /><div><h3 className="text-sm font-bold uppercase tracking-wide">About</h3><p className="mt-2 whitespace-pre-line text-sm leading-7 text-lumina-muted-foreground">{college.description || 'Not provided yet.'}</p></div></div>}
      </SectionCard>

      <SectionCard id="categories" title="Categories" complete={categories.length > 0} editing={isEditing('categories')} onEdit={() => toggle('categories')} onSaved={closeEditor}>
        {isEditing('categories') ? (
          <CategoriesEditor current={categories.map((c) => c.id)} />
        ) : categories.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => <StudentBadge key={c.id} variant="info">{c.name}</StudentBadge>)}
          </div>
        ) : (
          <p className="text-sm text-lumina-muted-foreground">No categories selected yet. Pick at least one.</p>
        )}
      </SectionCard>

      <SectionCard id="legal" title="Legal & recognition" complete={complete('Legal & recognition')} editing={isEditing('legal')} onEdit={() => toggle('legal')} onSaved={closeEditor}>
        {isEditing('legal') ? <SchemaFieldsPanel section="legal" college={college} /> : <SchemaTiles section="legal" college={college} />}
      </SectionCard>

      <SectionCard id="representative" title="Official representative" complete={complete('Official representative')} editing={isEditing('representative')} onEdit={() => toggle('representative')} onSaved={closeEditor}>
        {isEditing('representative') ? <SchemaFieldsPanel section="representative" college={college} /> : <SchemaTiles section="representative" college={college} />}
      </SectionCard>

      <SectionCard id="location" title="Contact & location" complete={complete('Location')} editing={isEditing('location')} onEdit={() => toggle('location')} onSaved={closeEditor}>
        {isEditing('location') ? <ContactPanel c={college} embedded /> : <TileGrid rows={[["City", college.city], ["District", college.district], ["State", college.state], ["PIN", college.pin], ["Locality", college.locality], ["Address", college.address]]} />}
      </SectionCard>

      <SectionCard id="bank" title="Bank details" complete={!!college.bank_details?.account_name} editing={!bankReadOnly && isEditing('bank')} onEdit={() => toggle('bank')} onSaved={closeEditor} readOnlyNote={bankReadOnly ? 'Admin role only' : undefined}>
        {!bankReadOnly && isEditing('bank') ? <SchemaFieldsPanel section="bank" college={college} /> : <SchemaTiles section="bank" college={college} />}
      </SectionCard>

      <SectionCard id="courses" title="Courses" complete={complete('Courses')} editing={isEditing('courses')} onEdit={() => toggle('courses')}>
        {isEditing('courses') ? <CoursesTab c={college} notify={notify} /> : <CoursesRead college={college} />}
      </SectionCard>

      <SectionCard id="admission" title="Admission process" complete={!admissionMissing} editing={isEditing('admission')} onEdit={() => toggle('admission')} onSaved={closeEditor}>
        {isEditing('admission') ? <SchemaFieldsPanel section="admission" college={college} /> : <SchemaTiles section="admission" college={college} />}
      </SectionCard>

      <SectionCard id="placement" title="Placement" complete={complete('Placement data')} editing={isEditing('placement')} onEdit={() => toggle('placement')} onSaved={closeEditor}>
        {isEditing('placement') ? <PlacementTab c={college} /> : <PlacementRead college={college} />}
      </SectionCard>

      <SectionCard id="startup" title="Startup & career support" complete={complete('Startup & innovation') && complete('Career support')} editing={isEditing('startup')} onEdit={() => toggle('startup')} onSaved={closeEditor}>
        {isEditing('startup') ? <div className="grid gap-4 lg:grid-cols-2"><StartupTab c={college} /><CareerTab c={college} /></div> : <div className="grid gap-5 lg:grid-cols-2"><div><h3 className="mb-3 text-sm font-bold uppercase tracking-wide">Startup support</h3><FlagBadges flags={college.startup_flags} /></div><div><h3 className="mb-3 text-sm font-bold uppercase tracking-wide">Career support</h3><FlagBadges flags={college.career_flags} /></div></div>}
      </SectionCard>

      <SectionCard id="infrastructure" title="Infrastructure" complete={complete('Infrastructure')} editing={isEditing('infrastructure')} onEdit={() => toggle('infrastructure')} onSaved={closeEditor}>
        {isEditing('infrastructure') ? <SchemaFieldsPanel section="infrastructure" college={college} /> : <SchemaTiles section="infrastructure" college={college} />}
      </SectionCard>

      <SectionCard id="hostel" title="Hostel & food" complete={complete('Hostel') && complete('Food & mess')} editing={isEditing('hostel')} onEdit={() => toggle('hostel')} onSaved={closeEditor}>
        {isEditing('hostel') ? <div className="grid gap-4 xl:grid-cols-2"><HostelTab c={college} /><FoodTab c={college} /></div> : college.hostel || college.food ? <div className="space-y-5"><TileGrid rows={[["Boys hostel", college.hostel?.boys_available ? 'Available' : 'Not listed'], ["Girls hostel", college.hostel?.girls_available ? 'Available' : 'Not listed'], ["Hostel fee", college.hostel?.fee ? `₹${college.hostel.fee.toLocaleString('en-IN')}` : '—'], ["Food options", college.food?.options?.join(', ') || '—']]} />{college.food?.menu?.length ? <div><p className="mb-2 text-[11px] text-lumina-muted-foreground sm:hidden">Swipe to view the full weekly menu →</p><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead><tr className="border-b border-lumina-border">{['Day', 'Breakfast', 'Lunch', 'Snacks', 'Dinner'].map((label) => <th key={label} className="p-3 font-bold uppercase tracking-wide">{label}</th>)}</tr></thead><tbody>{college.food.menu.map((row) => <tr key={row.day} className="border-b border-lumina-border"><td className="p-3 font-semibold">{row.day}</td><td className="p-3">{row.breakfast || '—'}</td><td className="p-3">{row.lunch || '—'}</td><td className="p-3">{row.snacks || '—'}</td><td className="p-3">{row.dinner || '—'}</td></tr>)}</tbody></table></div></div> : null}</div> : <EmptyState title="Hostel and food details unavailable" description="Add facilities, fees and the weekly menu." icon={<I.Bed size={26} />} action={<Btn onClick={() => setSection('hostel', true)}>Add now</Btn>} />}
      </SectionCard>

      <SectionCard id="scholarships" title="Scholarships" complete={!!college.scholarships} editing={isEditing('scholarships')} onEdit={() => toggle('scholarships')} onSaved={closeEditor}>
        {isEditing('scholarships') ? <ScholarshipsEditor college={college} /> : <ScholarshipsRead college={college} />}
      </SectionCard>
    </div>
  );
}
