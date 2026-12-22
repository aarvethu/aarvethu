'use client';

// features/admin/college-create-full-form.tsx — the single-step "Add college"
// canvas (user-directed 2026-10-20e).
//
// One page, every profile section, one Create. The form owns local draft state
// and never mounts the ID-dependent CollegeProfileEditorPage: the college_id is
// created inside the submit by useCreateCollegeFull, which then flushes the same
// values through the shipped admin-scoped writes.
//
// Rules stay shared, not re-invented here:
//   • validateFullForm()              (required/format matrix)
//   • useCollegeCategories()          (platform taxonomy)
//   • useCourseDefinitions()          (degree → branch → shortform, 086)
//   • server validators via the flush (no client-only gate is trusted)

import { useEffect, useMemo, useRef, useState } from 'react';
import { Btn, Field, SearchSelect, TInput, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentBadge, StudentInlineError } from '@/components/ui/student-feedback';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import {
  branchesForDegree,
  courseDisplayName,
  degreesIn,
  disciplinesIn,
  useCourseDefinitions,
} from '@/hooks/use-course-definitions';
import { DISTRICTS_BY_STATE, INDIA_STATES_AND_UTS, PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
import type { CollegeCredentials } from './hooks';
import {
  COURSE_DAYS,
  EMPTY_COURSE_DRAFT,
  EMPTY_FULL_FORM,
  FOOD_MEALS,
  type CreateFullInput,
  type CourseDay,
  type FoodMeal,
  type MealRow,
  REQUIRED_MESSAGE,
  validateFullForm,
} from './college-create-full-validation';
import { useCreateCollegeFull } from './use-create-college-full';
import { setPrimaryCategoryId } from './college-classification';

const SECTION_IDS = [
  'basic', 'categories', 'legal', 'representative', 'location', 'bank', 'courses',
  'admission', 'placement', 'startup', 'infrastructure', 'hostel', 'scholarships', 'hero',
] as const;
type SectionId = (typeof SECTION_IDS)[number];

// Verified-partner wizard chunks: identity → contacts/account → full profile.
const WIZARD_STEPS: Array<{ title: string; sections: SectionId[] }> = [
  { title: 'Identity & Classification', sections: ['basic', 'categories', 'legal'] },
  { title: 'Contacts & Account', sections: ['representative', 'location', 'bank'] },
  {
    title: 'Profile & Media',
    sections: ['courses', 'admission', 'placement', 'startup', 'infrastructure', 'hostel', 'scholarships', 'hero'],
  },
];

function StepPane({ active, children }: { active: boolean; children: React.ReactNode }) {
  return <div className={active ? 'space-y-5' : 'hidden'}>{children}</div>;
}

const SECTION_TITLES: Record<SectionId, string> = {
  hero: 'Hero & gallery',
  basic: 'Basic information',
  categories: 'Categories',
  legal: 'Legal & recognition',
  representative: 'Official representative',
  location: 'Contact & location',
  bank: 'Bank details',
  courses: 'Courses',
  admission: 'Admission process',
  placement: 'Placement',
  startup: 'Startup & career support',
  infrastructure: 'Infrastructure',
  hostel: 'Hostel & food',
  scholarships: 'Scholarships',
};

// The server has two sections that share one canvas here: food lives inside
// Hostel & food and career inside Startup & career. Map a server failure onto
// the card the user can actually open.
const SERVER_SECTION: Record<string, SectionId> = { career: 'startup', food: 'hostel' };

const SECTION_MISSING_KEY: Record<SectionId, string> = {
  hero: 'hero',
  basic: 'basic',
  categories: 'categories',
  legal: 'legal',
  representative: 'representative',
  location: 'location',
  bank: 'bank',
  courses: 'courses',
  admission: 'admission',
  placement: 'placement',
  startup: 'startup',
  infrastructure: 'infrastructure',
  hostel: 'hostel',
  scholarships: 'scholarships',
};

const HOSTEL_AMENITIES = ['Wi-Fi', 'Study room', 'Common room', 'CCTV', '24x7 Security', 'Resident warden', 'Medical support on-call', 'Laundry'];
const ROOM_TYPES = ['1-seater', '2-seater', '3-seater', '4-seater'];
const FOOD_OPTIONS = ['Vegetarian', 'Non-Vegetarian', 'Egg', 'Jain', 'Regional options', 'Special dietary options'];
const STARTUP_KEYS: Array<[keyof CreateFullInput['startup'], string]> = [
  ['incubation', 'Incubation centre'], ['lab', 'Innovation lab'], ['eCell', 'Entrepreneurship cell'],
  ['mentorship', 'Startup mentorship'], ['funding', 'Funding guidance'], ['hackathons', 'Hackathons'],
  ['programs', 'Innovation programs'], ['collaboration', 'Industry collaboration'],
];
const CAREER_KEYS: Array<[keyof CreateFullInput['career'], string]> = [
  ['counselling', 'Career counselling'], ['higherStudies', 'Higher studies guidance'],
  ['examSupport', 'Competitive exam support'], ['internshipAssistance', 'Internship assistance'],
  ['industryProjects', 'Industry projects'], ['alumniNetwork', 'Alumni network'],
];
const INFRA_FLAGS: Array<[keyof CreateFullInput['infrastructure'], string]> = [
  ['library', 'Library'], ['wifi', 'Wi-Fi'], ['hostel_boys', 'Boys hostel'], ['hostel_girls', 'Girls hostel'],
  ['cafeteria', 'Cafeteria'], ['sports', 'Sports'], ['gym', 'Gym'], ['auditorium', 'Auditorium'],
  ['medical', 'Medical'], ['transport', 'Transport'], ['accessibility', 'Accessibility'], ['parking', 'Parking'],
];
const TRAINING_FLAGS: Array<[keyof CreateFullInput['placement'], string]> = [
  ['training_mock_interviews', 'Mock interviews'], ['training_resume_support', 'Resume support'],
  ['training_aptitude', 'Aptitude training'], ['training_soft_skills', 'Soft skills training'],
  ['training_industry_interaction', 'Industry interaction'],
];

function rowKey(): string {
  return `course-${Math.random().toString(36).slice(2, 10)}`;
}

function Section({
  id,
  title,
  description,
  open,
  onToggle,
  missingCount,
  error,
  children,
}: {
  id: SectionId;
  title: string;
  description: string;
  open: boolean;
  onToggle: () => void;
  missingCount: number;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <StudentCard id={`create-section-${id}`} className="scroll-mt-24">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left sm:px-6"
      >
        <span className="min-w-0">
          <span className="block text-2xl font-semibold text-lumina-foreground">{title}</span>
          <span className="mt-1 block text-sm text-lumina-muted-foreground">{description}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {error ? <StudentBadge variant="danger">Error</StudentBadge> : missingCount > 0
            ? <StudentBadge variant="warning">{missingCount} required</StudentBadge>
            : <StudentBadge variant="success"><I.Check size={13} /> Ready</StudentBadge>}
          <I.ChevronDown size={16} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </span>
      </button>
      {open ? <div className="border-t border-lumina-border px-5 py-5 sm:px-6">{children}</div> : null}
    </StudentCard>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-[32px] items-center gap-2 text-xs text-lumina-foreground">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

export function CollegeCreateFullForm({
  onCreated,
  onCancel,
  presetListingType,
  wizard = false,
}: {
  onCreated: (credentials: CollegeCredentials) => void;
  onCancel: () => void;
  presetListingType?: 'verified_partner' | 'information_listing';
  wizard?: boolean;
}) {
  const create = useCreateCollegeFull();
  const { data: categoryData, isLoading: categoriesLoading } = useCollegeCategories();
  const categories = categoryData ?? [];
  const { data: taxonomy, isLoading: taxonomyLoading } = useCourseDefinitions();
  const definitions = useMemo(() => taxonomy?.definitions ?? [], [taxonomy]);
  const degrees = useMemo(() => degreesIn(definitions), [definitions]);
  const disciplines = useMemo(() => disciplinesIn(definitions), [definitions]);

  const [form, setForm] = useState<CreateFullInput>(() => (
    presetListingType ? { ...EMPTY_FULL_FORM, listing_type: presetListingType } : EMPTY_FULL_FORM
  ));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [step, setStep] = useState(0);
  const stepSections: readonly SectionId[] = wizard ? WIZARD_STEPS[step].sections : SECTION_IDS;
  const headerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Record<SectionId, boolean>>(
    () => Object.fromEntries(SECTION_IDS.map((id) => [id, true])) as Record<SectionId, boolean>,
  );

  const validation = useMemo(() => validateFullForm(form), [form]);
  const errorSection = create.error?.section
    ? (SERVER_SECTION[create.error.section] ?? create.error.section) as SectionId
    : undefined;
  const errorField = create.error?.field;

  useEffect(() => {
    if (!errorSection) return;
    setOpen((prev) => ({ ...prev, [errorSection]: true }));
    document.getElementById(`create-section-${errorSection}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [errorSection, errorField, create.error]);

  const mark = (path: string) => setTouched((prev) => (prev[path] ? prev : { ...prev, [path]: true }));
  const show = (path: string) => attempted || !!touched[path];

  function set<K extends keyof CreateFullInput>(key: K, value: CreateFullInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function setSection<K extends 'legal' | 'bank' | 'admission' | 'placement' | 'startup' | 'career' | 'infrastructure' | 'hostel' | 'food'>(
    section: K,
    key: keyof CreateFullInput[K],
    value: CreateFullInput[K][keyof CreateFullInput[K]],
  ) {
    setForm((prev) => ({ ...prev, [section]: { ...prev[section], [key]: value } }));
  }

  function err(section: string, key: string): string | undefined {
    if (create.error && errorSection === section && errorField === key) return create.error.message;
    const path = `${section}.${key}`;
    if (!show(path)) return undefined;
    if (validation.missing.includes(path)) return REQUIRED_MESSAGE;
    return validation.errors[path];
  }

  function path(section: string, key: string) {
    return `${section}.${key}`;
  }

  function addCourse() {
    set('courses', [...form.courses, EMPTY_COURSE_DRAFT(rowKey())]);
  }

  function updateCourse(index: number, patch: Partial<CreateFullInput['courses'][number]>) {
    set('courses', form.courses.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeCourse(index: number) {
    set('courses', form.courses.filter((_, i) => i !== index));
  }

  function toggleListValue(section: 'categories', value: string) {
    if (section === 'categories') {
      const on = form.category_ids.includes(value);
      if (!on && form.category_ids.length >= 8) return;
      set('category_ids', on ? form.category_ids.filter((id) => id !== value) : [...form.category_ids, value]);
      mark('categories.category_ids');
    }
  }

  // Institution type is the primary category; the Categories chips pick the
  // remaining 1–8. The server derives institution_type from category_ids[0].
  function setInstitutionType(id: string) {
    set('category_ids', setPrimaryCategoryId(form.category_ids, id));
    mark('basic.institution_type');
  }

  function toggleArray(section: 'hostel', key: 'amenities' | 'boys_room_types' | 'girls_room_types', value: string) {
    const list = form.hostel[key];
    setSection('hostel', key, list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  function toggleFoodOption(option: string) {
    const on = form.food.options.includes(option);
    setSection('food', 'options', on ? form.food.options.filter((value) => value !== option) : [...form.food.options, option]);
  }

  function setMeal(day: CourseDay, meal: FoodMeal, value: string) {
    setForm((prev) => ({
      ...prev,
      food: {
        ...prev.food,
        menu: { ...prev.food.menu, [day]: { ...prev.food.menu[day], [meal]: value } },
      },
    }));
  }

  const missingCount = (section: SectionId) => validation.missingBySection[SECTION_MISSING_KEY[section]]?.length ?? 0;
  const totalMissing = new Set([...validation.missing, ...Object.keys(validation.errors)]).size;
  const stepMissing = (index: number) => WIZARD_STEPS[index].sections.reduce((sum, id) => sum + missingCount(id), 0);

  function jumpTo(section: SectionId) {
    setOpen((prev) => ({ ...prev, [section]: true }));
    document.getElementById(`create-section-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (!validation.valid) {
      const first = validation.missing[0] ?? Object.keys(validation.errors)[0];
      const section = first?.split('.')[0] as SectionId | undefined;
      if (section && SECTION_IDS.includes(section)) jumpTo(section);
      return;
    }
    create.mutate(form, { onSuccess: onCreated });
  }

  const text = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    opts: { section: string; key: string; required?: boolean; placeholder?: string; type?: string; inputMode?: 'numeric' | 'decimal' | 'tel'; maxLength?: number; hint?: string; onBlur?: () => void } = { section: '', key: '' },
  ) => (
    <Field label={label} required={opts.required} error={err(opts.section, opts.key)} hint={opts.hint}>
      <TInput
        required={opts.required}
        type={opts.type}
        inputMode={opts.inputMode}
        maxLength={opts.maxLength}
        placeholder={opts.placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => { mark(path(opts.section, opts.key)); opts.onBlur?.(); }}
      />
    </Field>
  );

  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <div ref={headerRef} className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-lumina-foreground">Add college</h2>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Fill every section once. <b>Create</b> is enabled when the mandatory fields pass. The official email is also the college login email (emailed OTP at <b>/login → Continue as partner → College Partner</b>).
            </p>
          </div>
          <Btn type="button" variant="outline" disabled={create.isPending} onClick={onCancel}>← Back to colleges</Btn>
        </div>

        <StudentCard className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <StudentBadge variant={validation.valid ? 'success' : 'warning'}>
                {validation.valid ? <><I.ShieldCheck size={13} /> All mandatory fields pass</> : `${totalMissing} field${totalMissing === 1 ? '' : 's'} to finish`}
              </StudentBadge>
              {validation.valid && form.courses.length === 0 ? (
                <span className="text-xs text-lumina-muted-foreground">No courses — you can add them later.</span>
              ) : null}
            </div>
            {!wizard || step === WIZARD_STEPS.length - 1 ? (
              <Btn type="submit" tone="trust" disabled={!validation.valid || create.isPending}>
                {create.isPending ? 'Creating college…' : 'Create college'}
              </Btn>
            ) : null}
          </div>
          {wizard ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Verified partner creation steps">
                {WIZARD_STEPS.map((s, i) => (
                  <button
                    key={s.title}
                    type="button"
                    role="tab"
                    aria-selected={step === i}
                    onClick={() => setStep(i)}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${step === i ? 'border-lumina-trust bg-lumina-trust text-white' : 'border-lumina-border bg-white text-lumina-foreground hover:bg-lumina-muted/60'}`}
                  >
                    {i + 1}. {s.title}
                    {stepMissing(i) > 0 ? <StudentBadge variant="warning">{stepMissing(i)}</StudentBadge> : <I.Check size={11} className={step === i ? 'text-white' : 'text-emerald-600'} />}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-lumina-muted-foreground">
                  Readiness: {totalMissing === 0 ? 'all mandatory fields pass' : `${totalMissing} mandatory field${totalMissing === 1 ? '' : 's'} missing`}. You can switch steps any time before creating.
                </span>
                <div className="flex gap-2">
                  <Btn type="button" size="sm" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous step</Btn>
                  {step < WIZARD_STEPS.length - 1 ? (
                    <Btn type="button" size="sm" onClick={() => setStep(step + 1)}>Next step</Btn>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {stepSections.map((id) => {
              const count = missingCount(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => jumpTo(id)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-lumina-border bg-white px-3 py-1 text-[11px] font-semibold text-lumina-foreground transition-colors hover:bg-lumina-muted/60"
                >
                  {SECTION_TITLES[id]}
                  {count > 0 ? <StudentBadge variant="warning">{count}</StudentBadge> : <I.Check size={11} className="text-emerald-600" />}
                </button>
              );
            })}
          </div>
          {validation.courseWarnings.map((warning) => (
            <p key={warning} className="mt-3 text-xs text-lumina-muted-foreground">{warning}</p>
          ))}
          {create.error ? (
            <div className="mt-3">
              <StudentInlineError>
                {create.error.message}
                <span className="mt-1 block text-xs">Press Create college again to retry. A provisioned draft is kept so nothing is entered twice; Cancel discards it.</span>
              </StudentInlineError>
            </div>
          ) : null}
        </StudentCard>
      </div>

      <StepPane active={!wizard || step === 0}>
      <Section id="basic" title="Basic information" description="Core public details, contact numbers and social links." open={open.basic} onToggle={() => setOpen((prev) => ({ ...prev, basic: !prev.basic }))} missingCount={missingCount('basic')} error={err('basic', 'name')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {presetListingType ? (
            <Field label="Listing type" required>
              <p className="rounded-xl border border-lumina-border bg-lumina-muted/40 p-3 text-sm font-medium">
                {presetListingType === 'verified_partner' ? 'Verified College Partner' : 'AARVETHU Information Listing'}
              </p>
            </Field>
          ) : (
            <Field label="Listing type" required error={err('basic', 'listing_type')}>
              <select
                className="w-full rounded-xl border border-lumina-border bg-white p-3 text-sm"
                value={form.listing_type}
                onChange={(e) => set('listing_type', e.target.value as CreateFullInput['listing_type'])}
              >
                <option value="information_listing">AARVETHU Information Listing</option>
                <option value="verified_partner">Verified College Partner</option>
              </select>
            </Field>
          )}
          {form.listing_type === 'information_listing' && (
            <>
              <Field label="Source" required error={err('basic', 'source_provenance')}>
                <input
                  className="w-full rounded-xl border border-lumina-border p-3 text-sm"
                  value={form.source_provenance}
                  onChange={(e) => set('source_provenance', e.target.value)}
                  placeholder="e.g. College website, AISHE directory"
                />
              </Field>
              <Field label="Last checked" required error={err('basic', 'last_checked_at')}>
                <input
                  type="date"
                  className="w-full rounded-xl border border-lumina-border p-3 text-sm"
                  value={form.last_checked_at}
                  onChange={(e) => set('last_checked_at', e.target.value)}
                />
              </Field>
              <Field label="Publish now">
                <label className="flex items-center gap-2 p-1 text-sm">
                  <input
                    type="checkbox"
                    checked={form.publish}
                    onChange={(e) => set('publish', e.target.checked)}
                  />
                  Publish this Information Listing immediately
                </label>
              </Field>
            </>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('Institution name', form.name, (v) => set('name', v), { section: 'basic', key: 'name', required: true, maxLength: 200 })}
          {text('Short name', form.short_name, (v) => set('short_name', v), { section: 'basic', key: 'short_name', required: true, maxLength: 60 })}
          {text('Year established', form.established_year, (v) => set('established_year', v.replace(/\D/g, '').slice(0, 4)), { section: 'basic', key: 'established_year', required: true, inputMode: 'numeric' })}
          {text('Website', form.website, (v) => set('website', v), { section: 'basic', key: 'website', required: true, placeholder: 'https://…', maxLength: 300 })}
          {text('Official / login email', form.official_email, (v) => set('official_email', v), { section: 'basic', key: 'official_email', required: true, type: 'email', maxLength: 254 })}
          {text('Official phone', form.official_phone, (v) => set('official_phone', v), { section: 'basic', key: 'official_phone', required: true, inputMode: 'tel', maxLength: 20 })}
          {text('Alternate phone', form.alt_phone, (v) => set('alt_phone', v), { section: 'basic', key: 'alt_phone', required: true, inputMode: 'tel', maxLength: 20 })}
          {text('Students', form.students_count, (v) => set('students_count', v.replace(/\D/g, '')), { section: 'basic', key: 'students_count', required: true, inputMode: 'numeric' })}
          {text('LinkedIn', form.linkedin_url, (v) => set('linkedin_url', v), { section: 'basic', key: 'linkedin_url', required: true, placeholder: 'https://…', maxLength: 300 })}
          {text('Twitter / X', form.twitter_url, (v) => set('twitter_url', v), { section: 'basic', key: 'twitter_url', required: true, placeholder: 'https://…', maxLength: 300 })}
          {text('Instagram', form.instagram_url, (v) => set('instagram_url', v), { section: 'basic', key: 'instagram_url', required: true, placeholder: 'https://…', maxLength: 300 })}
          {text('YouTube', form.youtube_url, (v) => set('youtube_url', v), { section: 'basic', key: 'youtube_url', required: true, placeholder: 'https://…', maxLength: 300 })}
          {text('Facebook', form.facebook_url, (v) => set('facebook_url', v), { section: 'basic', key: 'facebook_url', required: true, placeholder: 'https://…', maxLength: 300 })}
        </div>
        <div className="mt-3">
          <Field label="About your institution" required error={err('basic', 'description')}>
            <textarea
              value={form.description}
              onChange={(event) => set('description', event.target.value)}
              onBlur={() => mark(path('basic', 'description'))}
              rows={4}
              maxLength={500}
              placeholder="Write a brief description of your institution…"
              className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            />
          </Field>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[11px] text-lumina-muted-foreground">Shown on the public college profile.</span>
            <span className="text-[11px] font-medium text-lumina-muted-foreground">{form.description.length}/500</span>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Institution type" required error={err('basic', 'institution_type')}>
            <TSelect
              required
              value={form.category_ids[0] ?? ''}
              disabled={categoriesLoading || categories.length === 0}
              onChange={(event) => setInstitutionType(event.target.value)}
            >
              <option value="">{categoriesLoading ? 'Loading…' : categories.length === 0 ? 'No categories available' : 'Select type'}</option>
              {categories.map((category) => {
                const id = category.id ?? category.slug ?? category.category;
                return <option key={id} value={id}>{category.category}</option>;
              })}
            </TSelect>
          </Field>
          <Field label="Ownership" required error={err('basic', 'ownership')}>
            <TSelect required value={form.ownership} onChange={(event) => { set('ownership', event.target.value); mark(path('basic', 'ownership')); }}>
              <option value="">Select ownership</option>
              {PARTNER_OWNERSHIP_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}
            </TSelect>
          </Field>
        </div>
      </Section>

      <Section id="categories" title="Categories" description="Pick additional categories (up to 8 total). The Institution type above is the primary one." open={open.categories} onToggle={() => setOpen((prev) => ({ ...prev, categories: !prev.categories }))} missingCount={missingCount('categories')}>
        {categoriesLoading ? <p className="text-sm text-lumina-muted-foreground">Loading categories…</p> : (
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => {
              const id = category.id ?? category.slug ?? category.category;
              const on = form.category_ids.includes(id);
              const disabled = !on && form.category_ids.length >= 8;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => toggleListValue('categories', id)}
                  className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                    on ? 'border-lumina-primary bg-lumina-primary text-white' : 'border-lumina-border bg-white text-lumina-foreground'
                  }`}
                >
                  {category.category}
                </button>
              );
            })}
          </div>
        )}
        {err('categories', 'category_ids') ? <p className="mt-2 text-xs text-red-600">{err('categories', 'category_ids')}</p> : null}
        <p className="mt-2 text-xs text-lumina-muted-foreground">{form.category_ids.length}/8 selected</p>
      </Section>

      <Section id="legal" title="Legal & recognition" description="Approvals, accreditations and registration codes." open={open.legal} onToggle={() => setOpen((prev) => ({ ...prev, legal: !prev.legal }))} missingCount={missingCount('legal')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['aishe', 'AISHE Code'], ['ugc', 'UGC recognition'], ['aicte', 'AICTE approval'], ['naac', 'NAAC'],
            ['nba', 'NBA'], ['nirf', 'NIRF'], ['affiliation_number', 'Affiliation number'], ['validity', 'Accreditation validity'],
          ] as const).map(([key, label]) => (
            <div key={key}>{text(label, form.legal[key], (v) => setSection('legal', key, v), { section: 'legal', key, required: true })}</div>
          ))}
        </div>
      </Section>
      </StepPane>

      <StepPane active={!wizard || step === 1}>
      <Section id="representative" title="Official representative" description="The point of contact for admission and portal enquiries." open={open.representative} onToggle={() => setOpen((prev) => ({ ...prev, representative: !prev.representative }))} missingCount={missingCount('representative')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('Name', form.rep_name, (v) => set('rep_name', v), { section: 'representative', key: 'name', required: true })}
          {text('Designation', form.rep_designation, (v) => set('rep_designation', v), { section: 'representative', key: 'designation', required: true })}
          {text('Official email', form.rep_email, (v) => set('rep_email', v), { section: 'representative', key: 'email', required: true, type: 'email' })}
          {text('Official mobile', form.rep_mobile, (v) => set('rep_mobile', v), { section: 'representative', key: 'mobile', required: true, inputMode: 'tel' })}
          {text('Department', form.rep_department, (v) => set('rep_department', v), { section: 'representative', key: 'department', required: true })}
        </div>
        <p className="mt-2 text-xs text-lumina-muted-foreground">The representative email may be a personal mailbox — the institutional-domain policy applies to the college login/official email.</p>
      </Section>

      <Section id="location" title="Contact & location" description="Campus address and where the institution is located." open={open.location} onToggle={() => setOpen((prev) => ({ ...prev, location: !prev.location }))} missingCount={missingCount('location')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="State" required error={err('location', 'state')}>
            <SearchSelect
              options={INDIA_STATES_AND_UTS.map((state) => ({ value: state, label: state }))}
              value={form.state}
              onChange={(value) => { setForm((prev) => ({ ...prev, state: value, district: '', city: '' })); mark(path('location', 'state')); }}
              placeholder="Search state…"
            />
          </Field>
          <Field label="District" required error={err('location', 'district')}>
            {DISTRICTS_BY_STATE[form.state] ? (
              <SearchSelect
                options={DISTRICTS_BY_STATE[form.state].map((district) => ({ value: district, label: district }))}
                value={form.district}
                onChange={(value) => { setForm((prev) => ({ ...prev, district: value, city: '' })); mark(path('location', 'district')); }}
                placeholder="Search district…"
                disabled={!form.state}
                emptyText="No districts available yet."
              />
            ) : (
              <TInput
                value={form.district}
                disabled={!form.state}
                placeholder={form.state ? 'Type your district' : 'Select a state first'}
                onChange={(event) => set('district', event.target.value)}
                onBlur={() => mark(path('location', 'district'))}
              />
            )}
          </Field>
          {text('City / Town', form.city, (v) => set('city', v), { section: 'location', key: 'city', required: true })}
          {text('Locality', form.locality, (v) => set('locality', v), { section: 'location', key: 'locality', required: true })}
          {text('PIN code', form.pin, (v) => set('pin', v.replace(/\D/g, '').slice(0, 6)), { section: 'location', key: 'pin', required: true, inputMode: 'numeric', maxLength: 6 })}
          {text('Full address', form.address, (v) => set('address', v), { section: 'location', key: 'address', required: true })}
        </div>
      </Section>

      <Section id="bank" title="Bank details" description="Where admission payments and refunds are settled (admin-only)." open={open.bank} onToggle={() => setOpen((prev) => ({ ...prev, bank: !prev.bank }))} missingCount={missingCount('bank')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('Account name', form.bank.account_name, (v) => setSection('bank', 'account_name', v), { section: 'bank', key: 'account_name', required: true })}
          {text('Account number', form.bank.account_number, (v) => setSection('bank', 'account_number', v.replace(/\D/g, '').slice(0, 18)), { section: 'bank', key: 'account_number', required: true, inputMode: 'numeric' })}
          {text('IFSC', form.bank.ifsc, (v) => setSection('bank', 'ifsc', v.toUpperCase().slice(0, 11)), { section: 'bank', key: 'ifsc', required: true })}
        </div>
      </Section>
      </StepPane>

      <StepPane active={!wizard || step === 2}>
      <Section id="courses" title="Courses" description="Pick from the AARVETHU catalogue; add intake, fees, eligibility and exam. Optional at create." open={open.courses} onToggle={() => setOpen((prev) => ({ ...prev, courses: !prev.courses }))} missingCount={missingCount('courses')}>
        <div className="space-y-3">
          {form.courses.map((course, index) => {
            const rowDegrees = course.discipline ? degreesIn(definitions, course.discipline) : degrees;
            const branches = course.degree
              ? branchesForDegree(definitions, course.degree, course.discipline)
              : [];
            const definition = definitions.find((item) => item.active
              && (!course.discipline || item.discipline === course.discipline)
              && item.degree === course.degree
              && item.branch === course.branch);
            const rowPath = `${course.key}`;
            return (
              <div key={course.key} className="rounded-2xl border border-lumina-border p-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Discipline" required>
                    <TSelect
                      value={course.discipline}
                      onChange={(event) => {
                        updateCourse(index, { discipline: event.target.value, degree: '', branch: '', course_definition_id: '' });
                        mark(path('courses', rowPath));
                      }}
                    >
                      <option value="">Select a discipline</option>
                      {disciplines.map((value) => <option key={value} value={value}>{value}</option>)}
                    </TSelect>
                  </Field>
                  <Field label="Degree" required error={err('courses', rowPath)}>
                    <TSelect
                      value={course.degree}
                      disabled={!course.discipline}
                      onChange={(event) => {
                        const degree = event.target.value;
                        updateCourse(index, { degree, branch: '', course_definition_id: '' });
                        mark(path('courses', rowPath));
                      }}
                    >
                      <option value="">{course.discipline ? 'Select a degree' : 'Pick a discipline first'}</option>
                      {rowDegrees.map((value) => <option key={value} value={value}>{value}</option>)}
                    </TSelect>
                  </Field>
                  <Field label="Department / branch" required>
                    <TSelect
                      value={course.branch}
                      disabled={!course.degree}
                      onChange={(event) => {
                        const branch = event.target.value;
                        const match = definitions.find((item) => item.active
                          && (!course.discipline || item.discipline === course.discipline)
                          && item.degree === course.degree
                          && item.branch === branch);
                        updateCourse(index, { branch, course_definition_id: match?.id ?? '' });
                        mark(path('courses', rowPath));
                      }}
                    >
                      <option value="">{course.degree ? 'Select a branch' : 'Pick a degree first'}</option>
                      {branches.map((value) => <option key={value} value={value}>{value}</option>)}
                    </TSelect>
                  </Field>
                </div>
                {definition ? (
                  <p className="mt-2 text-xs text-lumina-muted-foreground">
                    Students will see <b className="text-lumina-foreground">{courseDisplayName(definition)}</b> · {definition.branch} · {definition.duration}
                  </p>
                ) : null}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {text('Sanctioned intake', course.seats_total, (v) => updateCourse(index, { seats_total: v.replace(/\D/g, '') }), { section: 'courses', key: rowPath, inputMode: 'numeric', placeholder: '60' })}
                  {text('Tuition fee (₹/year)', course.tuition, (v) => updateCourse(index, { tuition: v.replace(/\D/g, '') }), { section: 'courses', key: `${rowPath}.tuition`, inputMode: 'numeric', placeholder: '120000' })}
                  {text('Eligibility', course.eligibility, (v) => updateCourse(index, { eligibility: v }), { section: 'courses', key: `${rowPath}.eligibility`, placeholder: '10+2 PCM, min 60%' })}
                  {text('Entrance exam', course.exam, (v) => updateCourse(index, { exam: v }), { section: 'courses', key: `${rowPath}.exam`, placeholder: 'JEE Main' })}
                </div>
                <div className="mt-3 flex justify-end">
                  <Btn type="button" variant="ghost" className="!text-xs" onClick={() => removeCourse(index)}>Remove row</Btn>
                </div>
              </div>
            );
          })}
          {form.courses.length === 0 ? (
            <p className="text-sm text-lumina-muted-foreground">No courses yet. The college can add them from its Courses card after creation.</p>
          ) : null}
          <Btn type="button" variant="outline" onClick={addCourse} disabled={taxonomyLoading}>
            <I.Plus size={14} className="mr-1 inline" /> Add course
          </Btn>
        </div>
      </Section>

      <Section id="admission" title="Admission process" description="Eligibility, documents, fees, dates and the selection process." open={open.admission} onToggle={() => setOpen((prev) => ({ ...prev, admission: !prev.admission }))} missingCount={missingCount('admission')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('Eligibility', form.admission.eligibility, (v) => setSection('admission', 'eligibility', v), { section: 'admission', key: 'eligibility', required: true })}
          {text('Entrance exam', form.admission.entrance_exam, (v) => setSection('admission', 'entrance_exam', v), { section: 'admission', key: 'entrance_exam' })}
          {text('Merit criteria', form.admission.merit_criteria, (v) => setSection('admission', 'merit_criteria', v), { section: 'admission', key: 'merit_criteria' })}
          {text('Cutoff', form.admission.cutoff, (v) => setSection('admission', 'cutoff', v), { section: 'admission', key: 'cutoff' })}
          {text('Counselling', form.admission.counselling, (v) => setSection('admission', 'counselling', v), { section: 'admission', key: 'counselling' })}
          {text('Required documents', form.admission.required_documents, (v) => setSection('admission', 'required_documents', v), { section: 'admission', key: 'required_documents', required: true })}
          {text('Application fee (₹, max 750)', form.admission.application_fee, (v) => setSection('admission', 'application_fee', v.replace(/[^\d.]/g, '')), { section: 'admission', key: 'application_fee', inputMode: 'decimal' })}
          {text('Admission fee (₹, max 10,000)', form.admission.admission_fee, (v) => setSection('admission', 'admission_fee', v.replace(/[^\d.]/g, '')), { section: 'admission', key: 'admission_fee', required: true, inputMode: 'decimal' })}
          {text('Selection process', form.admission.selection_process, (v) => setSection('admission', 'selection_process', v), { section: 'admission', key: 'selection_process' })}
          {text('Interview', form.admission.interview, (v) => setSection('admission', 'interview', v), { section: 'admission', key: 'interview' })}
          {text('Deadline', form.admission.deadline, (v) => setSection('admission', 'deadline', v), { section: 'admission', key: 'deadline', type: 'date' })}
          {text('Cancellation window (days)', form.admission.admission_cancellation_days, (v) => setSection('admission', 'admission_cancellation_days', v.replace(/\D/g, '')), { section: 'admission', key: 'admission_cancellation_days', inputMode: 'numeric' })}
        </div>
        <div className="mt-3">
          {text('Refund / cancellation policy', form.admission.refund_cancellation, (v) => setSection('admission', 'refund_cancellation', v), { section: 'admission', key: 'refund_cancellation' })}
        </div>
      </Section>

      <Section id="placement" title="Placement" description="Placement rate, packages, recruiters and training offered." open={open.placement} onToggle={() => setOpen((prev) => ({ ...prev, placement: !prev.placement }))} missingCount={missingCount('placement')}>
        <div className="grid gap-3 sm:grid-cols-3">
          {text('Placement %', form.placement.percentage, (v) => setSection('placement', 'percentage', v), { section: 'placement', key: 'percentage', required: true, inputMode: 'decimal' })}
          {text('Average package (₹)', form.placement.avg_package, (v) => setSection('placement', 'avg_package', v), { section: 'placement', key: 'avg_package', required: true, inputMode: 'decimal' })}
          {text('Median package (₹)', form.placement.median_package, (v) => setSection('placement', 'median_package', v), { section: 'placement', key: 'median_package', inputMode: 'decimal' })}
          {text('Highest package (₹)', form.placement.highest_package, (v) => setSection('placement', 'highest_package', v), { section: 'placement', key: 'highest_package', inputMode: 'decimal' })}
          {text('Lowest package (₹)', form.placement.lowest_package, (v) => setSection('placement', 'lowest_package', v), { section: 'placement', key: 'lowest_package', inputMode: 'decimal' })}
          {text('Students placed', form.placement.students_placed, (v) => setSection('placement', 'students_placed', v.replace(/\D/g, '')), { section: 'placement', key: 'students_placed', inputMode: 'numeric' })}
          {text('Placement year', form.placement.year, (v) => setSection('placement', 'year', v), { section: 'placement', key: 'year' })}
        </div>
        <div className="mt-3">
          {text('Recruiters (comma separated)', form.placement.recruiters, (v) => setSection('placement', 'recruiters', v), { section: 'placement', key: 'recruiters' })}
        </div>
        <p className="mt-3 text-xs font-semibold text-lumina-foreground">Placement training offered</p>
        <div className="mt-2 flex flex-wrap gap-3">
          {TRAINING_FLAGS.map(([key, label]) => (
            <Check key={key} label={label} checked={form.placement[key] === true} onChange={(value) => setSection('placement', key, value)} />
          ))}
        </div>
      </Section>

      <Section id="startup" title="Startup & career support" description="Incubation, innovation and career-development services." open={open.startup} onToggle={() => setOpen((prev) => ({ ...prev, startup: !prev.startup }))} missingCount={missingCount('startup')}>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-bold text-lumina-foreground">Startup support</p>
            <Field label="Startup & innovation support">
              <TSelect value={form.startup.available} onChange={(event) => setSection('startup', 'available', event.target.value)}>
                <option value="not_provided">Information Not Provided</option>
                <option value="available">Available</option>
                <option value="not_available">Not Available</option>
              </TSelect>
            </Field>
            {form.startup.available === 'available' ? (
              <div className="mt-3 flex flex-wrap gap-3">
                {STARTUP_KEYS.map(([key, label]) => (
                  <Check key={key} label={label} checked={form.startup[key] === true} onChange={(value) => setSection('startup', key, value)} />
                ))}
              </div>
            ) : null}
          </div>
          <div>
            <p className="mb-2 text-sm font-bold text-lumina-foreground">Career support</p>
            <div className="flex flex-wrap gap-3">
              {CAREER_KEYS.map(([key, label]) => (
                <Check key={key} label={label} checked={form.career[key] === true} onChange={(value) => setSection('career', key, value)} />
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section id="infrastructure" title="Infrastructure" description="Campus area, buildings, classrooms, labs and facilities." open={open.infrastructure} onToggle={() => setOpen((prev) => ({ ...prev, infrastructure: !prev.infrastructure }))} missingCount={missingCount('infrastructure')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('Campus area', form.infrastructure.campus_area, (v) => setSection('infrastructure', 'campus_area', v), { section: 'infrastructure', key: 'campus_area', required: true, placeholder: 'e.g. 25 acres' })}
          {text('Buildings', form.infrastructure.buildings, (v) => setSection('infrastructure', 'buildings', v.replace(/\D/g, '')), { section: 'infrastructure', key: 'buildings', inputMode: 'numeric' })}
          {text('Classrooms', form.infrastructure.classrooms, (v) => setSection('infrastructure', 'classrooms', v.replace(/\D/g, '')), { section: 'infrastructure', key: 'classrooms', inputMode: 'numeric' })}
          {text('Labs', form.infrastructure.labs, (v) => setSection('infrastructure', 'labs', v.replace(/\D/g, '')), { section: 'infrastructure', key: 'labs', inputMode: 'numeric' })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          {INFRA_FLAGS.map(([key, label]) => (
            <Check key={key} label={label} checked={form.infrastructure[key] === true} onChange={(value) => setSection('infrastructure', key, value)} />
          ))}
        </div>
      </Section>

      <Section id="hostel" title="Hostel & food" description="Accommodation, amenities, mess options and the weekly menu." open={open.hostel} onToggle={() => setOpen((prev) => ({ ...prev, hostel: !prev.hostel }))} missingCount={missingCount('hostel')}>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-sm font-bold text-lumina-foreground">Hostel</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Boys hostel available">
                <TSelect value={form.hostel.boys_available ? 'yes' : 'no'} onChange={(event) => setSection('hostel', 'boys_available', event.target.value === 'yes')}>
                  <option value="no">No</option><option value="yes">Yes</option>
                </TSelect>
              </Field>
              <Field label="Girls hostel available">
                <TSelect value={form.hostel.girls_available ? 'yes' : 'no'} onChange={(event) => setSection('hostel', 'girls_available', event.target.value === 'yes')}>
                  <option value="no">No</option><option value="yes">Yes</option>
                </TSelect>
              </Field>
              {text('Boys capacity', form.hostel.boys_capacity, (v) => setSection('hostel', 'boys_capacity', v.replace(/\D/g, '')), { section: 'hostel', key: 'boys_capacity', inputMode: 'numeric' })}
              {text('Girls capacity', form.hostel.girls_capacity, (v) => setSection('hostel', 'girls_capacity', v.replace(/\D/g, '')), { section: 'hostel', key: 'girls_capacity', inputMode: 'numeric' })}
              {text('Hostel fee (₹/yr)', form.hostel.fee, (v) => setSection('hostel', 'fee', v), { section: 'hostel', key: 'fee', inputMode: 'decimal' })}
              {text('Security deposit (₹)', form.hostel.deposit, (v) => setSection('hostel', 'deposit', v), { section: 'hostel', key: 'deposit', inputMode: 'decimal' })}
              {text('Mess fee (₹)', form.hostel.mess_fee, (v) => setSection('hostel', 'mess_fee', v), { section: 'hostel', key: 'mess_fee', inputMode: 'decimal' })}
              {text('Curfew', form.hostel.curfew, (v) => setSection('hostel', 'curfew', v), { section: 'hostel', key: 'curfew' })}
              {text('Visitor rules', form.hostel.visitor_rules, (v) => setSection('hostel', 'visitor_rules', v), { section: 'hostel', key: 'visitor_rules' })}
              {text('Distance from academic block', form.hostel.distance_from_academic, (v) => setSection('hostel', 'distance_from_academic', v), { section: 'hostel', key: 'distance_from_academic' })}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold text-lumina-foreground">Boys room types</p>
                <div className="flex flex-wrap gap-3">
                  {ROOM_TYPES.map((room) => (
                    <Check key={room} label={room} checked={form.hostel.boys_room_types.includes(room)} onChange={() => toggleArray('hostel', 'boys_room_types', room)} />
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-lumina-foreground">Girls room types</p>
                <div className="flex flex-wrap gap-3">
                  {ROOM_TYPES.map((room) => (
                    <Check key={room} label={room} checked={form.hostel.girls_room_types.includes(room)} onChange={() => toggleArray('hostel', 'girls_room_types', room)} />
                  ))}
                </div>
              </div>
            </div>
            <p className="text-xs font-semibold text-lumina-foreground">Amenities</p>
            <div className="flex flex-wrap gap-3">
              {HOSTEL_AMENITIES.map((amenity) => (
                <Check key={amenity} label={amenity} checked={form.hostel.amenities.includes(amenity)} onChange={() => toggleArray('hostel', 'amenities', amenity)} />
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-bold text-lumina-foreground">Food & mess</p>
            <p className="text-xs font-semibold text-lumina-foreground">Food options</p>
            <div className="flex flex-wrap gap-3">
              {FOOD_OPTIONS.map((option) => (
                <Check key={option} label={option} checked={form.food.options.includes(option)} onChange={() => toggleFoodOption(option)} />
              ))}
            </div>
            <p className="text-xs font-semibold text-lumina-foreground">Weekly menu (only filled days are saved)</p>
            <div className="space-y-2">
              {COURSE_DAYS.map((day) => (
                <div key={day} className="rounded-2xl border border-lumina-border p-3">
                  <p className="mb-2 text-xs font-bold text-lumina-foreground">{day}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {FOOD_MEALS.map((meal) => {
                      const row = form.food.menu[day] ?? ({ breakfast: '', lunch: '', snacks: '', dinner: '' } as MealRow);
                      return (
                        <Field key={meal} label={meal.charAt(0).toUpperCase() + meal.slice(1)}>
                          <TInput value={row[meal]} onChange={(event) => setMeal(day, meal, event.target.value)} placeholder="—" />
                        </Field>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section id="scholarships" title="Scholarships" description="Merit, government, sports and other scholarship schemes." open={open.scholarships} onToggle={() => setOpen((prev) => ({ ...prev, scholarships: !prev.scholarships }))} missingCount={missingCount('scholarships')}>
        <Field label="Scholarship schemes and eligibility" error={err('scholarships', 'scholarships')}>
          <textarea
            value={form.scholarships}
            onChange={(event) => set('scholarships', event.target.value)}
            onBlur={() => mark(path('scholarships', 'scholarships'))}
            rows={6}
            maxLength={4000}
            placeholder="Describe merit, government, sports and other scholarship schemes…"
            className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
          />
        </Field>
        <div className="mt-1 flex justify-end">
          <span className="text-[11px] text-lumina-muted-foreground">{form.scholarships.length}/4000</span>
        </div>
      </Section>

      <Section id="hero" title="Hero & gallery" description="Logo, cover and campus photos. Uploaded after the college is created." open={open.hero} onToggle={() => setOpen((prev) => ({ ...prev, hero: !prev.hero }))} missingCount={missingCount('hero')}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="College logo" error={validation.errors['hero.logo']} hint="JPG, PNG, WEBP or SVG · max 2 MB · square artwork recommended.">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/svg+xml"
              onChange={(event) => set('logoFile', event.target.files?.[0] ?? null)}
              className="block w-full text-sm text-lumina-muted-foreground file:mr-3 file:min-h-[44px] file:rounded-xl file:border-0 file:bg-lumina-muted file:px-4 file:text-sm file:font-semibold file:text-lumina-foreground"
            />
          </Field>
          <Field label="Cover photo" error={validation.errors['hero.cover']} hint="JPG, PNG or WEBP · max 5 MB · 16:9 recommended.">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => set('coverFile', event.target.files?.[0] ?? null)}
              className="block w-full text-sm text-lumina-muted-foreground file:mr-3 file:min-h-[44px] file:rounded-xl file:border-0 file:bg-lumina-muted file:px-4 file:text-sm file:font-semibold file:text-lumina-foreground"
            />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Gallery photos" error={validation.errors['hero.gallery']} hint="Up to 20 · JPG, PNG or WEBP · max 5 MB each.">
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => set('galleryFiles', Array.from(event.target.files ?? []).slice(0, 20))}
              className="block w-full text-sm text-lumina-muted-foreground file:mr-3 file:min-h-[44px] file:rounded-xl file:border-0 file:bg-lumina-muted file:px-4 file:text-sm file:font-semibold file:text-lumina-foreground"
            />
          </Field>
          {form.galleryFiles.length > 0 ? <p className="mt-1 text-xs text-lumina-muted-foreground">{form.galleryFiles.length} photo(s) selected</p> : null}
        </div>
      </Section>
      </StepPane>

      <StudentCard className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold text-lumina-foreground">Create the college account</p>
          <p className="mt-1 text-xs text-lumina-muted-foreground">
            Login uses the official email + emailed OTP. A one-time password is shown after creation as a fallback. The profile stays out of student search until it is complete and approved.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn
            type="button"
            variant="outline"
            disabled={create.isPending}
            onClick={() => { void create.discard(); onCancel(); }}
          >
            Cancel
          </Btn>
          {!wizard || step === WIZARD_STEPS.length - 1 ? (
            <Btn type="submit" tone="trust" disabled={!validation.valid || create.isPending}>
              {create.isPending ? 'Creating college…' : 'Create college'}
            </Btn>
          ) : (
            <Btn type="button" tone="trust" onClick={() => setStep(step + 1)}>Next step</Btn>
          )}
        </div>
      </StudentCard>
    </form>
  );
}
