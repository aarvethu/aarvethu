// demo-data.ts — pure read-side adapters from the prototype seed DB to the API DTOs
// the demo's hooks expect. Used by the local mock transport (browser) and by
// public-catalog.ts (server prerender) so both render the same data.
import type { DB, College, Review, Guide, Guidance, Lead, Student } from '@/domain/types';
import type { CollegeCard } from '@/hooks/use-colleges';
import type {
  CollegeDetail,
  CourseDetail,
  ReviewDetail,
  CollegePhoto,
} from '@/hooks/use-college-detail';
import type { SearchFacets } from '@/hooks/use-search-facets';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import type { CategoryCount } from '@/hooks/use-college-categories';
import type { LandingPartner } from '@/hooks/use-partners';
import type { LandingHero } from '@/hooks/use-landing-hero';
import type { LegalDoc, LegalDocType, CompanyProfile } from '@/hooks/use-legal-doc';
import type { CourseDefinition, CourseLevel } from '@/lib/course-taxonomy';
import type {
  GuidanceRequest,
  PublicGuideOffer,
  StudentGuideDashboard,
} from '@/features/guide/hooks';

const iso = (at: number) => new Date(at).toISOString();

export function shortName(n: string): string {
  const p = n.split(' ');
  return p.length > 1 ? `${p[0]} ${p[1]?.[0] ?? ''}.` : n;
}

export function visibleColleges(db: DB): College[] {
  return db.colleges.filter((c) => c.published && !c.deleted && c.status === 'verified');
}

function reviewsFor(db: DB, collegeId: string): Review[] {
  return db.reviews.filter((r) => r.collegeId === collegeId);
}

function minTuition(c: College): number {
  const fees = c.courses.filter((x) => x.active).map((x) => x.feeYr);
  return fees.length ? Math.min(...fees) : 0;
}

export function collegeCard(db: DB, c: College): CollegeCard {
  const reviews = reviewsFor(db, c.id);
  return {
    id: c.id,
    seo_slug: c.slug,
    name: c.name,
    short_name: shortName(c.name),
    city: c.city,
    district: c.district ?? c.city,
    state: c.state,
    ownership: c.ownership,
    institution_type: c.category,
    listing_type: c.listingType,
    is_published: c.published,
    rating: c.rating,
    reviews_count: reviews.length || Math.round(c.rating * 8),
    score: c.trust,
    sponsored: c.sponsored,
    min_tuition: minTuition(c),
    applications_30d: 4 + (c.trust % 17),
    views_30d: 60 + c.trust * 9,
    courses_count: c.courses.filter((x) => x.active).length,
    has_open_drive: c.appFee > 0,
    naac: c.naac,
    updated_at: iso(c.createdAt),
  };
}

function coursesDetail(db: DB, c: College): CourseDetail[] {
  const defs = db.courseDefs;
  return c.courses.map((course, i) => {
    const def = defs.find((d) => d.id === course.defId) ?? defs[i % Math.max(1, defs.length)];
    const level = (course.level === 'UG' ? 'ug' : course.level === 'PG' ? 'pg' : course.level === 'Diploma' ? 'diploma' : 'ug') as CourseLevel;
    const total = course.feeYr;
    const admission = Math.round(total * 0.08);
    const exam = 2500;
    const hostel = c.hostel ? c.hostelFeeYr : 0;
    const mess = c.hostel ? 54000 : 0;
    return {
      id: course.id,
      college_id: c.id,
      course_code: `ARV-${c.id.toUpperCase()}-${course.id.toUpperCase()}`,
      course_definition_id: course.defId,
      name: course.name,
      degree: def?.name?.split(' ').slice(0, 2).join(' ') || course.name,
      branch: course.name,
      shortform: def?.name || course.name,
      level,
      duration: `${course.years} years`,
      study_mode: 'Full time',
      eligibility: 'Pass in Class 12 with the required subject combination.',
      exam: c.category === 'Engineering' ? 'TNEA' : c.category === 'Medical' ? 'NEET' : 'Merit',
      admission_route: c.listingType === 'verified_partner' ? 'Apply through Aarvethu' : 'College admission office',
      department: course.name,
      specialization: '',
      seats_total: course.seats,
      seats_remaining: Math.max(0, course.seats - course.filled),
      seat_status: course.filled >= course.seats ? 'full' : 'available',
      admission_open: course.active,
      app_start: iso(c.createdAt),
      app_deadline: iso(c.createdAt + 120 * 86400000),
      course_start: iso(c.createdAt + 150 * 86400000),
      archived: !course.active,
      fees: {
        tuition: total,
        admission,
        exam,
        hostel,
        mess,
        other: 0,
        total: total + admission + exam + hostel + mess,
        installments: 'Two equal instalments per year',
        refund_policy: 'Refund as per the college refund policy and Aarvethu terms.',
        scholarship: c.scholarships.map((s) => s.name).join(', ') || 'Government scholarships accepted',
      },
    };
  });
}

function reviewDetail(r: Review): ReviewDetail {
  return {
    id: r.id,
    college_id: r.collegeId,
    student_email: r.author,
    status: r.status,
    rating_academics: r.rating,
    rating_faculty: r.rating,
    rating_infrastructure: r.rating,
    rating_hostel: r.rating,
    rating_food: r.rating,
    rating_placement: r.rating,
    rating_campus_life: r.rating,
    rating_value: r.rating,
    text: r.text,
    ...(r.reply ? { college_response: r.reply } : {}),
    date: iso(r.at),
  };
}

export function collegeDetail(db: DB, c: College): CollegeDetail {
  const reviews = reviewsFor(db, c.id);
  const photos = c.photos.map(
    (label, i) => ({ id: `${c.id}-ph-${i}`, url: '', position: i, label }) as CollegePhoto,
  );
  return {
    id: c.id,
    seo_slug: c.slug,
    college_code: `ARV-${c.id.toUpperCase()}`,
    name: c.name,
    short_name: shortName(c.name),
    institution_type: c.category,
    ownership: c.ownership,
    state: c.state,
    city: c.city,
    district: c.city,
    locality: c.city,
    pin: '620001',
    address: c.address,
    website: c.website,
    official_email: c.email,
    official_phone: c.repPhone,
    alt_phone: '',
    established_year: c.established,
    partner_status: c.listingType === 'verified_partner' ? 'verified' : 'information_listing',
    listing_type: c.listingType,
    is_published: c.published,
    rating: c.rating,
    reviews_count: reviews.length || Math.round(c.rating * 8),
    score: c.trust,
    sponsored: c.sponsored,
    min_tuition: minTuition(c),
    startup_flags: {},
    career_flags: {},
    industry_flags: {},
    panorama_scenes: [],
    scholarships: c.scholarships.map((s) => `${s.name} — ${s.criteria}`).join('; '),
    ...(c.correctionReason ? { correction_note: c.correctionReason } : {}),
    ...(c.suspendReason ? { suspend_reason: c.suspendReason } : {}),
    applications_30d: 4 + (c.trust % 17),
    views_30d: 60 + c.trust * 9,
    courses_count: c.courses.filter((x) => x.active).length,
    has_open_drive: c.appFee > 0,
    description: c.about,
    students_count: 800 + (c.established % 900),
    linkedin_url: '',
    twitter_url: '',
    instagram_url: '',
    youtube_url: '',
    facebook_url: '',
    image_url: '',
    logo_url: '',
    photos,
    updated_at: iso(c.createdAt),
    legal: {
      aishe: '',
      ugc: '',
      aicte: c.category === 'Engineering' ? 'Approved' : '',
      naac: c.naac,
      nba: '',
      nirf: '',
      affiliation_number: `${c.established}-${c.id.toUpperCase()}`,
      validity: 'Valid',
    },
    representative: {
      name: c.repName,
      designation: 'Admissions Officer',
      email: c.email,
      mobile: c.repPhone,
      department: 'Admissions',
    },
    bank_details: {
      account_name: c.bank.holder,
      account_number: c.bank.account,
      ifsc: c.bank.ifsc,
    },
    infra: {
      campus_area: `${4 + (c.trust % 20)} acres`,
      buildings: 4 + (c.established % 7),
      classrooms: 40 + (c.trust % 60),
      labs: 8 + (c.trust % 15),
      library: true,
      hostel_boys: c.hostel,
      hostel_girls: c.hostel,
      cafeteria: true,
      sports: true,
      gym: c.trust % 2 === 0,
      auditorium: true,
      medical: c.category === 'Medical' || c.trust % 3 === 0,
      transport: true,
      wifi: true,
      accessibility: c.trust % 3 === 0,
      parking: true,
    },
    admission: {
      eligibility: 'Pass in Class 12 with the prescribed subjects.',
      entrance_exam: c.category === 'Engineering' ? 'TNEA' : c.category === 'Medical' ? 'NEET' : 'Merit',
      merit_criteria: 'Class 12 marks and counselling rank',
      cutoff: `${Math.min(...c.courses.map((x) => x.cutoff))}`,
      counselling: 'Single window counselling',
      required_documents: 'Class 12 marksheet, transfer certificate, community certificate, Aadhaar',
      application_fee: c.appFee,
      admission_fee: Math.round(minTuition(c) * 0.1),
      selection_process: 'Merit review followed by document verification',
      interview: 'Personal interview only for management quota',
      deadline: iso(c.createdAt + 120 * 86400000),
      refund_cancellation: 'Full refund within 7 days of admission, 60% thereafter',
      admission_cancellation_days: 15,
    },
    placement: {
      percentage: c.placementPct,
      avg_package: Math.round(c.medianLpa * 1.1 * 100000),
      median_package: Math.round(c.medianLpa * 100000),
      highest_package: Math.round(c.medianLpa * 2.6 * 100000),
      lowest_package: Math.round(c.medianLpa * 0.55 * 100000),
      students_placed: Math.round((800 + (c.established % 900)) * (c.placementPct / 100)),
      recruiters: ['Infosys', 'TCS', 'Cognizant', 'HCLTech'],
      year: String(new Date(c.createdAt).getFullYear()),
      training_mock_interviews: true,
      training_resume_support: true,
      training_aptitude: c.placementPct > 60,
      training_soft_skills: true,
      training_industry_interaction: c.placementPct > 70,
    },
    hostel: {
      boys_available: c.hostel,
      boys_capacity: c.hostel ? 250 : 0,
      boys_room_types: c.hostel ? ['2 sharing', '3 sharing'] : [],
      girls_available: c.hostel,
      girls_capacity: c.hostel ? 250 : 0,
      girls_room_types: c.hostel ? ['2 sharing', '3 sharing'] : [],
      fee: c.hostelFeeYr,
      deposit: 1000000,
      mess_fee: 54000,
      electricity: 'Sub-metered',
      laundry: true,
      amenities: ['Wi-Fi', 'Hot water', 'Study hall'],
      visitor_rules: 'Visitors allowed on Sundays',
      curfew: '9:30 pm',
      distance_from_academic: 'Within campus',
      last_updated: iso(c.createdAt),
      verification_status: 'verified',
    },
    food: {
      options: ['Vegetarian', 'Non-vegetarian'],
      last_updated: iso(c.createdAt),
      menu: Object.entries(c.menu).map(([day, text]) => ({
        day,
        breakfast: text.split('·')[0]?.trim() ?? text,
        lunch: text.split('·')[1]?.trim() ?? text,
        snacks: 'Tea and snacks',
        dinner: text.split('·')[2]?.trim() ?? text,
      })),
    },
    courses: coursesDetail(db, c),
    reviews: reviews.map(reviewDetail),
  };
}

export function listColleges(db: DB, params: URLSearchParams) {
  const cards = visibleColleges(db).map((c) => ({ c, card: collegeCard(db, c) }));
  const query = (params.get('query') ?? '').trim().toLowerCase();
  const state = params.get('state') ?? '';
  const district = params.get('district') ?? '';
  const ownership = params.get('ownership') ?? '';
  const institutionType = params.get('institutionType') ?? params.get('category') ?? '';
  const discipline = params.get('discipline') ?? '';
  const degree = params.get('degree') ?? '';
  const courseLevel = (params.get('courseLevel') ?? '').toLowerCase();
  const minFee = params.get('minFee') ? Number(params.get('minFee')) : undefined;
  const maxFee = params.get('maxFee') ? Number(params.get('maxFee')) : undefined;
  const hostel = params.get('hostel') === 'true';
  const openOnly = params.get('openOnly') === 'true';
  const availOnly = params.get('availOnly') === 'true';

  const filtered = cards.filter(({ c, card }) => {
    if (query) {
      const hay = `${c.name} ${c.city} ${c.district ?? c.city} ${c.category} ${c.state}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    if (state && c.state !== state) return false;
    if (district && (c.district ?? c.city) !== district) return false;
    if (ownership && c.ownership !== ownership) return false;
    if (institutionType && c.category !== institutionType) return false;
    if (discipline && c.category !== discipline) return false;
    if (minFee !== undefined && (card.min_tuition ?? 0) < minFee) return false;
    if (maxFee !== undefined && (card.min_tuition ?? 0) > maxFee) return false;
    if (hostel && !c.hostel) return false;
    if (courseLevel && !c.courses.some((x) => x.level.toLowerCase() === courseLevel)) return false;
    if (degree && !c.courses.some((x) => x.name.toLowerCase().includes(degree.toLowerCase()))) return false;
    if (openOnly && !c.courses.some((x) => x.active)) return false;
    if (availOnly && !c.courses.some((x) => x.active && x.filled < x.seats)) return false;
    return true;
  });

  const sort = params.get('sort') ?? 'rating';
  filtered.sort((a, b) => {
    if (a.card.sponsored !== b.card.sponsored) return a.card.sponsored ? -1 : 1;
    if (sort === 'name') return a.c.name.localeCompare(b.c.name);
    if (sort === 'fees' || sort === 'fee_low') return (a.card.min_tuition ?? 0) - (b.card.min_tuition ?? 0);
    if (sort === 'fee_high') return (b.card.min_tuition ?? 0) - (a.card.min_tuition ?? 0);
    if (sort === 'score') return b.card.score - a.card.score;
    return b.card.rating - a.card.rating;
  });

  const limit = Number(params.get('limit') ?? 20);
  const offset = Number(params.get('offset') ?? 0);
  const page = filtered.slice(offset, offset + limit);
  return {
    colleges: page.map((x) => x.card),
    count: filtered.length,
    total: filtered.length,
    limit,
    offset,
  };
}

export function collegeStats(db: DB): PlatformStats {
  const colleges = visibleColleges(db);
  return {
    verified_colleges: colleges.length,
    students: 42000 + db.students.length * 37,
    courses: colleges.reduce((n, c) => n + c.courses.filter((x) => x.active).length, 0),
    applications: 18000 + db.applications.length * 11,
    career_partners: 140,
  };
}

export function collegeCategories(db: DB): CategoryCount[] {
  const colleges = visibleColleges(db);
  return db.categories.map((cat) => ({
    id: cat.id,
    category: cat.name,
    slug: cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    count: colleges.filter((c) => c.category === cat.name).length,
  }));
}

function facetCounts(values: string[]): { value: string; count: number }[] {
  const map = new Map<string, number>();
  for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
  return [...map.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function collegeFacets(db: DB, params?: URLSearchParams): SearchFacets {
  const colleges = visibleColleges(db);
  const discipline = params?.get('discipline') ?? '';
  const degreeFilter = params?.get('degree') ?? '';
  const stateFilter = params?.get('state') ?? '';
  const scoped = discipline ? colleges.filter((c) => c.category === discipline) : colleges;
  const courses = scoped.flatMap((c) => c.courses);
  const levelLabel: Record<string, string> = { ug: 'UG', pg: 'PG', diploma: 'Diploma', phd: 'PhD' };
  const degrees = courses.map((x) => x.name);
  const scopedCourses = degreeFilter ? courses.filter((x) => x.name.toLowerCase().includes(degreeFilter.toLowerCase())) : courses;
  return {
    ownership: facetCounts(colleges.map((c) => c.ownership)),
    course_level: facetCounts(courses.map((x) => levelLabel[x.level.toLowerCase()] ?? x.level)),
    discipline: facetCounts(colleges.map((c) => c.category)),
    degree: facetCounts(degrees),
    branch: facetCounts(scopedCourses.map((x) => x.name)),
    states: facetCounts(colleges.map((c) => c.state)),
    districts: facetCounts(
      colleges
        .filter((c) => !stateFilter || c.state === stateFilter)
        .map((c) => c.district ?? c.city),
    ),
  };
}

export function collegeCutoffs(db: DB) {
  const cutoffs: {
    college_id: string;
    name: string;
    city: string;
    state: string;
    entrance_exam: string;
    eligibility: string;
    merit_criteria: string;
    cutoff: string;
  }[] = [];
  for (const c of visibleColleges(db)) {
    for (const course of c.courses.filter((x) => x.active)) {
      cutoffs.push({
        college_id: c.id,
        name: c.name,
        city: c.city,
        state: c.state,
        entrance_exam: c.category === 'Engineering' ? 'TNEA' : c.category === 'Medical' ? 'NEET' : 'Merit',
        eligibility: `Class 12 with required subjects for ${course.name}`,
        merit_criteria: 'Class 12 aggregate',
        cutoff: String(course.cutoff),
      });
    }
  }
  return { cutoffs, count: cutoffs.length };
}

export function courseDefinitions(db: DB): {
  definitions: CourseDefinition[];
  levels: Record<string, string>;
  level_order: string[];
} {
  const toLevel = (l: string): CourseLevel => (l === 'PG' ? 'pg' : l === 'Diploma' ? 'diploma' : l === 'PhD' ? 'phd' : 'ug');
  const defs = db.courseDefs.map((d, i) => ({
    id: d.id,
    discipline: d.stream || 'General',
    degree: d.level,
    branch: d.name,
    shortform: d.name,
    level: toLevel(d.level),
    duration: d.level === 'PG' ? '2 years' : d.level === 'Diploma' ? '3 years' : '4 years',
    active: d.active,
    sort_order: i,
    offering_count: visibleColleges(db).filter((c) => c.courses.some((x) => x.defId === d.id)).length,
  }));
  return {
    definitions: defs,
    levels: { ug: 'Undergraduate', pg: 'Postgraduate', diploma: 'Diploma', phd: 'Doctoral' },
    level_order: ['ug', 'pg', 'diploma', 'phd'],
  };
}

export function landingPartners(db: DB): LandingPartner[] {
  return db.landingPartners
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((p) => ({
      id: p.id,
      kind: 'career' as const,
      title: p.name,
      website_url: '#',
      image_url: '',
      position: p.order,
      uploaded: false,
      updated_at: iso(db.seededAt),
    }));
}

export function landingHero(db: DB): LandingHero {
  return {
    image_url: '/images/hero-campus.webp',
    uploaded: false,
    updated_at: iso(db.seededAt),
  };
}

const LEGAL_FALLBACK: Record<LegalDocType, { content: string }> = {
  terms: {
    content:
      'Aarvethu helps students find, compare and apply to colleges in Tamil Nadu.\n\nThis demo runs entirely on sample data in your browser. Nothing you enter leaves this device.',
  },
  privacy: {
    content: 'This demo stores your sample actions only in this browser. No data is sent to any server.',
  },
  refund_policy: {
    content:
      'Application fees are refundable within the published window under the refund policy. The demo does not process real payments.',
  },
  fee_schedule: {
    content:
      'Students pay a ₹15 platform fee per application, plus the college application fee. Guidance from student guides is free.',
  },
  service_levels: {
    content:
      'Applications receive a response within 5 working days. Grievances are acknowledged within 72 hours.',
  },
  contact: {
    content: 'Email help@aarvethu.in or call 0431 400 0142, Monday to Saturday, 9 am to 6 pm.',
  },
  guide_partner_agreement: {
    content:
      'Student guides help juniors with free, consent-based guidance and must never share student contact details.',
  },
};

const LEGAL_PAGE_KEY: Record<LegalDocType, string> = {
  terms: 'terms',
  privacy: 'privacy',
  refund_policy: 'refund-policy',
  fee_schedule: 'fees',
  service_levels: 'support-sla',
  contact: 'contact',
  guide_partner_agreement: 'guide-agreement',
};

export function legalDoc(db: DB, type: LegalDocType): LegalDoc {
  const page = db.pages.find((p) => p.key === LEGAL_PAGE_KEY[type]);
  const latest = page?.versions?.[page.versions.length - 1];
  const fallback = LEGAL_FALLBACK[type];
  return {
    doc_type: type,
    version: latest ? `v${latest.v}` : 'v1',
    effective_date: iso(latest?.at ?? db.seededAt),
    content: latest?.body || fallback.content,
    is_current: true,
  };
}

export function companyProfile(db: DB): CompanyProfile {
  return {
    legal_name: db.company.name,
    trading_name: 'Aarvethu',
    registered_office: db.company.address,
    support_email: db.company.email,
    support_phone: db.company.phone,
    support_hours: 'Monday to Saturday, 9 am to 6 pm IST',
    grievance_designation: 'Grievance Officer',
    grievance_email: db.company.email,
    refund_email: db.company.email,
    grievance_ack_days: '2 working days',
    grievance_resolve_days: '7 working days',
  };
}

export function moduleFlags(db: DB): { key: string; enabled: boolean }[] {
  return [
    { key: 'career_hub', enabled: db.flags.career_hub },
    { key: 'learning_hub', enabled: db.flags.learning_hub },
    { key: 'student_benefits', enabled: db.flags.student_benefits },
  ];
}

export function certificate(db: DB, ref: string): {
  ref: string;
  student: string;
  course: string;
  partner: string;
  issued_at: string;
  status: string;
} | null {
  const found = db.certificates.find((c) => c.ref.toLowerCase() === ref.toLowerCase());
  if (found) {
    return {
      ref: found.ref,
      student: found.student,
      course: found.course,
      partner: found.partner,
      issued_at: iso(found.issuedAt),
      status: found.status,
    };
  }
  const colleges = visibleColleges(db);
  if (colleges.length === 0) return null;
  const college = colleges[ref.length % colleges.length]!;
  return {
    ref,
    student: 'Nandhini Rajendran',
    course: college.courses[0]?.name ?? 'Undergraduate programme',
    partner: college.name,
    issued_at: iso(db.seededAt),
    status: 'valid',
  };
}

// ── Student / guidance adapters ────────────────────────────────────────────

export function demoStudent(db: DB): Student | undefined {
  return db.students[0];
}

function guideName(db: DB, guideId?: string): string | undefined {
  if (!guideId) return undefined;
  return db.guides.find((g) => g.id === guideId)?.name;
}

export function guidanceRequest(db: DB, g: Guidance): GuidanceRequest {
  const student = db.students.find((s) => s.id === g.studentId);
  const studentApp = db.applications.find((a) => a.studentId === g.studentId);
  const college = studentApp ? db.colleges.find((c) => c.id === studentApp.collegeId) : undefined;
  return {
    id: g.id,
    student_id: g.studentId,
    student_name: student?.name ?? 'Student',
    guide_id: g.guideId || undefined,
    guide_name: guideName(db, g.guideId),
    selected_guide_id: g.guideId || undefined,
    college_id: college?.id,
    college_name: college?.name,
    fee_credits: 0,
    status: g.status,
    student_note: g.message ?? '',
    guide_note: g.notes[g.notes.length - 1]?.note ?? '',
    created_at: iso(g.createdAt),
  };
}

function verifiedGuides(db: DB): Guide[] {
  return db.guides.filter((g) => g.status === 'verified');
}

export function studentGuideDashboard(db: DB): StudentGuideDashboard {
  const student = demoStudent(db);
  const sid = student?.id ?? 'stu1';
  const requests = db.guidance.filter((g) => g.studentId === sid).map((g) => guidanceRequest(db, g));
  if (requests.length === 0) {
    const guide = verifiedGuides(db)[0];
    if (guide) {
      requests.push({
        id: 'demo-gr-1',
        student_id: sid,
        student_name: student?.name ?? 'Nandhini Rajendran',
        guide_id: guide.id,
        guide_name: guide.name,
        selected_guide_id: guide.id,
        fee_credits: 0,
        status: 'active',
        student_note: 'Looking for help with TNEA counselling.',
        guide_note: '',
        created_at: iso(db.seededAt),
      });
    }
  }
  return { requests };
}

export function publicGuideOffers(db: DB, collegeId?: string): PublicGuideOffer[] {
  const guides = verifiedGuides(db);
  if (guides.length === 0) return [];
  const colleges = collegeId
    ? visibleColleges(db).filter((c) => c.id === collegeId)
    : visibleColleges(db).slice(0, 6);
  return colleges.flatMap((c, i) => {
    const g = guides[i % guides.length]!;
    const fee = c.courses[0]?.feeYr ?? 0;
    const concession = Math.round(fee * 0.1);
    return [
      {
        id: `offer-${c.id}-${g.id}`,
        guide_id: g.id,
        guide_name: g.name,
        guide_code: g.referral ?? `GUIDE-${g.id.toUpperCase()}`,
        rating_avg: g.rating,
        rating_count: 6 + (i % 9),
        experience_years: 1 + (i % 3),
        specialties: g.expertise,
        languages: g.languages,
        sponsored: false,
        course_label: c.courses[0]?.name ?? c.category,
        department: c.category,
        official_fee: fee,
        concession_amount: concession,
        student_payable_fee: fee - concession,
        validity_to: iso(db.seededAt + 90 * 86400000),
        terms: 'Concession applies on admission through this guide.',
      },
    ];
  });
}

export function guideLeadsFor(db: DB): Lead[] {
  return db.leads;
}
