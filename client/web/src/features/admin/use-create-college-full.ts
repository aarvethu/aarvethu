// features/admin/use-create-college-full.ts — one-click full college creation.
//
// The UX is one form, but the data model still needs a college_id before media,
// courses (FK) and every section row can be written. This hook hides that
// dependency inside one submit (user-directed 2026-10-20e):
//
//   1. POST /admin/colleges            → draft + linked login + credentials
//   2. PATCH  /admin/colleges/{id}/profile       (basic + location)
//   3. PUT    /admin/colleges/{id}/categories
//   4. PATCH  legal, representative, bank, infra, admission, placement,
//            hostel, food, startup, career
//   5. PATCH  scholarships
//   6. POST   courses × N
//   7. PUT    food-menu/{day} × touched days
//   8. POST   media/logo, media/image, media/photos (only selected files)
//
// Every write uses the SAME admin-scoped endpoint and payload the shipped
// per-card editor uses, so validation, audit rows, auth, rate limits and the
// completion rules stay server-owned (AGENTS §3.4/§3.5). No new endpoint, no
// migration, no fat transaction.
//
// A flush failure keeps the draft and records which steps already succeeded, so
// pressing Create again finishes the same college instead of provisioning a
// second login. This matters because DELETE is a soft delete and the login email
// is uniquely constrained forever: auto-rolling back would permanently burn the
// official email the admin just entered. Cancel is the explicit discard action.
// The error is tagged with the section that failed so the form can point at it.

'use client';

import { useCallback, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { CollegeCredentials } from './hooks';
import {
  COURSE_DAYS,
  type CreateFullInput,
} from './college-create-full-validation';

export interface CollegeCreateFlushError extends Error {
  section: string;
  field?: string;
  original: unknown;
}

function flushError(section: string, original: unknown, field?: string): CollegeCreateFlushError {
  const message = original instanceof Error ? original.message : 'Could not save this section.';
  const error = new Error(message) as CollegeCreateFlushError;
  error.name = 'CollegeCreateFlushError';
  error.section = section;
  error.field = field;
  error.original = original;
  return error;
}

// parseServerFieldError maps the server's field-level 400 copy
// ("missing required field: legal.aishe") onto a section + key. Anything else
// keeps the section the orchestrator was writing when it failed.
export function parseServerFieldError(message: string, section: string): { section: string; field?: string } {
  const match = /missing required field:\s*([a-z_]+)\.([A-Za-z0-9_]+)/i.exec(message);
  if (match) return { section: match[1] === 'infra' ? 'infrastructure' : match[1], field: match[2] };
  // Provisioning has a handful of deterministic identity failures; point each
  // at the field the admin must change rather than only showing the banner.
  if (/already registered/i.test(message)) return { section: 'basic', field: 'official_email' };
  if (/official email/i.test(message)) return { section: 'basic', field: 'official_email' };
  if (/institution name/i.test(message)) return { section: 'basic', field: 'name' };
  if (/ownership/i.test(message)) return { section: 'basic', field: 'ownership' };
  if (/categor/i.test(message)) return { section: 'categories', field: 'category_ids' };
  if (/representative name/i.test(message)) return { section: 'representative', field: 'name' };
  if (/state and city/i.test(message)) return { section: 'location', field: 'state' };
  return { section };
}

function num(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function clean(value: string): string {
  return value.trim();
}

function identityPayload(form: CreateFullInput) {
  return {
    name: clean(form.name),
    short_name: clean(form.short_name),
    category_ids: form.category_ids,
    ownership: form.ownership,
    state: clean(form.state),
    city: clean(form.city),
    district: clean(form.district),
    locality: clean(form.locality),
    pin: clean(form.pin),
    address: clean(form.address),
    website: clean(form.website),
    official_email: clean(form.official_email).toLowerCase(),
    official_phone: clean(form.official_phone),
    alt_phone: clean(form.alt_phone),
    established_year: form.established_year ? Number(form.established_year) : undefined,
    rep_name: clean(form.rep_name),
    rep_designation: clean(form.rep_designation),
    rep_email: clean(form.rep_email) || undefined,
    rep_mobile: clean(form.rep_mobile) || undefined,
    listing_type: form.listing_type,
    source_provenance: clean(form.source_provenance) || undefined,
    last_checked_at: form.last_checked_at || undefined,
    publish: form.publish,
  };
}

function profilePayload(form: CreateFullInput) {
  return {
    name: clean(form.name),
    short_name: clean(form.short_name),
    established_year: form.established_year ? Number(form.established_year) : null,
    website: clean(form.website),
    official_email: clean(form.official_email).toLowerCase(),
    official_phone: clean(form.official_phone),
    alt_phone: clean(form.alt_phone),
    students_count: num(form.students_count),
    description: clean(form.description),
    linkedin_url: clean(form.linkedin_url),
    twitter_url: clean(form.twitter_url),
    instagram_url: clean(form.instagram_url),
    youtube_url: clean(form.youtube_url),
    facebook_url: clean(form.facebook_url),
    state: clean(form.state),
    district: clean(form.district),
    city: clean(form.city),
    locality: clean(form.locality),
    pin: clean(form.pin),
    address: clean(form.address),
  };
}

function hostelPayload(form: CreateFullInput) {
  const { hostel } = form;
  return {
    boys_available: hostel.boys_available,
    boys_capacity: num(hostel.boys_capacity),
    boys_room_types: hostel.boys_room_types,
    girls_available: hostel.girls_available,
    girls_capacity: num(hostel.girls_capacity),
    girls_room_types: hostel.girls_room_types,
    fee: num(hostel.fee),
    deposit: num(hostel.deposit),
    mess_fee: num(hostel.mess_fee),
    curfew: clean(hostel.curfew),
    visitor_rules: clean(hostel.visitor_rules),
    distance_from_academic: clean(hostel.distance_from_academic),
    amenities: hostel.amenities,
  };
}

interface CreateDraft {
  id: string;
  credentials: CollegeCredentials;
  email: string;
  done: Set<string>;
}

export function useCreateCollegeFull() {
  const qc = useQueryClient();
  const draftRef = useRef<CreateDraft | null>(null);

  const discard = useCallback(async () => {
    const draft = draftRef.current;
    if (!draft) return;
    draftRef.current = null;
    try {
      await api(`/admin/colleges/${draft.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: 'One-click college create cancelled by admin' }),
      });
    } catch {
      // The draft is still visible in the list and can be deleted there.
    }
    qc.invalidateQueries({ queryKey: ['admin-colleges'] });
  }, [qc]);

  const mutation = useMutation<CollegeCredentials, CollegeCreateFlushError, CreateFullInput>({
    mutationFn: async (form) => {
      const email = clean(form.official_email).toLowerCase();
      let draft = draftRef.current;
      if (draft && draft.email !== email) {
        throw flushError(
          'basic',
          new Error('Cancel this draft before changing the official email, then create again.'),
          'official_email',
        );
      }

      if (!draft) {
        let credentials: CollegeCredentials;
        try {
          credentials = await api<CollegeCredentials>('/admin/colleges', {
            method: 'POST',
            body: JSON.stringify(identityPayload(form)),
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          const parsed = parseServerFieldError(message, 'basic');
          throw flushError(parsed.section, error, parsed.field);
        }
        draft = { id: credentials.college_id, credentials, email, done: new Set() };
        draftRef.current = draft;
      }

      const id = draft.id;
      const done = draft.done;

      const attempt = async (section: string, run: () => Promise<unknown>) => {
        try {
          await run();
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          const parsed = parseServerFieldError(message, section);
          throw flushError(parsed.section, error, parsed.field);
        }
      };
      // Sections, food-menu days and logo/cover are upserts, so re-running them
      // on retry also saves edits made after the first failure. Courses and
      // gallery photos are appends, so their keys are marked only after the
      // write succeeds and skipped on the retry.
      const sync = (section: string, run: () => Promise<unknown>) => attempt(section, run);
      const once = async (key: string, section: string, run: () => Promise<unknown>) => {
        if (done.has(key)) return;
        await attempt(section, run);
        done.add(key);
      };

      await sync('basic', () => api(`/admin/colleges/${id}/profile`, {
        method: 'PATCH',
        body: JSON.stringify(profilePayload(form)),
      }));
      await sync('categories', () => api(`/admin/colleges/${id}/categories`, {
        method: 'PUT',
        body: JSON.stringify({ category_ids: form.category_ids }),
      }));

      await sync('legal', () => api(`/admin/colleges/${id}/legal`, {
        method: 'PATCH',
        body: JSON.stringify(form.legal),
      }));
      await sync('representative', () => api(`/admin/colleges/${id}/representative`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: clean(form.rep_name),
          designation: clean(form.rep_designation),
          email: clean(form.rep_email),
          mobile: clean(form.rep_mobile),
          department: clean(form.rep_department),
        }),
      }));
      await sync('bank', () => api(`/admin/colleges/${id}/bank`, {
        method: 'PATCH',
        body: JSON.stringify({
          account_name: clean(form.bank.account_name),
          account_number: clean(form.bank.account_number),
          ifsc: clean(form.bank.ifsc).toUpperCase(),
        }),
      }));

      const infra = form.infrastructure;
      await sync('infrastructure', () => api(`/admin/colleges/${id}/infra`, {
        method: 'PATCH',
        body: JSON.stringify({
          campus_area: clean(infra.campus_area),
          buildings: num(infra.buildings),
          classrooms: num(infra.classrooms),
          labs: num(infra.labs),
          library: infra.library,
          wifi: infra.wifi,
          hostel_boys: infra.hostel_boys,
          hostel_girls: infra.hostel_girls,
          cafeteria: infra.cafeteria,
          sports: infra.sports,
          gym: infra.gym,
          auditorium: infra.auditorium,
          medical: infra.medical,
          transport: infra.transport,
          accessibility: infra.accessibility,
          parking: infra.parking,
        }),
      }));

      const admission = form.admission;
      await sync('admission', () => api(`/admin/colleges/${id}/admission`, {
        method: 'PATCH',
        body: JSON.stringify({
          eligibility: clean(admission.eligibility),
          entrance_exam: clean(admission.entrance_exam),
          merit_criteria: clean(admission.merit_criteria),
          cutoff: clean(admission.cutoff),
          counselling: clean(admission.counselling),
          required_documents: clean(admission.required_documents),
          application_fee: num(admission.application_fee),
          admission_fee: num(admission.admission_fee),
          selection_process: clean(admission.selection_process),
          interview: clean(admission.interview),
          deadline: clean(admission.deadline) || null,
          refund_cancellation: clean(admission.refund_cancellation),
          admission_cancellation_days: num(admission.admission_cancellation_days),
        }),
      }));

      const placement = form.placement;
      await sync('placement', () => api(`/admin/colleges/${id}/placement`, {
        method: 'PATCH',
        body: JSON.stringify({
          percentage: num(placement.percentage),
          avg_package: num(placement.avg_package),
          median_package: num(placement.median_package),
          highest_package: num(placement.highest_package),
          lowest_package: num(placement.lowest_package),
          students_placed: num(placement.students_placed),
          year: clean(placement.year),
          recruiters: placement.recruiters.split(',').map((value) => value.trim()).filter(Boolean),
          training_mock_interviews: placement.training_mock_interviews,
          training_resume_support: placement.training_resume_support,
          training_aptitude: placement.training_aptitude,
          training_soft_skills: placement.training_soft_skills,
          training_industry_interaction: placement.training_industry_interaction,
        }),
      }));

      await sync('hostel', () => api(`/admin/colleges/${id}/hostel`, {
        method: 'PATCH',
        body: JSON.stringify(hostelPayload(form)),
      }));
      await sync('food', () => api(`/admin/colleges/${id}/food`, {
        method: 'PATCH',
        body: JSON.stringify({ options: form.food.options }),
      }));
      await sync('startup', () => api(`/admin/colleges/${id}/startup`, {
        method: 'PATCH',
        body: JSON.stringify(form.startup),
      }));
      await sync('career', () => api(`/admin/colleges/${id}/career`, {
        method: 'PATCH',
        body: JSON.stringify(form.career),
      }));
      await sync('scholarships', () => api(`/admin/colleges/${id}/scholarships`, {
        method: 'PATCH',
        body: JSON.stringify({ scholarships: form.scholarships }),
      }));

      for (const course of form.courses) {
        if (!course.course_definition_id) continue;
        await once(`course:${course.key}`, 'courses', () => api(`/admin/colleges/${id}/courses`, {
          method: 'POST',
          body: JSON.stringify({
            course_definition_id: course.course_definition_id,
            seats_total: num(course.seats_total) ?? 0,
            tuition: num(course.tuition) ?? 0,
            eligibility: clean(course.eligibility),
            exam: clean(course.exam),
          }),
        }));
      }

      for (const day of COURSE_DAYS) {
        const meals = form.food.menu[day];
        if (!meals || Object.values(meals).every((value) => !value.trim())) continue;
        await sync('food', () => api(`/admin/colleges/${id}/food-menu/${day}`, {
          method: 'PUT',
          body: JSON.stringify({
            breakfast: meals.breakfast.trim(),
            lunch: meals.lunch.trim(),
            snacks: meals.snacks.trim(),
            dinner: meals.dinner.trim(),
          }),
        }));
      }

      if (form.logoFile) {
        const body = new FormData();
        body.append('file', form.logoFile);
        await sync('hero', () => api(`/admin/colleges/${id}/media/logo`, { method: 'POST', body }));
      }
      if (form.coverFile) {
        const body = new FormData();
        body.append('file', form.coverFile);
        await sync('hero', () => api(`/admin/colleges/${id}/media/image`, { method: 'POST', body }));
      }
      for (const file of form.galleryFiles.slice(0, 20)) {
        const body = new FormData();
        body.append('file', file);
        await once(`media:photo:${file.name}:${file.size}:${file.lastModified}`, 'hero', () => api(`/admin/colleges/${id}/media/photos`, { method: 'POST', body }));
      }

      return draft.credentials;
    },
    onSuccess: () => {
      draftRef.current = null;
      qc.invalidateQueries({ queryKey: ['admin-colleges'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      qc.invalidateQueries({ queryKey: ['college-categories'] });
    },
    onError: () => {
      // The draft is intentionally kept for retry; refresh the list so it is
      // visible if the admin leaves the form instead of cancelling.
      qc.invalidateQueries({ queryKey: ['admin-colleges'] });
    },
  });

  return { ...mutation, discard };
}
