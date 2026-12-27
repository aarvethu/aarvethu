"use client";
// mock-api.ts — in-browser API for the standalone demo. Every api() call is
// answered here from the seeded prototype store (src/data/seed via zustand),
// so the demo never touches a network backend.
import { produce } from 'immer';
import { actor, tx, useStore } from '@/services/local/store';
import { matchNilaQuestion } from '@/lib/nila-matcher';
import { seed } from '@/data/seed';
import type { DB, Review, Guidance } from '@/domain/types';
import * as demo from '@/lib/demo-data';

let serverDb: DB | null = null;
function getDb(): DB {
  if (typeof window === 'undefined') {
    if (!serverDb) serverDb = seed(Date.now(), 'busy');
    return serverDb;
  }
  return useStore.getState().db;
}

function mutate(fn: (d: DB) => void): void {
  if (typeof window === 'undefined') return;
  useStore.setState((s) => ({ db: produce(s.db, fn) }));
}

const iso = (at: number) => new Date(at).toISOString();

function json(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fail(status: number, code: string, message: string): Response {
  return json({ error: message, code, message }, status);
}

function ok(extra: Record<string, unknown> = {}): Response {
  return json({ status: 'ok', ...extra });
}

function readBody(options?: RequestInit): Record<string, unknown> {
  const raw = options?.body;
  if (typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function visibleCollege(db: DB, key: string) {
  const decoded = decodeURIComponent(key);
  return db.colleges.find((c) => c.id === decoded || c.slug === decoded);
}

export async function mockFetch(path: string, options?: RequestInit): Promise<Response> {
  const method = (options?.method || 'GET').toUpperCase();
  const [rawPath, rawQuery = ''] = path.split('?');
  const p = rawPath.replace(/^\/api/, '') || '/';
  const params = new URLSearchParams(rawQuery);
  const db = getDb();
  const body = readBody(options);

  // ── Catalog ────────────────────────────────────────────────────────────
  if (p === '/colleges' && method === 'GET') return json(demo.listColleges(db, params));
  if (p === '/colleges/stats' && method === 'GET') return json({ stats: demo.collegeStats(db) });
  if (p === '/colleges/categories' && method === 'GET') return json({ categories: demo.collegeCategories(db) });
  if (p === '/colleges/facets' && method === 'GET') return json({ facets: demo.collegeFacets(db, params) });
  if (p === '/colleges/cutoffs' && method === 'GET') return json(demo.collegeCutoffs(db));
  if (p === '/course-definitions' && method === 'GET') return json(demo.courseDefinitions(db));
  if (p === '/partners' && method === 'GET') return json({ partners: demo.landingPartners(db) });
  if (p === '/landing/hero' && method === 'GET') return json({ hero: demo.landingHero(db) });
  if (p === '/landing/guide-request' && method === 'POST') {
    return json({ id: `gr-${Date.now().toString(36)}`, created: true });
  }
  if (p === '/legal/company-profile' && method === 'GET') return json(demo.companyProfile(db));
  if (p === '/legal/terms' && method === 'GET') {
    const type = (params.get('type') ?? 'terms') as Parameters<typeof demo.legalDoc>[1];
    return json(demo.legalDoc(db, type));
  }
  if (p === '/modules' && method === 'GET') return json({ modules: demo.moduleFlags(db) });
  {
    const m = p.match(/^\/verify\/certificate\/(.+)$/);
    if (m && method === 'GET') {
      const cert = demo.certificate(db, decodeURIComponent(m[1]!));
      return cert ? json(cert) : fail(404, 'NOT_FOUND', 'Certificate not found.');
    }
  }
  {
    const m = p.match(/^\/colleges\/([^/]+)\/reviews$/);
    if (m) {
      const college = visibleCollege(db, m[1]!);
      if (!college) return fail(404, 'NOT_FOUND', 'College not found.');
      if (method === 'POST') {
        const rating = Math.max(1, Math.min(5, Number(body.rating ?? 4)));
        const review: Review = {
          id: `rev-${Date.now().toString(36)}`,
          collegeId: college.id,
          author: 'Nandhini Rajendran',
          rating,
          text: String(body.text ?? ''),
          status: 'visible',
          at: Date.now(),
        };
        mutate((d) => {
          d.reviews.unshift(review);
        });
        return json({
          id: review.id,
          college_id: college.id,
          student_email: review.author,
          status: review.status,
          rating_academics: rating,
          rating_faculty: rating,
          rating_infrastructure: rating,
          rating_hostel: rating,
          rating_food: rating,
          rating_placement: rating,
          rating_campus_life: rating,
          rating_value: rating,
          text: review.text,
          date: iso(review.at),
        }, 201);
      }
      const collegeReviews = db.reviews.filter((r) => r.collegeId === college.id);
      return json({ reviews: collegeReviews, count: collegeReviews.length });
    }
  }
  {
    const m = p.match(/^\/colleges\/([^/]+)$/);
    if (m && method === 'GET') {
      const college = visibleCollege(db, m[1]!);
      if (!college) return fail(404, 'NOT_FOUND', 'College not found.');
      return json({ college: demo.collegeDetail(db, college) });
    }
  }

  // ── Student profile & lists ────────────────────────────────────────────
  if (p === '/student/profile' && method === 'GET') {
    const s = demo.demoStudent(db);
    if (!s) return fail(404, 'NOT_FOUND', 'Profile not found.');
    return json({
      profile: {
        user_id: s.id,
        personal: { full_name: s.name, email: s.email, mobile: s.mobile, dob: s.dob, gender: s.gender, category: s.category, city: s.city, state: 'Tamil Nadu', language: s.language },
        academic: { twelfth: `${s.pct}%`, stream: s.stream, school: s.school },
        preferences: { cities: s.prefCities, interest_course: s.prefCourses[0] ?? '', budget: String(s.budget), states: ['Tamil Nadu'] },
        personal_updated_at: iso(s.joinedAt),
      },
      saved_colleges: s.saved,
      compare_list: s.compare,
    });
  }
  {
    const m = p.match(/^\/student\/profile\/(personal|academic|preferences)$/);
    if (m && (method === 'PATCH' || method === 'PUT')) {
      mutate((d) => {
        const s = d.students[0];
        if (!s) return;
        if (body.full_name && typeof body.full_name === 'string') s.name = body.full_name;
        if (body.mobile && typeof body.mobile === 'string') s.mobile = body.mobile;
        if (body.city && typeof body.city === 'string') s.city = body.city;
        if (body.twelfth && typeof body.twelfth === 'string') s.pct = Number(String(body.twelfth).replace(/[^0-9.]/g, '')) || s.pct;
        if (Array.isArray(body.cities)) s.prefCities = body.cities.filter((x): x is string => typeof x === 'string');
        if (body.interest_course && typeof body.interest_course === 'string') s.prefCourses = [body.interest_course];
        if (body.budget && typeof body.budget === 'string') s.budget = Number(body.budget) || s.budget;
      });
      return ok();
    }
  }
  if (p === '/student/important-dates' && method === 'GET') {
    const base = Date.now();
    const important_dates = [
      { id: 'id-1', title: 'TNEA random number publication', category: 'Counselling', due_date: iso(base + 6 * 86400000), sort_order: 1 },
      { id: 'id-2', title: 'TNEA choice filling starts', category: 'Counselling', due_date: iso(base + 14 * 86400000), sort_order: 2 },
      { id: 'id-3', title: 'NEET UG counselling registration', category: 'Entrance', due_date: iso(base + 21 * 86400000), sort_order: 3 },
      { id: 'id-4', title: 'College admission fee deadline', category: 'Admission', due_date: iso(base + 30 * 86400000), sort_order: 4 },
    ];
    return json({ important_dates, count: important_dates.length });
  }
  if (p === '/student/saved-colleges' && method === 'POST') {
    const id = String(body.college_id ?? '');
    mutate((d) => {
      const s = d.students[0];
      if (s && id && !s.saved.includes(id)) s.saved.push(id);
    });
    return ok();
  }
  {
    const m = p.match(/^\/student\/saved-colleges\/(.+)$/);
    if (m && method === 'DELETE') {
      const id = decodeURIComponent(m[1]!);
      mutate((d) => {
        const s = d.students[0];
        if (s) s.saved = s.saved.filter((x) => x !== id);
      });
      return json(undefined, 204);
    }
  }
  if (p === '/student/compare-list' && method === 'POST') {
    const id = String(body.college_id ?? '');
    mutate((d) => {
      const s = d.students[0];
      if (s && id && !s.compare.includes(id) && s.compare.length < 5) s.compare.push(id);
    });
    return ok();
  }
  {
    const m = p.match(/^\/student\/compare-list\/(.+)$/);
    if (m && method === 'DELETE') {
      const id = decodeURIComponent(m[1]!);
      mutate((d) => {
        const s = d.students[0];
        if (s) s.compare = s.compare.filter((x) => x !== id);
      });
      return json(undefined, 204);
    }
  }

  // ── Academic grievances ────────────────────────────────────────────────
  if (p === '/student/academic-grievances') {
    const rows = db.grievances.map((g) => ({
      id: g.id,
      college_id: g.collegeId,
      subject: (g as unknown as { subject?: string }).subject ?? g.category,
      body: g.description,
      status: g.status,
      has_attachment: false,
      resolution_note: (g as unknown as { resolution?: string }).resolution ?? '',
      created_at: iso(g.createdAt ?? db.seededAt),
      updated_at: iso(g.createdAt ?? db.seededAt),
      resolved_at: '',
    }));
    if (method === 'GET') return json({ items: rows });
    if (method === 'POST') {
      const id = `ARV-GRV-${900 + db.grievances.length}`;
      mutate((d) => {
        d.grievances.unshift({
          id,
          studentId: d.students[0]?.id ?? 'stu1',
          appId: d.applications[0]?.id ?? '',
          collegeId: d.applications[0]?.collegeId ?? d.colleges[0]?.id ?? 'col1',
          category: String(body.subject ?? 'General'),
          description: String(body.body ?? body.description ?? ''),
          sensitive: false,
          status: 'open',
          replies: [],
          createdAt: Date.now(),
          slaDueAt: Date.now() + 72 * 3600000,
        } as unknown as DB['grievances'][number]);
      });
      return json({ id, status: 'open' }, 201);
    }
  }
  {
    const m = p.match(/^\/student\/academic-grievances\/([^/]+)\/(attachment|attachment-url|escalation-preview|escalate|reopen)$/);
    if (m) {
      const id = decodeURIComponent(m[1]!);
      const action = m[2]!;
      if (action === 'attachment-url') {
        return json({ url: '/images/hero-campus.webp' });
      }
      if (action === 'attachment') return ok();
      if (action === 'escalation-preview') {
        return json({
          allowed: true,
          guidance: 'Aarvethu will share your grievance summary with the selected authority and keep you updated.',
        });
      }
      if (action === 'escalate') {
        mutate((d) => {
          const g = d.grievances.find((x) => x.id === id);
          if (g) g.status = 'escalated';
        });
        return json({ id });
      }
      if (action === 'reopen') {
        mutate((d) => {
          const g = d.grievances.find((x) => x.id === id);
          if (g) g.status = 'open';
        });
        return json({ id, status: 'open' });
      }
    }
  }

  // ── Guidance (free, consent-based) ─────────────────────────────────────
  if (p === '/student/guide' && method === 'GET') return json(demo.studentGuideDashboard(db));
  if (p === '/student/guide-requests' && method === 'GET') {
    return json({ requests: demo.studentGuideDashboard(db).requests });
  }
  if (p === '/student/guide-requests' && method === 'POST') {
    const id = `gr-${Date.now().toString(36)}`;
    mutate((d) => {
      d.guidance.unshift({
        id,
        studentId: d.students[0]?.id ?? 'stu1',
        guideId: String(body.guide_id ?? ''),
        message: String(body.student_note ?? ''),
        status: 'requested',
        createdAt: Date.now(),
        notes: [],
      } as unknown as Guidance);
    });
    return json({ id, status: 'requested' }, 201);
  }
  {
    const m = p.match(/^\/student\/guide\/requests\/([^/]+)\/(cancel|switch)$/);
    if (m && method === 'POST') {
      const id = decodeURIComponent(m[1]!);
      mutate((d) => {
        const g = d.guidance.find((x) => x.id === id);
        if (g) g.status = m[2] === 'cancel' ? 'cancelled' : 'requested';
      });
      return ok();
    }
  }
  if (p === '/student/guide/wallet' && method === 'GET') {
    return json({ wallet: { balance: 0, reserved: 0, txns: [], holds: [] } });
  }
  if (p === '/student/consents/grant' || p === '/student/consents/revoke') {
    return ok();
  }
  {
    const m = p.match(/^\/student\/guides\/([^/]+)\/(review|verdict)$/);
    if (m && method === 'POST') return ok();
  }
  if (p === '/guide-offers' && method === 'GET') {
    return json({ offers: demo.publicGuideOffers(db, params.get('college_id') ?? undefined) });
  }
  if (p === '/guide/leads/events' && method === 'POST') return ok();

  // ── Engagement ─────────────────────────────────────────────────────────
  if (p === '/notifications' && method === 'GET') {
    const studentId = db.students[0]?.id ?? 'stu1';
    const notifications = db.notifications
      .filter((n) => n.toKind === 'student' && n.toId === studentId)
      .map((n) => ({
        id: n.id,
        user_email: 'nandhini.rajendran07@gmail.com',
        text: `${n.title} — ${n.body}`,
        read: n.read,
        created_at: iso(n.at),
      }));
    return json({ notifications, count: notifications.length });
  }
  if (p === '/notifications/unread' && method === 'GET') {
    const studentId = db.students[0]?.id ?? 'stu1';
    const unread = db.notifications.filter((n) => n.toKind === 'student' && n.toId === studentId && !n.read).length;
    return json({ unread });
  }
  if (p === '/notifications/read-all' && method === 'POST') {
    mutate((d) => {
      for (const n of d.notifications) if (n.toKind === 'student') n.read = true;
    });
    return json({ read: true });
  }
  if (p === '/chats' && method === 'GET') return json({ chats: [], count: 0 });
  if (/^\/chats\/[^/]+\/messages$/.test(p)) return json({ messages: [], count: 0 });

  // ── Admin ──────────────────────────────────────────────────────────────
  if (p === '/admin/partner-requests' && method === 'GET') {
    return json({ requests: [], count: 0 });
  }
  {
    const m = p.match(/^\/admin\/partner-requests\/([^/]+)$/);
    if (m && method === 'PATCH') return json({ request: { id: m[1], status: body.status ?? 'approved' }, message: 'Updated' });
  }
  if (p === '/admin/partners' && method === 'GET') return json({ partners: [], count: 0 });

  // ── Career hub (student) ───────────────────────────────────────────────
  if (p === '/student/career/opportunities' && method === 'GET') {
    return json({ opportunities: [] });
  }
  if (p === '/student/career/requests' && method === 'GET') {
    return json({ requests: [] });
  }
  if (/^\/student\/career\/opportunities\/[^/]+\/apply$/.test(p) && method === 'POST') {
    return json({ application_id: `app-${Date.now().toString(36)}`, message: 'Application submitted.' });
  }
  if (/^\/student\/career\/offers\/[^/]+\/respond$/.test(p) && method === 'POST') return ok();

  // ── NILA ───────────────────────────────────────────────────────────────
  if (p === '/student/nila/ask' && method === 'POST') {
    const question = String(body.question ?? '').trim();
    const result = matchNilaQuestion(question);
    if (result.matched) {
      return json({
        matched: true,
        answer: result.answer,
        related: [],
        queued_for_review: false,
        question,
        confidence: result.confidence,
        language: result.language,
        source: {
          id: result.entry.id,
          category: result.entry.category,
          suggested_tab: result.entry.suggestedTab,
          reference_url: result.entry.referenceUrl,
          route: result.entry.route,
        },
      });
    }
    return json({
      matched: false,
      answer: null,
      related: result.suggestions.map((s) => s.question),
      queued_for_review: false,
      question,
      confidence: result.confidence,
      suggestions: result.suggestions.map((s) => ({ id: s.id, question: s.question, question_tamil: s.questionTamil })),
    });
  }
  if (p === '/student/nila/unanswered' && method === 'GET') {
    const items = getDb().unanswered.map((u) => ({ id: u.id, question: u.q, status: u.status, language: u.lang, asked_at: u.at }));
    return json({ items });
  }
  if (/^\/student\/nila\/unanswered\/[^/]+\/request-human$/.test(p) && method === 'POST') {
    const me = actor();
    const query = String(body.question ?? body.q ?? '').trim();
    if (!query) return fail(400, 'QUESTION_REQUIRED', 'A question is required.');
    let reference = '';
    const ok = tx({ action: 'nila.handoff', entity: 'nila', id: me.id, silent: true }, (d) => {
      d.unanswered.unshift({ id: `nq-${++d.seq}`, studentId: me.id, q: query, at: Date.now(), status: 'queued', lang: 'English', human: true });
      reference = `ARV-TKT-${21000 + ++d.seq}`;
      d.tickets.unshift({
        id: reference, byKind: 'student', byId: me.id, byName: me.name, subject: query.slice(0, 70), body: query,
        category: 'Guidance', status: 'open', priority: 'normal', createdAt: Date.now(),
        slaDueAt: Date.now() + d.slaPolicy.ticketHours * 3_600_000, replies: [], source: 'nila',
      });
    });
    if (!ok) return fail(409, 'HANDOFF_FAILED', 'Could not send the question to Support.');
    return json({ id: Date.now(), reference });
  }

  // ── Government connect ─────────────────────────────────────────────────
  if (p === '/student/government-connect' && method === 'GET') {
    return json({
      links: [
        { reference: 'G01', label: 'TNEA official portal', url: 'https://www.tneaonline.org', purpose: 'Engineering admissions counselling' },
        { reference: 'G02', label: 'NEET UG information', url: 'https://nta.ac.in', purpose: 'Medical entrance exam' },
        { reference: 'G03', label: 'Tamil Nadu e-Sevai', url: 'https://e Sevai.tn.gov.in', purpose: 'Community and income certificates' },
      ],
    });
  }

  // ── Auth / OTP bridges (demo: always succeed locally) ──────────────────
  if (p === '/auth/email/verify/request' && method === 'POST') return json({ sent: true });
  if (p === '/auth/email/verify/confirm' && method === 'POST') {
    const email = String(body.email ?? 'student@example.com');
    return json({ verified: true, token: `demo-${Date.now().toString(36)}`, email });
  }
  if (p === '/auth/email/otp/request' && method === 'POST') return json({ sent: true });
  if (p === '/auth/email/otp/verify' && method === 'POST') return json({ verified: true });
  if (p === '/auth/email/check' && method === 'POST') return json({ exists: false });
  if (p === '/auth/me' && method === 'GET') return fail(401, 'UNAUTHORIZED', 'Not signed in.');
  if (p === '/auth/refresh' && method === 'POST') return fail(401, 'UNAUTHORIZED', 'Not signed in.');
  if (p === '/auth/logout' && method === 'POST') return ok();

  // ── Partner onboarding & invites ───────────────────────────────────────
  if (p === '/partner-requests' && method === 'POST') {
    return json({ id: `pr-${Date.now().toString(36)}`, created: true }, 201);
  }
  if (p === '/partner-applications' && method === 'POST') {
    return json({ application: { application_id: `pa-${Date.now().toString(36)}`, revision: 1, status: 'submitted' }, message: 'Application received.' }, 201);
  }
  if (p === '/partner-applications/resubmit' && method === 'POST') {
    return json({ application: { application_id: `pa-${Date.now().toString(36)}`, revision: 2, status: 'submitted' }, message: 'Application resubmitted.' });
  }
  if (p === '/partner-invites/redeem' && method === 'POST') {
    return json({ activation: { request_id: 'pr-demo', role: 'guide', email: String(body.email ?? 'demo@aarvethu.local') }, message: 'Activated.' });
  }
  if (p === '/partner-applications/status' && method === 'GET') {
    return json({ application: null, requests: [] });
  }

  // ── Safe generic fallbacks ─────────────────────────────────────────────
  if (method === 'GET') {
    if (/list$|s$/.test(p.split('/').pop() ?? '') && !/\/(stats|facets|categories|profile|hero|modules)$/.test(p)) {
      return json({ items: [], count: 0 });
    }
    return json({ status: 'ok' });
  }
  return ok();
}

export async function mockUpload<T>(path: string, _form: FormData): Promise<T> {
  if (path.includes('/guide/kyc/')) {
    return {
      document: {
        id: `kyc-${Date.now().toString(36)}`,
        doc_type: 'location_photo',
        status: 'uploaded',
        file_name: 'location-photo.jpg',
        uploaded_at: new Date().toISOString(),
      },
    } as T;
  }
  return { status: 'ok' } as T;
}
