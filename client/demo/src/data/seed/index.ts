// Seed data — all colleges, people and figures are fictional but shaped like real Tamil Nadu admissions data.
import type * as T from "@/domain/types";
import { DAY, HOUR, PLATFORM_FEE, refundAmount, refundExpiry, invoiceNo } from "@/domain/rules";
import { findAccount } from "@/data/accounts";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const FIRST = ["Aarthi", "Karthik", "Divya", "Praveen", "Nandhini", "Vignesh", "Keerthana", "Arun", "Swetha", "Harish", "Lakshmi", "Santhosh", "Priyanka", "Gokul", "Meena", "Dinesh", "Kavya", "Surya", "Anitha", "Naveen", "Revathi", "Mohammed", "Fathima", "Joseph", "Mary", "Bharath", "Yamini", "Sathish", "Pavithra", "Ramesh", "Deepika", "Ajith", "Sangeetha", "Manoj", "Janani", "Vimal", "Abinaya", "Senthil", "Gayathri", "Imran", "Ayesha", "Antony", "Shalini", "Raghul", "Madhumitha", "Logesh", "Subashini", "Tamilselvan", "Iniya", "Kathir"];
const LAST = ["Murugan", "Subramanian", "Rajendran", "Krishnan", "Natarajan", "Selvam", "Pandian", "Iyer", "Raman", "Chandrasekar", "Balasubramanian", "Arumugam", "Ganesan", "Venkatesh", "Sundaram", "Palanisamy", "Thangaraj", "Rahman", "Ibrahim", "Fernando", "Xavier", "Dhanapal", "Kumaravel", "Sivakumar", "Anbazhagan", "Elango", "Velmurugan", "Jayaraman", "Periyasamy", "Ramalingam"];
const CITIES = ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli", "Erode", "Vellore", "Thanjavur", "Dindigul", "Karur", "Namakkal"];
const PREFIX = ["Cauvery", "Vaigai", "Noyyal", "Marina", "Kurinji", "Thamirabarani", "Pothigai", "Nilgiri", "Sangam", "Kongu Malar", "Chola", "Pandya", "Pallava", "Mullai", "Neithal", "Palar", "Amaravathi", "Bhavani", "Thendral", "Vetri"];
const KIND: [string, string][] = [["Institute of Technology", "Engineering"], ["College of Engineering", "Engineering"], ["College of Arts and Science", "Arts & Science"], ["College of Commerce", "Commerce"], ["Medical College", "Medical"], ["School of Management", "Management"], ["College of Nursing", "Nursing"], ["Law College", "Law"], ["College for Women", "Arts & Science"], ["Polytechnic College", "Polytechnic"]];
const COURSES: Record<string, [string, string][]> = {
  Engineering: [["B.E. Computer Science and Engineering", "UG"], ["B.E. Electronics and Communication", "UG"], ["B.Tech Information Technology", "UG"], ["B.E. Mechanical Engineering", "UG"], ["B.Tech Artificial Intelligence and Data Science", "UG"], ["M.E. Structural Engineering", "PG"]],
  "Arts & Science": [["B.Sc. Computer Science", "UG"], ["B.A. English Literature", "UG"], ["B.Sc. Physics", "UG"], ["B.Sc. Visual Communication", "UG"], ["M.Sc. Mathematics", "PG"]],
  Commerce: [["B.Com. General", "UG"], ["B.Com. Accounting and Finance", "UG"], ["BBA", "UG"], ["M.Com.", "PG"]],
  Medical: [["MBBS", "UG"], ["B.Pharm", "UG"], ["B.Sc. Allied Health Sciences", "UG"]],
  Management: [["BBA", "UG"], ["MBA", "PG"], ["MBA Business Analytics", "PG"]],
  Nursing: [["B.Sc. Nursing", "UG"], ["GNM", "Diploma"]],
  Law: [["B.A. LL.B. (Hons)", "UG"], ["LL.B.", "UG"]],
  Polytechnic: [["Diploma in Mechanical Engineering", "Diploma"], ["Diploma in Computer Engineering", "Diploma"]],
};
export const CATEGORIES = Object.keys(COURSES);
const OWN = ["Private", "Government Aided", "Autonomous", "Government", "Deemed"];
export const PAGE_KEYS: [string, string][] = [["about", "About Aarvethu"], ["how-it-works", "How it works"], ["fees", "Fees"], ["refund-policy", "Refund policy"], ["membership", "Membership"], ["guide-agreement", "Guide agreement"], ["faqs", "FAQs"], ["support-sla", "Support promise"], ["contact", "Contact"], ["privacy", "Privacy policy"], ["terms", "Terms of use"], ["support", "Help centre"], ["careers", "Career Hub"], ["learning", "Learning Hub"], ["nila", "Meet NILA"]];
const PAGE_BODY: Record<string, string> = {
  about: "Aarvethu helps students in Tamil Nadu find, compare and apply to colleges with free guidance from verified student guides.\n\nWe list two kinds of colleges. Verified partners accept applications through Aarvethu. Information listings are catalogue entries we maintain ourselves, where a guide helps you with the college's own admission process.",
  "how-it-works": "1. Search and compare colleges by course, city and fees.\n2. Check your cutoff chances.\n3. Ask a verified guide — it is free.\n4. Apply to verified partner colleges and track every step.\n5. Accept your offer and pay the admission fee securely.",
  fees: "Students pay a ₹15 platform fee per application, plus the college's own application fee. Guidance is always free for students. Colleges and guides buy credits for leads and sponsored placement.",
  "refund-policy": "If you cancel after paying, 60% of the application fee is refunded. Admission-fee refunds are reviewed case by case. Requests must be raised within 30 days. If a payment is debited but not captured, it is refunded automatically.",
  membership: "Students admitted directly through an Aarvethu partner receive a free membership with campus benefits once the admission is confirmed.",
  "guide-agreement": "Guides agree to give honest, unpaid-by-student guidance, to contact only consented students, and to keep student data private. Version 3 applies from 1 June 2026.",
  faqs: "Is guidance free? Yes, always.\n\nWhy can't I apply to some colleges here? Information listings don't accept applications through Aarvethu; a guide will walk you through the college's own process.\n\nHow long do refunds take? 5–7 working days after approval.",
  "support-sla": "Tickets get a first response within 24 hours. Grievances are answered by the college within 72 hours, then escalated. Applications are reviewed by colleges within 5 working days.",
  contact: "Aarvethu Education Private Limited, 2nd Floor, Thillai Nagar Main Road, Tiruchirappalli 620018.\nhelp@aarvethu.in · 0431 400 0142 (Mon–Sat, 9am–7pm)",
  privacy: "We collect only what admissions need. Colleges see your student code, never your account ID, and your contact stays masked until a guarded reveal. You can revoke lead consent at any time; every change is recorded.",
  terms: "By using Aarvethu you agree to give accurate information, to use guidance in good faith and to our refund and privacy policies.",
  support: "Raise a ticket from your dashboard, ask NILA, or file an academic grievance against a college from your application.",
  careers: "Internships, jobs and competitions from career partners, opening in phases.",
  learning: "Short programmes with verifiable certificates from learning partners, opening in phases.",
  nila: "NILA answers common admission questions in Tamil and English from a reviewed knowledge base. When NILA doesn't know, a person from support takes over.",
};

export const DEMO_SEED_NOW = Date.UTC(2026, 5, 1);

export function seed(now: number, dataset: "busy" | "day1"): T.DB {
  const r = rng(20260601);
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const pick = <X,>(arr: readonly X[]): X => arr[Math.floor(r() * arr.length)] as X;
  const chance = (p: number) => r() < p;
  const ago = (maxDays: number, minDays = 0) => now - Math.floor((minDays + r() * (maxDays - minDays)) * DAY);
  const person = () => `${pick(FIRST)} ${pick(LAST)}`;
  const mobile = () => `${pick(["9", "8", "7", "6"])}${String(int(100000000, 999999999))}`;
  const busy = dataset === "busy";

  const courseDefs: T.CourseDef[] = [];
  for (const [stream, list] of Object.entries(COURSES)) for (const [name, level] of list) if (!courseDefs.some((d) => d.name === name)) courseDefs.push({ id: `cd${courseDefs.length + 1}`, name, level, stream, active: true });

  // Colleges
  const colleges: T.College[] = [];
  const used = new Set<string>();
  const nCol = busy ? 64 : 6;
  while (colleges.length < nCol) {
    const [kind, category] = pick(KIND); const pre = pick(PREFIX); const name = `${pre} ${kind}`;
    if (used.has(name)) continue; used.add(name);
    const i = colleges.length; const city = CITIES[i % CITIES.length] as string;
    const partner = i % 5 !== 3 && i % 7 !== 5;
    const statusPool: T.CollegeStatus[] = partner ? ["verified", "verified", "verified", "verified", "under_verification", "submitted", "correction_required", "draft", "suspended"] : ["verified", "verified", "verified", "draft"];
    const status: T.CollegeStatus = i < 8 ? "verified" : pick(statusPool);
    const slug = name.toLowerCase().replace(/[^a-z]+/g, "-") + "-" + city.toLowerCase().slice(0, 5);
    const list = COURSES[category] ?? [];
    const courses: T.Course[] = list.slice(0, int(2, list.length)).map(([cn, level], k) => {
      const seats = int(4, 18) * 10;
      return { id: `c${i}-${k}`, defId: courseDefs.find((d) => d.name === cn)?.id ?? "cd1", name: cn, level, feeYr: int(18, 190) * 100000, seats, filled: Math.floor(seats * (0.3 + r() * 0.65)), cutoff: int(120, 196), years: level === "PG" ? 2 : level === "Diploma" ? 3 : category === "Medical" ? 5 : category === "Engineering" ? 4 : 3, active: true, seatsVerifiedAt: ago(20) };
    });
    const domain = pre.toLowerCase().replace(/ /g, "") + (kind.includes("Technology") ? "tech" : "college") + ".ac.in";
    colleges.push({
      id: `col${i + 1}`, slug, name, city, state: "Tamil Nadu", ownership: pick(OWN), category, listingType: partner ? "verified_partner" : "information_listing",
      status, published: status === "verified" && !(i > 40 && chance(0.2)), established: int(1951, 2012), rating: Math.round((3.2 + r() * 1.7) * 10) / 10, trust: int(48, 96),
      naac: pick(["A++", "A+", "A", "B++", "B+"]), about: `${name} in ${city} offers ${category.toLowerCase()} programmes with ${pick(["a strong placement record", "an industry-linked curriculum", "a residential campus", "active research labs"])} and ${pick(["well-equipped laboratories", "a central library open till 9 pm", "bus routes across the district", "merit scholarships for first-generation learners"])}.`,
      appFee: partner ? int(2, 15) * 5000 : 0, courses, completion: partner ? int(34, 100) : int(40, 70), growthLevel: partner ? int(1, 4) : 0, credits: partner ? (i % 9 === 4 ? 0 : int(0, 40) * 50) : 0,
      email: `admissions@${domain}`, repName: person(), repPhone: mobile(), address: `${int(1, 240)}, ${pick(["Collector Office Road", "Bypass Road", "Avinashi Road", "Anna Salai", "KK Nagar Main Road", "Palani Road"])}, ${city}`, website: `https://www.${domain}`, affiliation: pick(["Anna University", "Bharathidasan University", "Bharathiar University", "Madurai Kamaraj University", "University of Madras"]),
      bank: { holder: name, account: `${int(1000, 9999)}${int(100000, 999999)}${int(10, 99)}`, ifsc: `${pick(["SBIN", "HDFC", "ICIC", "IOBA", "CNRB"])}0${int(100000, 999999)}` },
      ...(partner && i % 3 === 0 ? { brochure: { name: `${pre.replace(/ /g, "-")}-Prospectus-2026.pdf`, sizeKb: int(900, 4200), at: ago(60) } } : {}),
      hostel: chance(0.7), hostelFeeYr: int(45, 110) * 100000, placementPct: int(48, 96), medianLpa: Math.round((2.8 + r() * 5) * 10) / 10, photos: ["Main block", "Library", "Laboratory", "Hostel", "Sports ground", "Auditorium"].slice(0, int(2, 6)),
      scholarships: [{ name: "Merit scholarship", amount: int(10, 50) * 100000, criteria: "Class 12 above 90%" }, { name: "First graduate support", amount: 2500000, criteria: "First graduate in family" }].slice(0, int(0, 2)),
      menu: { Monday: "Idli, sambar · Rice, kootu · Chapati, kurma", Tuesday: "Pongal, vada · Sambar rice · Dosa", Wednesday: "Poori, masala · Curd rice · Parotta", Thursday: "Upma · Variety rice · Idiyappam", Friday: "Dosa · Fish curry or paneer · Chapati", Saturday: "Idli · Biryani · Kichadi", Sunday: "Poori · Chicken or gobi · Noodles" },
      ...(status === "correction_required" ? { correctionReason: pick(["Affiliation letter is unreadable — upload a clearer scan.", "Fee structure for B.E. CSE doesn't match the uploaded circular.", "Representative ID proof is missing."]) } : {}),
      ...(status === "suspended" ? { suspendReason: "Repeated unanswered grievances past the response window." } : {}),
      sponsored: partner && status === "verified" && i % 4 === 0, createdAt: ago(400, 30), createdBy: partner ? "Partner onboarding" : pick(["Support · Revathi S.", "Super Admin · Anand K."]),
      kyc: partner ? { status: status === "verified" ? "verified" : pick(["not_started", "submitted", "support_reviewed", "rejected"] as const), docs: [{ id: `kd${i}a`, type: "Affiliation letter", name: "affiliation-letter.pdf", sizeKb: int(200, 1800), status: status === "verified" ? "verified" : "uploaded", at: ago(90) }, { id: `kd${i}b`, type: "Trust registration", name: "trust-registration.pdf", sizeKb: int(200, 1800), status: status === "verified" ? "verified" : "uploaded", at: ago(90) }] } : { status: "not_started", docs: [] },
      ...(partner && i % 6 === 0 ? { contract: { commissionPct: 8, founding: true, settlement: "Weekly, Tuesdays", note: "Founding 100 terms — locked until March 2028." } } : {}),
      unlocked: [],
    });
  }
  // Predictable demo colleges
  const c0 = colleges[0] as T.College; c0.listingType = "verified_partner"; c0.status = "verified"; c0.published = true; c0.credits = 1250; c0.sponsored = true; c0.appFee = c0.appFee || 50000; c0.completion = 82; c0.growthLevel = 2; c0.kyc.status = "verified";
  const c3 = colleges[3] as T.College; c3.listingType = "information_listing"; c3.status = "verified"; c3.published = true; c3.appFee = 0;
  const partners = colleges.filter((c) => c.listingType === "verified_partner" && c.status === "verified");

  // Students
  const students: T.Student[] = [];
  const nStu = busy ? 248 : 1;
  const codes = new Set<number>();
  for (let i = 0; i < nStu; i++) {
    let code = int(10000, 99999); while (codes.has(code)) code = int(10000, 99999); codes.add(code);
    const name = person();
    students.push({
      id: `stu${i + 1}`, code: `ARV-STU-${code}`, name, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${int(1, 99)}@gmail.com`, mobile: mobile(), city: pick(CITIES),
      dob: `${int(2006, 2008)}-${String(int(1, 12)).padStart(2, "0")}-${String(int(1, 28)).padStart(2, "0")}`, gender: pick(["Female", "Male"]), category: pick(["BC", "MBC", "OC", "SC", "BCM", "ST"]),
      pct: Math.round((62 + r() * 36) * 10) / 10, stream: pick(["Maths–Biology", "Computer Science", "Commerce", "Pure Science", "Arts"]), school: `${pick(["Government Higher Secondary School", "SBOA Matriculation", "Vidya Vikas", "St. Mary's Higher Secondary School", "Kendriya Vidyalaya"])}, ${pick(CITIES)}`,
      status: i > 5 && chance(0.03) ? "suspended" : "active", joinedAt: ago(200), consents: { lead: i === 0 ? true : chance(0.7), guideAccess: i === 0 ? true : chance(0.5), updates: chance(0.6) },
      docs: i === 0 || chance(0.5) ? [{ id: `sd${i}a`, type: "Class 12 marksheet", name: "class12-marksheet.pdf", sizeKb: int(200, 900), status: pick(["uploaded", "verified", "verified", "rejected"] as const), at: ago(50), ...(chance(0.2) ? { reason: "Scan is cut off at the bottom." } : {}) }] : [],
      saved: [], compare: [], prefCities: [pick(CITIES)], prefCourses: [pick(courseDefs).name], budget: int(4, 20) * 1000000, mobileVerified: true, language: "English",
    });
  }
  const s0 = students[0] as T.Student; s0.name = "Nandhini Rajendran"; s0.email = "nandhini.rajendran07@gmail.com"; s0.city = "Tiruchirappalli"; s0.pct = 91.4; s0.status = "active";
  if (busy) { s0.saved = [colleges[1]!.id, colleges[3]!.id, colleges[5]!.id]; s0.compare = [colleges[0]!.id, colleges[1]!.id]; }
  for (const s of students) if (s.status === "suspended") s.suspendReason = "Multiple chargebacks raised on paid application fees.";

  // Guides
  const guides: T.Guide[] = [];
  const nG = busy ? 46 : 1;
  for (let i = 0; i < nG; i++) {
    const name = person(); const st: T.Guide["status"] = i < 6 ? "verified" : pick(["verified", "verified", "verified", "submitted", "under_review", "onboarding", "rejected", "correction_required", "suspended"]);
    const done = st !== "onboarding";
    guides.push({
      id: `g${i + 1}`, name, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@aarvethu-guides.in`, mobile: mobile(), city: pick(CITIES), college: pick(colleges).name,
      bio: `${pick(["Final-year", "Third-year", "Recent graduate,"])} ${pick(["CSE", "ECE", "B.Com", "MBBS", "Law"])} student helping juniors choose the right course and college.`, languages: chance(0.5) ? ["Tamil", "English"] : ["Tamil"], expertise: [pick(CATEGORIES), pick(["TNEA counselling", "Scholarships", "Hostel life", "NEET counselling"])],
      status: st, ...(done ? { agreementV: 3, agreementAt: ago(120, 20) } : {}),
      docs: done ? [{ id: `gd${i}a`, type: "Government ID", name: "aadhaar-masked.pdf", sizeKb: int(150, 900), status: st === "verified" ? "verified" : st === "rejected" ? "rejected" : "uploaded", at: ago(100), ...(st === "rejected" ? { reason: "Name on ID doesn't match the profile." } : {}) }, { id: `gd${i}b`, type: "College ID or bonafide", name: "bonafide-certificate.jpg", sizeKb: int(150, 900), status: st === "verified" ? "verified" : "uploaded", at: ago(100) }] : [],
      ...(done ? { location: { city: pick(CITIES), photo: true } } : {}), credits: st === "verified" ? int(0, 30) * 50 : done ? 500 : 0, rating: Math.round((3.8 + r() * 1.2) * 10) / 10,
      ...(st === "rejected" ? { rejectReason: "Name on the Government ID doesn't match the profile name." } : {}), ...(st === "correction_required" ? { rejectReason: "Bonafide certificate is older than 6 months." } : {}),
      ...(st === "under_review" ? { supportRec: { rec: "approve" as const, note: "ID and bonafide match. College confirmed enrolment by phone.", by: "Revathi S." } } : {}),
      joinedAt: ago(300, 10), grantGiven: done, ...(done && st !== "verified" ? { submittedAt: ago(9) } : {}), ...(i < 3 ? { referral: `GUIDE-${name.split(" ")[0]!.toUpperCase()}${int(10, 99)}` } : {}),
    });
  }
  const g0 = guides[0] as T.Guide; g0.name = "Karthik Subramanian"; g0.email = "karthik.s@aarvethu-guides.in"; g0.status = busy ? "verified" : "onboarding"; g0.credits = busy ? 850 : 0;
  if (!busy) { g0.docs = []; delete g0.agreementV; delete g0.location; g0.grantGiven = false; }
  const vGuides = guides.filter((g) => g.status === "verified");

  const db: T.DB = {
    seededAt: now, dataset, colleges, students, guides, applications: [], orders: [], webhooks: [], refunds: [], disputes: [], leads: [], guidance: [], tickets: [], grievances: [], claims: [], partners: [],
    payouts: [], reviews: [], questions: [], staff: [], logins: [], audit: [], incidents: [], pages: [], fees: [], campaigns: [], sponsorLedger: [], sponsorDedup: [], notifications: [], handoffs: [], certificates: [],
    txns: [], guideOffers: [], mappings: [], unlistedColleges: [], kb: [], kbVersion: 4, unanswered: [], hubItems: [], hubResponses: [], benefits: [], benefitClaims: [], routing: [], landingPartners: [], hero: null,
    schema: [], sections: [], courseDefs, categories: CATEGORIES.map((name, i) => ({ id: `cat${i + 1}`, name })),
    trust: { verification: 40, completion: 25, reviews: 20, responsiveness: 15 },
    pricing: [
      { key: "lead_standard", label: "Standard consented lead", value: 50, unit: "credits" }, { key: "lead_priority", label: "Priority lead (first 24 hours)", value: 120, unit: "credits" },
      { key: "lead_exclusive", label: "Exclusive lead", value: 250, unit: "credits" }, { key: "broadcast", label: "Broadcast guidance request (cap)", value: 50000, unit: "paise" },
      { key: "credit_price", label: "Price per credit", value: 100, unit: "paise" }, { key: "sponsor_click", label: "Sponsored click", value: 1, unit: "credits" }, { key: "contact_reveal", label: "Applicant contact reveal", value: 0, unit: "credits" },
    ],
    growthLevels: [{ level: 1, name: "Listed", minCompletion: 0, benefit: "Appears in search" }, { level: 2, name: "Trusted", minCompletion: 60, benefit: "Trust badge and applicant contact reveal" }, { level: 3, name: "Featured", minCompletion: 80, benefit: "Eligible for sponsored placement" }, { level: 4, name: "Founding", minCompletion: 95, benefit: "Priority in guide recommendations" }],
    growthMetrics: [{ key: "profile", label: "Profile completion", weight: 40 }, { key: "response", label: "Application response time", weight: 30 }, { key: "reviews", label: "Review replies", weight: 15 }, { key: "seats", label: "Seat data freshness", weight: 15 }],
    flags: { career_hub: false, learning_hub: false, student_benefits: false },
    slaPolicy: { ticketHours: 24, grievanceHours: 72, applicationHours: 120, leadReplyHours: 12, remedy: "Priority callback and ₹15 platform-fee waiver on the next application" },
    company: { name: "Aarvethu Education Private Limited", cin: "U80302TN2024PTC170318", address: "2nd Floor, Thillai Nagar Main Road, Tiruchirappalli 620018", email: "help@aarvethu.in", phone: "0431 400 0142", grievanceOfficer: "S. Meenakshi" },
    invoiceSeq: 0, seq: 1000,
  };
  const year = new Date(now).getFullYear();
  const sid = (p: string) => `${p}-${++db.seq}`;

  db.sections = ["Basic details", "Legal", "Representative", "Location", "Bank", "Courses & fees", "Hostel & food", "Placements", "Admission"].map((l, i) => ({ id: `sec${i + 1}`, label: l, enabled: true }));
  const fld = (section: string, lbl: string, type: string, required: boolean, extra: Partial<T.SchemaField> = {}): T.SchemaField => ({ id: `f${db.schema.length + 1}`, section, label: lbl, type, required, completion: required, enabled: true, ...extra });
  for (const f of [fld("Basic details", "College name", "Text", true), fld("Basic details", "Year established", "Number", true, { min: 1800, max: 2026 }), fld("Basic details", "About the college", "Long text", true), fld("Legal", "Affiliating university", "Text", true), fld("Legal", "NAAC grade", "Choice", false), fld("Representative", "Representative name", "Text", true), fld("Representative", "Representative mobile", "Phone", true), fld("Location", "Address", "Long text", true), fld("Bank", "Account number", "Text", true), fld("Bank", "IFSC", "Text", true), fld("Admission", "Application fee (₹)", "Number", true, { min: 1, max: 750 }), fld("Admission", "Admission fee (₹)", "Number", false, { min: 1, max: 10000 }), fld("Placements", "Median package (LPA)", "Number", false), fld("Hostel & food", "Hostel available", "Yes / No", false)]) db.schema.push(f);

  db.fees = [
    { v: 1, at: now - 300 * DAY, by: "Anand K.", platformFee: 0, refundPct: 50, expiryDays: 30, appFeeMax: 75000, admissionFeeMax: 1000000, note: "Launch schedule." },
    { v: 2, at: now - 40 * DAY, by: "Anand K.", platformFee: PLATFORM_FEE, refundPct: 60, expiryDays: 30, appFeeMax: 75000, admissionFeeMax: 1000000, note: "₹15 platform fee and flat 60% application-fee refund." },
  ];
  db.pages = PAGE_KEYS.map(([key, title]) => ({ key, title, versions: [{ v: 1, at: now - 200 * DAY, by: "Anand K.", body: PAGE_BODY[key] ?? "", note: "First publication." }, ...(key === "fees" || key === "refund-policy" ? [{ v: 2, at: now - 40 * DAY, by: "Anand K.", body: PAGE_BODY[key] ?? "", note: "Aligned with fee schedule v2." }] : [])] }));
  db.staff = [
    { id: "st1", name: "Anand Krishnamurthy", email: "anand.k@aarvethu.in", role: "admin", status: "active", lastLogin: now - 2 * HOUR, createdAt: now - 400 * DAY },
    { id: "st2", name: "Revathi Sundaram", email: "revathi.s@aarvethu.in", role: "support", status: "active", lastLogin: now - 20 * 60000, createdAt: now - 300 * DAY },
    { id: "st3", name: "Imran Rahman", email: "imran.r@aarvethu.in", role: "support", status: "active", lastLogin: now - 5 * HOUR, createdAt: now - 180 * DAY },
    { id: "st4", name: "Shalini Fernando", email: "shalini.f@aarvethu.in", role: "support", status: "suspended", createdAt: now - 150 * DAY },
    { id: "st5", name: "Meenakshi Sivakumar", email: "meenakshi.s@aarvethu.in", role: "admin", status: "active", lastLogin: now - 26 * HOUR, createdAt: now - 390 * DAY },
  ];
  db.kb = [
    ["What is the last date for TNEA registration?", "TNEA 2026 registration closes on 6 June 2026. Check Important dates for changes."], ["Is guidance on Aarvethu free?", "Yes. Students never pay for guidance and never need credits."],
    ["How much refund will I get if I cancel?", "60% of the application fee, if you ask within 30 days of paying."], ["Why is there no Apply button for some colleges?", "Those are information listings. A guide will help you with the college's own admission process."],
    ["விண்ணப்பக் கட்டணம் எவ்வளவு?", "ஒவ்வொரு கல்லூரிக்கும் கட்டணம் மாறும். Aarvethu தளக் கட்டணம் ₹15."],
  ].map(([q, a], i) => ({ id: `kb${i + 1}`, q: q as string, a: a as string, lang: i === 4 ? "Tamil" : "English", status: "published" as const, v: 4, at: now - 30 * DAY, by: "Anand K." }));
  db.landingPartners = partners.slice(0, 6).map((c, i) => ({ id: `lp${i + 1}`, name: c.name, order: i + 1, logo: true }));
  db.benefits = [{ id: "b1", title: "20% off at Higginbothams", partner: "Higginbothams", detail: "Textbooks and stationery, in store and online.", code: "ARVSTU20" }, { id: "b2", title: "Student bus pass assistance", partner: "TNSTC help desk", detail: "Free form filling help at partner campuses.", code: "BUSPASS" }, { id: "b3", title: "Laptop EMI at 0%", partner: "Poorvika", detail: "On selected models with student ID.", code: "ARVEMI0" }];
  db.hubItems = [
    { id: "h1", hub: "career", type: "Internship", title: "Frontend intern (6 months)", partner: "Kovai Softworks", city: "Coimbatore", detail: "React and TypeScript. Stipend ₹12,000 a month.", status: "live", price: 0, at: now - 9 * DAY },
    { id: "h2", hub: "career", type: "Job", title: "Graduate engineer trainee", partner: "Trichy Boilers & Fabrication", city: "Tiruchirappalli", detail: "Mechanical graduates, 2026 batch. ₹3.4 LPA.", status: "live", price: 0, at: now - 6 * DAY },
    { id: "h3", hub: "career", type: "Competition", title: "Madurai Smart City hackathon", partner: "Kovai Softworks", city: "Madurai", detail: "48-hour civic tech hackathon. Teams of 4.", status: "pending", price: 0, at: now - 2 * DAY },
    { id: "h4", hub: "learning", type: "Course", title: "Spoken English for campus interviews", partner: "Thendral Learning", city: "Online", detail: "6 weeks, live evening classes, certificate on completion.", status: "live", price: 149900, at: now - 20 * DAY },
    { id: "h5", hub: "learning", type: "Course", title: "Python for first-years", partner: "Thendral Learning", city: "Online", detail: "8 weeks, 3 projects, certificate on completion.", status: "live", price: 249900, at: now - 15 * DAY },
    { id: "h6", hub: "learning", type: "Offer", title: "Free aptitude bootcamp weekend", partner: "Thendral Learning", city: "Chennai", detail: "Two-day bootcamp for Aarvethu members.", status: "pending", price: 0, at: now - DAY },
  ];
  db.certificates = [{ ref: "ARV-CERT-7KQ2M9XA", student: "Nandhini Rajendran", course: "Spoken English for campus interviews", partner: "Thendral Learning", issuedAt: now - 12 * DAY, status: "valid" }, { ref: "ARV-CERT-B4T8Z1LC", student: "Vignesh Pandian", course: "Python for first-years", partner: "Thendral Learning", issuedAt: now - 30 * DAY, status: "revoked" }];
  if (!busy) { seedLogins(); return db; }

  // Applications + payments
  const stPool: T.AppStatus[] = ["submitted", "paid", "paid", "under_review", "under_review", "under_review", "shortlisted", "waitlisted", "offered", "offered", "accepted", "accepted", "rejected", "correction_required", "resubmitted", "withdrawn", "refund_pending", "refunded", "expired", "draft"];
  const seen = new Set<string>();
  for (let i = 0; i < 262; i++) {
    const stu = i < 7 ? s0 : (students[int(1, students.length - 1)] as T.Student);
    const col = i < 7 ? (partners[i % 5] as T.College) : pick(partners); const course = pick(col.courses);
    const key = `${stu.id}:${col.id}:${course.id}`; if (seen.has(key)) continue; seen.add(key);
    const status: T.AppStatus = i < 7 ? (["offered", "under_review", "draft", "accepted", "correction_required", "refund_pending", "submitted"] as const)[i]! : pick(stPool);
    const createdAt = ago(70, 0.2); const id = `ARV-APP-${year}-${String(4000 + i).padStart(6, "0")}`;
    const paidState = !["draft", "submitted", "expired"].includes(status) || (status === "expired" && chance(0.3));
    const tl: T.Ev[] = [{ at: createdAt, label: "Application started", by: stu.name }];
    const app: T.Application = { id, studentId: stu.id, collegeId: col.id, courseId: course.id, status, createdAt, updatedAt: createdAt, fee: col.appFee, platformFee: PLATFORM_FEE, revealed: chance(0.3) && paidState, timeline: tl, slaDueAt: createdAt + 5 * DAY + int(-2, 6) * DAY, ...(status === "draft" ? { step: int(1, 3) } : {}) };
    if (status !== "draft") tl.push({ at: createdAt + HOUR, label: "Application submitted", by: stu.name });
    if (paidState) {
      const oid = `order_${id.slice(-6)}${int(1000, 9999)}`; const failedFirst = chance(0.12); const total = col.appFee + PLATFORM_FEE; const at = createdAt + 2 * HOUR;
      const o: T.Order = { id: oid, purpose: "application_fee", refId: id, payerKind: "student", payerId: stu.id, amount: total, status: "captured", paymentId: `pay_${int(100000, 999999)}${id.slice(-4)}`, method: pick(["UPI", "UPI", "Card", "Netbanking"]), createdAt: at, updatedAt: at + 60000, attempts: [...(failedFirst ? [{ at, result: "failed" as const, code: "BANK_DECLINED", method: "UPI" }] : []), { at: at + 60000, result: "captured", method: "UPI" }], refunded: 0 };
      db.orders.push(o); app.orderId = oid;
      if (failedFirst) db.webhooks.push({ id: `evt_${int(10000000, 99999999)}`, event: "payment.failed", orderId: oid, at, status: "processed", note: "Attempt recorded; order kept open for retry." });
      const e1 = `evt_${int(10000000, 99999999)}`;
      db.webhooks.push({ id: e1, event: "payment.captured", orderId: oid, at: at + 61000, status: "processed", note: "Order captured; application marked fee paid." });
      db.webhooks.push({ id: `evt_${int(10000000, 99999999)}`, event: "order.paid", orderId: oid, at: at + 62000, status: "ignored", note: "Already settled by payment.captured." });
      if (chance(0.06)) db.webhooks.push({ id: e1, event: "payment.captured", orderId: oid, at: at + 95000, status: "ignored", note: "Duplicate event ID — skipped." });
      tl.push({ at: at + 61000, label: "Application fee paid", by: stu.name, note: `${o.method} · ${oid}` });
      if (["under_review", "shortlisted", "waitlisted", "offered", "accepted", "rejected", "correction_required", "resubmitted"].includes(status)) tl.push({ at: at + DAY, label: "College started review", by: col.name });
      if (status === "correction_required") { app.correctionNote = "Community certificate is unclear. Upload a fresh scan."; tl.push({ at: at + 2 * DAY, label: "Correction requested", by: col.name, note: app.correctionNote }); }
      if (["offered", "accepted"].includes(status)) { app.offer = { deadline: now + int(1, 9) * DAY, admissionFee: int(2, 10) * 100000, note: "Report with originals for certificate verification." }; tl.push({ at: at + 3 * DAY, label: "Offer made", by: col.name }); }
      if (status === "accepted") tl.push({ at: at + 4 * DAY, label: "Offer accepted", by: stu.name });
      if (status === "rejected") tl.push({ at: at + 3 * DAY, label: "Application not selected", by: col.name, note: "Cutoff for the category was not met." });
      if (["refund_pending", "refunded", "withdrawn"].includes(status)) {
        tl.push({ at: at + 3 * DAY, label: "Application withdrawn", by: stu.name });
        if (status !== "withdrawn" || chance(0.5)) {
          const ra = refundAmount("application", col.appFee); const rAt = at + 3 * DAY;
          const decided = status === "refunded"; const rec = chance(0.5);
          db.refunds.push({ id: `ARV-RFD-${String(db.refunds.length + 301).padStart(5, "0")}`, orderId: oid, appId: id, studentId: stu.id, kind: "application", pct: ra.pct, amount: ra.amount, reason: pick(["Secured admission elsewhere", "Changed course preference", "Family relocation", "Applied by mistake"]), decision: decided ? "approved" : rec ? "recommended_approve" : "requested", gateway: decided ? "processed" : "none", createdAt: rAt, expiresAt: refundExpiry(rAt), timeline: [{ at: rAt, label: "Refund requested", by: stu.name }, ...(rec || decided ? [{ at: rAt + 8 * HOUR, label: "Support recommended approval", by: "Revathi S." }] : []), ...(decided ? [{ at: rAt + DAY, label: "Approved by Super Admin", by: "Anand K." }, { at: rAt + DAY + HOUR, label: "Refund sent to bank", by: "Razorpay" }, { at: rAt + 4 * DAY, label: "Refund credited", by: "Razorpay" }] : [])], ...(rec ? { supportNote: "Within window; college confirmed seat released." } : {}) });
          if (decided) { o.refunded = ra.amount; db.webhooks.push({ id: `evt_${int(10000000, 99999999)}`, event: "refund.processed", orderId: oid, at: rAt + 4 * DAY, status: "processed", note: "Refund marked processed." }); }
          if (status === "withdrawn") app.status = "refund_pending";
        }
      }
    }
    app.updatedAt = tl[tl.length - 1]!.at;
    db.applications.push(app);
  }
  // A few payment edge cases: failed, auto-refund, awaiting payment
  for (let i = 0; i < 9; i++) {
    const app = db.applications.filter((a) => a.status === "submitted")[i]; if (!app) break; const at = app.createdAt + 3 * HOUR; const oid = `order_${app.id.slice(-6)}${int(1000, 9999)}`;
    const kind = i % 3;
    db.orders.push({ id: oid, purpose: "application_fee", refId: app.id, payerKind: "student", payerId: app.studentId, amount: app.fee + PLATFORM_FEE, status: kind === 0 ? "attempted" : kind === 1 ? "failed" : "created", createdAt: at, updatedAt: at, attempts: kind === 2 ? [] : [{ at, result: "failed", code: kind === 0 ? "UPI_TIMEOUT" : "BANK_DECLINED", method: "UPI" }], refunded: 0, ...(kind === 1 ? { paymentId: `pay_${int(100000, 999999)}AUTO` } : {}) });
    app.orderId = oid;
    if (kind !== 2) db.webhooks.push({ id: `evt_${int(10000000, 99999999)}`, event: "payment.failed", orderId: oid, at, status: i === 3 ? "failed" : "processed", note: i === 3 ? "Handler timed out — will retry." : "Attempt recorded." });
    if (kind === 1) db.refunds.push({ id: `ARV-RFD-${String(db.refunds.length + 301).padStart(5, "0")}`, orderId: oid, appId: app.id, studentId: app.studentId, kind: "auto", pct: 100, amount: app.fee + PLATFORM_FEE, reason: "Debited but not captured", decision: "approved", gateway: i === 1 ? "failed" : "pending", createdAt: at, expiresAt: refundExpiry(at), timeline: [{ at, label: "Money debited but payment not captured", by: "Razorpay" }, { at: at + 60000, label: "Automatic refund started", by: "System" }] });
  }
  db.disputes = db.orders.filter((o) => o.status === "captured").slice(3, 9).map((o, i) => ({ id: `disp_${int(100000, 999999)}`, paymentId: o.paymentId ?? "", orderId: o.id, amount: o.amount, reason: pick(["Cardholder does not recognise the charge", "Service not received", "Duplicate charge"]), status: (["open", "open", "under_review", "won", "lost", "open"] as const)[i]!, openedAt: ago(12), respondBy: now + int(-1, 8) * DAY }));

  // Reviews & questions
  for (let i = 0; i < 70; i++) { const c = pick(colleges); db.reviews.push({ id: `rev${i + 1}`, collegeId: c.id, author: person(), rating: int(2, 5), text: pick(["Faculty are approachable and the labs are open late.", "Hostel food needs improvement but the campus is safe.", "Placements were good for CSE, average for other branches.", "Fee payment office is slow. Carry all originals.", "Library and bus facility are the best part."]), status: pick(["visible", "visible", "visible", "flagged", "hidden"] as const), at: ago(150), ...(chance(0.3) ? { reply: "Thank you for the feedback. We have shared this with the department." } : {}) }); }
  for (let i = 0; i < 40; i++) { const c = pick(colleges); db.questions.push({ id: `q${i + 1}`, collegeId: c.id, by: person(), text: pick(["Is lateral entry available for diploma holders?", "What is the hostel fee for first years?", "Do you accept TNEA counselling allotment only?", "Is there a bus from the central bus stand?", "Are there scholarships for sports quota?"]), at: ago(60), staffRaised: chance(0.15), ...(chance(0.5) ? { answer: "Yes. Details are on the admission tab; the office can confirm over phone." } : {}) }); }

  // Guidance, leads
  for (let i = 0; i < 90; i++) {
    const stu = i < 2 ? s0 : pick(students); const g = i < 30 ? g0 : pick(vGuides); const createdAt = ago(60, 0.1);
    const status: T.Guidance["status"] = i === 0 ? "active" : i === 1 ? "completed" : pick(["active", "active", "active", "requested", "completed", "cancelled", "switched"]);
    const stage = pick(["new", "contacted", "shortlisting", "applying", "applied", "admitted"] as const);
    db.guidance.push({ id: `ARV-GDN-${String(700 + i)}`, studentId: stu.id, guideId: g.id, status, stage: status === "requested" ? "new" : status === "completed" ? "admitted" : stage, createdAt, message: pick(["Confused between CSE and AI & DS. Need help choosing.", "Want colleges near Trichy with hostel under ₹80,000.", "Need help with TNEA choice filling.", "Are there scholarships for first graduates?"]),
      notes: status === "active" ? [{ at: createdAt + DAY, label: "Spoke with student and parent. Prefers staying within 100 km.", by: g.name }] : [], timeline: [{ at: createdAt, label: "Guidance requested", by: stu.name }, ...(status !== "requested" ? [{ at: createdAt + 5 * HOUR, label: "Guide accepted", by: g.name }] : [])],
      access: stu.consents.guideAccess, ...(status === "active" ? { followUpAt: now + int(-3, 6) * DAY + int(0, 20) * HOUR } : {}), ...(status === "completed" ? { review: { rating: int(3, 5), text: "Explained the counselling rounds clearly." }, verdict: "helpful" as const, conversion: { collegeId: pick(partners).id, status: pick(["recorded", "verified", "verified"] as const), at: createdAt + 20 * DAY, amount: 50000 } } : {}) });
  }
  for (let i = 0; i < 84; i++) {
    const stu = chance(0.75) ? pick(students) : null; const createdAt = ago(14, 0.02); const tier = pick(["standard", "standard", "priority", "exclusive"] as const); const owned = i > 34;
    const ownerKind = owned ? pick(["guide", "guide", "college"] as const) : undefined; const nm = stu?.name ?? person();
    const status: T.Lead["status"] = owned ? pick(["acquired", "contacted", "replied", "closed"]) : "open";
    db.leads.push({ id: `ARV-LEAD-${String(5200 + i)}`, studentId: stu?.id ?? null, name: nm, mobile: stu?.mobile ?? mobile(), city: stu?.city ?? pick(CITIES), interest: pick(courseDefs).name, pct: stu?.pct ?? int(60, 97), source: stu ? pick(["profile_request", "broadcast", "sponsor_click"] as const) : "landing_request", tier, cost: tier === "standard" ? 50 : tier === "priority" ? 120 : 250, consent: stu ? stu.consents.lead : true, status,
      ...(ownerKind ? { ownerKind, ownerId: ownerKind === "guide" ? (i % 3 === 0 ? g0.id : pick(vGuides).id) : i % 4 === 0 ? c0.id : pick(partners).id } : {}), createdAt, replyDueAt: createdAt + 12 * HOUR + int(0, 14) * DAY, events: owned ? [{ at: createdAt + HOUR, label: "Lead acquired", by: "Wallet debit" }] : [], message: pick(["Looking for B.E. CSE under ₹1 lakh a year.", "Need hostel and scholarship details.", "Wants a callback after 6 pm.", "Comparing two colleges in Coimbatore."]) });
  }
  // Tickets
  const subj = ["Payment debited but application shows unpaid", "Unable to upload community certificate", "College has not responded for a week", "Wrong course selected in application", "Refund not received", "OTP email not arriving", "Guide is not reachable", "Need to change registered mobile number", "Invoice needed for top-up", "Seat status looks outdated"];
  for (let i = 0; i < 214; i++) {
    const kind = pick(["student", "student", "student", "guide", "college"] as const); const who = kind === "student" ? (i < 3 ? s0 : pick(students)) : kind === "guide" ? pick(guides) : pick(partners);
    const createdAt = ago(30, 0.01); const resolved = chance(0.55) && i > 2; const s = pick(subj);
    db.tickets.push({ id: `ARV-TKT-${String(21000 + i)}`, byKind: kind, byId: who.id, byName: who.name, subject: s, body: `${s}. Please help — this is blocking my ${pick(["application", "payment", "verification"])}.`, category: pick(["Payments", "Applications", "Account", "Guidance", "College"]), status: resolved ? "resolved" : "open", priority: pick(["normal", "normal", "high", "low"] as const), createdAt, slaDueAt: createdAt + 24 * HOUR, replies: resolved ? [{ at: createdAt + 6 * HOUR, label: "We have fixed this at our end. Please check and reopen if it continues.", by: "Revathi S." }] : [], ...(resolved ? { resolvedAt: createdAt + int(2, 40) * HOUR } : {}), ...(chance(0.5) ? { assignee: pick(["Revathi S.", "Imran R."]) } : {}), source: pick(["form", "form", "form", "nila", "staff_question"] as const), ...(resolved && chance(0.12) ? { slaClaim: { status: "claimed" as const } } : {}) });
  }
  // Grievances
  const apps0 = db.applications.filter((a) => a.orderId);
  for (let i = 0; i < 34; i++) { const a = i < 2 ? (db.applications.find((x) => x.studentId === s0.id && x.orderId) ?? pick(apps0)) : pick(apps0); const createdAt = ago(25, 0.1); const st = pick(["open", "open", "college_responded", "escalated", "resolved", "ignored"] as const);
    db.grievances.push({ id: `ARV-GRV-${String(880 + i)}`, studentId: a.studentId, appId: a.id, collegeId: a.collegeId, category: pick(["Fee demanded beyond published amount", "Original certificates withheld", "Seat denied after offer", "Misleading course information", "Harassment or discrimination"]), description: "The admission office asked for an additional amount in cash that is not in the published fee structure.", sensitive: chance(0.15), status: st, createdAt, slaDueAt: createdAt + 72 * HOUR, replies: st === "open" ? [] : [{ at: createdAt + 20 * HOUR, label: "We are verifying this with the admission office and will revert within two days.", by: "College" }] }); }
  // External claims
  for (let i = 0; i < 28; i++) { const stu = i === 0 ? s0 : pick(students); const submittedAt = i < 6 ? now - (i + 1) * DAY - 3 * HOUR : ago(40, 0.5); const d = Math.floor((now - submittedAt) / DAY);
    const st: T.ExtClaim["status"] = i < 6 ? (i % 2 ? "support_reviewed" : "submitted") : pick(["approved", "approved", "rejected", "auto_rejected", "approved"]); const col = pick(colleges);
    db.claims.push({ id: `ARV-EXT-${String(410 + i)}`, studentId: stu.id, ...(chance(0.6) ? { guideId: i % 3 === 0 ? g0.id : pick(vGuides).id } : {}), collegeId: col.id, collegeName: col.name, course: pick(col.courses).name, payer: pick(["guide", "student", "college"] as const), proof: { name: pick(["admission-fee-receipt.pdf", "allotment-order.jpg", "fee-challan.png"]), sizeKb: int(180, 4600), type: "application/pdf" }, declarationV: 1, status: st, submittedAt, reserved: 500,
      ...(st === "support_reviewed" ? { supportRec: { rec: "approve" as const, note: "Receipt number verified with the college office by phone.", by: "Imran R." } } : {}), ...(st === "rejected" ? { reason: "Receipt does not show the student's name." } : {}), ...(st === "auto_rejected" ? { reason: "No decision within 7 days." } : {}),
      ...(st === "rejected" && chance(0.6) ? { dispute: { reason: "The receipt carries my father's name as payer; I have attached the allotment order.", status: "open" as const, at: submittedAt + 8 * DAY } } : {}), reminders: [3, 6].filter((x) => d >= x), timeline: [{ at: submittedAt, label: "Claim submitted with proof", by: stu.name }], retainUntil: submittedAt + 3 * 365 * DAY }); }
  // Partner requests
  const orgs: [T.PartnerRequest["kind"], string][] = [["college", "Kaveri College of Engineering"], ["college", "Sri Meenakshi Arts College"], ["guide", ""], ["guide", ""], ["learning", "Thendral Learning"], ["career", "Kovai Softworks"], ["college", "Annai Velankanni College of Nursing"], ["guide", ""], ["career", "Trichy Boilers & Fabrication"], ["learning", "Madurai Skill Studio"], ["college", "Ponni Polytechnic College"], ["guide", ""]];
  const pst: T.PartnerRequest["status"][] = ["submitted", "under_review", "correction_required", "approved", "approved", "approved", "resubmitted", "rejected", "under_review", "submitted", "approved", "submitted"];
  for (let i = 0; i < 36; i++) { const [kind, o] = orgs[i % orgs.length]!; const contact = person(); const org = kind === "guide" ? contact : i >= orgs.length ? `${pick(PREFIX)} ${kind === "college" ? "College of Education" : kind === "career" ? "Industries" : "Academy"}` : o; const status = pst[i % pst.length]!; const createdAt = ago(45, 0.2);
    const dom = org.toLowerCase().replace(/[^a-z]+/g, "") + (kind === "college" ? ".ac.in" : ".in"); const approved = status === "approved";
    db.partners.push({ id: `ARV-PAR-${String(3100 + i)}`, kind, org, contact, email: kind === "guide" ? `${contact.toLowerCase().replace(/[^a-z]+/g, ".")}@gmail.com` : `${contact.split(" ")[0]!.toLowerCase()}@${dom}`, phone: mobile(), city: pick(CITIES), status, createdAt, founding: kind === "college" && chance(0.4), contacted: chance(0.5),
      ...(status === "under_review" ? { supportRec: { rec: "approve" as const, note: "Documents complete; phone verification done.", by: "Revathi S.", at: createdAt + DAY } } : {}),
      ...(status === "correction_required" ? { correction: { fields: ["Website", "Representative designation"], note: "Website does not load, and the representative's designation is missing." } } : {}), ...(status === "rejected" ? { rejectReason: "Institution is not recognised by the affiliating university." } : {}),
      ...(approved ? { invite: { token: `inv-${(3100 + i).toString(36)}${int(1000, 9999)}`, sentAt: createdAt + 3 * DAY, expiresAt: createdAt + 17 * DAY + (i % 5 === 3 ? -20 * DAY : 30 * DAY), resent: 0, ...(i % 4 === 1 ? { redeemedAt: createdAt + 4 * DAY } : {}) } } : {}),
      kyc: { status: approved ? pick(["submitted", "support_reviewed", "verified", "rejected", "not_started"] as const) : "not_started", docs: approved ? [{ id: `pk${i}a`, type: kind === "guide" ? "Government ID" : "Registration certificate", name: "registration.pdf", sizeKb: int(200, 2000), status: "uploaded", at: createdAt + 5 * DAY }, { id: `pk${i}b`, type: kind === "guide" ? "College bonafide" : "PAN of the entity", name: "pan-card.jpg", sizeKb: int(200, 900), status: "uploaded", at: createdAt + 5 * DAY }] : [] },
      publication: { status: approved ? pick(["pending", "pending", "live", "held", "not_ready"] as const) : "not_ready", summary: `${org} — ${kind === "college" ? "public college profile" : kind === "guide" ? "guide profile" : kind === "career" ? "career partner page" : "learning partner catalogue"}` },
      fields: { Website: `https://www.${dom}`, "Representative designation": pick(["Principal", "Admissions Head", "Director", "Founder"]), ...(kind === "college" ? { "Affiliating university": "Anna University", "Courses offered": "12" } : kind === "guide" ? { "Current college": pick(colleges).name, "Year of study": "Third year" } : kind === "career" ? { "Hiring roles": "Interns, graduate trainees", "Company size": "51–200" } : { "Programme types": "Short courses, bootcamps", "Certificate issuing": "Yes" }) },
      timeline: [{ at: createdAt, label: "Application submitted", by: contact }] });
    const p = db.partners[db.partners.length - 1]!; if (p.kyc.status === "rejected") p.kyc.reason = "PAN image is blurred."; if (p.kyc.status === "support_reviewed") p.kyc.supportNote = "Both documents legible and names match."; if (p.publication.status === "held") p.publication.reason = "Logo is a stock image."; }
  // Payouts, campaigns, offers, mappings, incidents, audit, logins
  for (let i = 0; i < 44; i++) { const isG = chance(0.55); const who = isG ? pick(vGuides) : pick(partners); const st = i < 3 && isG ? "pending" : pick(["pending", "pending", "approved", "settled", "settled", "settled", "failed"] as const);
    db.payouts.push({ id: `ARV-PO-${String(9100 + i)}`, payeeKind: isG ? "guide" : "college", payeeId: i < 5 && isG ? g0.id : i < 9 && !isG ? c0.id : who.id, payeeName: i < 5 && isG ? g0.name : i < 9 && !isG ? c0.name : who.name, amount: int(4, 90) * (isG ? 25000 : 250000), period: `Week of ${new Date(ago(60)).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`, status: st, createdAt: ago(60), items: int(1, 14), ...(st === "settled" ? { utr: `UTR${int(100000000, 999999999)}${int(100, 999)}` } : {}) }); }
  partners.filter((c) => c.sponsored).slice(0, 14).forEach((c, i) => { const st = c.credits <= 0 ? "auto_paused" : pick(["active", "active", "paused", "pending", "rejected"] as const); db.campaigns.push({ id: `ARV-CMP-${String(60 + i)}`, collegeId: c.id, name: `${pick(["TNEA round 1", "Management quota", "Lateral entry", "Early bird"])} push`, status: i === 0 ? "active" : st, dailyCap: int(2, 10) * 10, clicks: int(20, 900), spent: int(20, 600), headline: `Admissions open for 2026 — ${pick(c.courses).name}`, creative: st === "pending" ? "pending" : st === "rejected" ? "rejected" : "approved", createdAt: ago(40), ...(st === "rejected" ? { reason: "Headline promises guaranteed placement." } : {}) }); });
  for (let i = 0; i < 40; i++) db.sponsorLedger.push({ id: `sl${i}`, at: ago(20), day: new Date(ago(20)).toISOString().slice(0, 10), collegeId: i % 3 === 0 ? c0.id : pick(partners).id, campaignId: db.campaigns[0]?.id ?? "", credits: 1 });
  for (let i = 0; i < 26; i++) { const g = i < 8 ? g0 : pick(vGuides); const c = i % 4 === 0 ? c0 : pick(partners); const st = pick(["open", "open", "approved", "rejected", "withdrawn"] as const); db.guideOffers.push({ id: `ARV-GOF-${String(300 + i)}`, guideId: g.id, collegeId: c.id, courseName: pick(c.courses).name, kind: pick(["Admission referral", "Campus visit group", "Scholarship nomination"]), detail: "Three students from my circle shortlisted this course; requesting a guided campus visit this Saturday.", status: st, at: ago(30), ...(chance(0.6) ? { proof: "student-interest-list.pdf" } : {}), ...(st === "rejected" ? { reason: "Visits are closed until counselling ends." } : {}) }); }
  for (let i = 0; i < 30; i++) { const g = i < 7 ? g0 : pick(vGuides); const c = i % 5 === 0 ? c0 : pick(partners); if (db.mappings.some((m) => m.guideId === g.id && m.collegeId === c.id)) continue; const st = g.id === g0.id ? (i === 1 ? "pending_support" : i === 2 ? "rejected" : "approved") : pick(["approved", "approved", "pending_support", "rejected"] as const); db.mappings.push({ id: `ARV-MAP-${String(500 + i)}`, guideId: g.id, collegeId: c.id, status: st, at: ago(50), note: "I study here and can answer hostel and department questions.", ...(st === "rejected" ? { reason: "Not a current student per our records." } : {}) }); }
  const inc = ["Razorpay webhook handler timeout", "OTP email provider 5xx", "Image upload failed: object store 503", "Slow query on applications list", "Unhandled promise rejection on compare page", "Rate limit 429 burst on /auth/otp", "Certificate verify lookup returned 500", "Refund status poll failed"];
  for (let i = 0; i < 42; i++) db.incidents.push({ id: `INC-${String(7000 + i)}`, at: ago(20, 0.01), severity: pick(["info", "warn", "warn", "error", "error", "critical", "debug"] as const), source: pick(["server", "server", "client"] as const), title: pick(inc), route: pick(["/api/webhooks/razorpay", "/auth/otp", "/api/college/media/photos", "/api/admin/applications", "/compare", "/api/verify/certificate"]), count: int(1, 240), status: pick(["unresolved", "unresolved", "resolved", "ignored"] as const), detail: "Sanitised payload: emails, mobiles, tokens and long digit runs are removed before storage." });
  const acts: [string, T.AuditClass, string][] = [["refund.approve", "financial", "refund"], ["consent.revoke", "consent", "student"], ["wallet.credit", "credit", "wallet"], ["review.hide", "moderation", "review"], ["login.success", "auth", "session"], ["college.edit", "operational", "college"], ["payout.settle", "financial", "payout"], ["contact.reveal", "consent", "application"], ["ticket.resolve", "operational", "ticket"], ["college.verify", "moderation", "college"]];
  for (let i = 0; i < 260; i++) { const [action, cls, entity] = pick(acts); const st = pick(db.staff); db.audit.push({ id: `aud${i}`, at: ago(90, 0.01), actor: cls === "consent" && chance(0.5) ? pick(students).name : st.name, role: st.role, action, entity, entityId: entity === "college" ? pick(colleges).id : entity === "student" ? pick(students).code : `${entity}-${int(100, 999)}`, cls, result: chance(0.95) ? "success" : "failure", ...(action === "college.edit" ? { before: "Application fee ₹400", after: "Application fee ₹500" } : action === "refund.approve" ? { before: "Awaiting decision", after: "Approved · 60%" } : {}) }); }
  db.audit.sort((a, b) => b.at - a.at);
  for (let i = 0; i < 6; i++) db.handoffs.push({ id: `ARV-HO-${String(40 + i)}`, fromRole: "support", fromName: pick(["Revathi S.", "Imran R."]), toRole: "admin", entity: pick(["College", "Refund", "Student"]), entityId: pick(colleges).name, ask: pick(["Verify and publish", "Decide refund", "Suspend account", "Request correction"]), note: "Checked documents and called the representative. Ready for your decision.", status: i < 4 ? "open" : "answered", createdAt: ago(4, 0.05), dueAt: now + int(-10, 30) * HOUR, replies: i < 4 ? [] : [{ at: now - 5 * HOUR, label: "Done — published this morning.", by: "Anand K." }], section: "colleges" });
  for (let i = 0; i < 12; i++) db.unanswered.push({ id: `nq${i + 1}`, studentId: i === 0 ? s0.id : pick(students).id, q: pick(["Can I change my course after paying the application fee?", "Is 7.5% reservation applicable in private colleges?", "When will second round counselling start?", "Do I need a transfer certificate at the time of applying?"]), at: ago(6, 0.02), status: pick(["queued", "queued", "answered"] as const), lang: pick(["English", "Tamil"]), human: chance(0.4) });
  db.kb.push({ id: "kb6", q: "Can I change my course after paying the application fee?", a: "Yes, before the college starts review. Open the application and choose Edit; no extra fee is charged.", lang: "English", status: "pending", v: 5, at: now - 2 * DAY, by: "Revathi S." });
  for (let i = 0; i < 8; i++) db.routing.push({ id: `rr${i + 1}`, city: CITIES[i]!, course: pick(CATEGORIES), guideId: pick(vGuides).id, active: i !== 5, priority: i + 1 });
  db.hubResponses = [{ id: "hr1", itemId: "h1", studentId: students[5]!.id, stage: "applied", at: now - 3 * DAY }, { id: "hr2", itemId: "h1", studentId: students[9]!.id, stage: "shortlisted", at: now - 5 * DAY }, { id: "hr3", itemId: "h2", studentId: students[12]!.id, stage: "offered", at: now - 6 * DAY }, { id: "hr4", itemId: "h4", studentId: s0.id, stage: "completed", at: now - 18 * DAY }, { id: "hr5", itemId: "h5", studentId: students[20]!.id, stage: "enrolled", at: now - 4 * DAY }, { id: "hr6", itemId: "h2", studentId: students[30]!.id, stage: "interview", at: now - 2 * DAY, interviewAt: now + 2 * DAY }];
  // Wallet ledgers + invoices for demo guide and college
  let bal = 0; const tx = (ownerKind: "guide" | "college", ownerId: string, kind: string, amount: number, note: string, at: number) => { bal += amount; db.txns.push({ id: sid("txn"), ownerKind, ownerId, kind, amount, balanceAfter: bal, note, at }); };
  tx("guide", g0.id, "Grant", 500, "Profile completion grant", now - 90 * DAY);
  const topup = (ownerKind: "guide" | "college", ownerId: string, credits: number, at: number) => { db.invoiceSeq++; const inv = invoiceNo(year, db.invoiceSeq); const oid = `order_T${int(100000, 999999)}`; db.orders.push({ id: oid, purpose: ownerKind === "guide" ? "guide_topup" : "college_topup", refId: inv, payerKind: ownerKind, payerId: ownerId, amount: credits * 100, status: "captured", paymentId: `pay_T${int(100000, 999999)}`, method: "UPI", createdAt: at, updatedAt: at, attempts: [{ at, result: "captured", method: "UPI" }], refunded: 0, invoiceNo: inv, credits }); db.webhooks.push({ id: `evt_${int(10000000, 99999999)}`, event: "payment.captured", orderId: oid, at, status: "processed", note: "Credits granted with invoice in one transaction." }); tx(ownerKind, ownerId, "Top-up", credits, `Invoice ${inv}`, at); };
  topup("guide", g0.id, 1000, now - 60 * DAY); tx("guide", g0.id, "Lead", -250, "Exclusive lead acquired", now - 40 * DAY); tx("guide", g0.id, "Lead", -120, "Priority lead acquired", now - 22 * DAY); tx("guide", g0.id, "Lead", -280, "Leads acquired (4)", now - 9 * DAY); g0.credits = bal;
  bal = 0; tx("college", c0.id, "Grant", 500, "Contact unlock grant", now - 120 * DAY); topup("college", c0.id, 2000, now - 80 * DAY); tx("college", c0.id, "Sponsor", -640, "Sponsored clicks (640 days-clicks)", now - 30 * DAY); topup("college", c0.id, 500, now - 12 * DAY); tx("college", c0.id, "Lead", -370, "Consented leads acquired", now - 6 * DAY); c0.credits = bal;
  db.notifications = [
    { id: "n1", toKind: "student", toId: s0.id, title: "You have an offer", body: `${partners[0]!.name} made you an offer. Accept before the deadline.`, at: now - 3 * HOUR, read: false, section: "applications" },
    { id: "n2", toKind: "student", toId: s0.id, title: "Correction needed", body: "A college asked for a clearer community certificate.", at: now - 20 * HOUR, read: false, section: "applications" },
    { id: "n3", toKind: "guide", toId: g0.id, title: "3 follow-ups due today", body: "Open your CRM to see who is waiting.", at: now - 2 * HOUR, read: false, section: "crm" },
    { id: "n4", toKind: "college", toId: c0.id, title: "New applications", body: "5 fee-paid applications are waiting for review.", at: now - HOUR, read: false, section: "applications" },
  ];
  // Keep waiting work recent enough to look like a live operation, with a few genuine overdue items.
  db.partners.forEach((p, i) => { if (["submitted", "under_review", "resubmitted"].includes(p.status)) { p.createdAt = now - (0.3 + (i % 5) * 0.8) * DAY; if (p.supportRec) p.supportRec.at = p.createdAt + 3 * HOUR; } });
  db.refunds.forEach((x, i) => { if (x.decision !== "approved" && x.decision !== "rejected") x.createdAt = now - (0.2 + (i % 6) * 0.7) * DAY; });
  db.payouts.forEach((x, i) => { if (x.status === "pending") x.createdAt = now - (1 + (i % 8)) * DAY; });
  db.grievances.forEach((x, i) => { if (x.status === "open" || x.status === "escalated") { x.createdAt = now - (0.5 + (i % 5)) * DAY; x.slaDueAt = x.createdAt + 72 * HOUR; } });
  db.guides.forEach((x, i) => { if (x.submittedAt) x.submittedAt = now - (0.4 + (i % 5) * 0.9) * DAY; });
  db.colleges.forEach((x, i) => { if (["submitted", "under_verification"].includes(x.status)) x.createdAt = now - (1 + (i % 6)) * DAY; });
  seedLogins();
  return db;

  function seedLogins() {
    const n = busy ? 230 : 4;
    for (let i = 0; i < n; i++) { const role = pick(["student", "student", "guide", "college", "support", "admin"] as const); const res = pick(["success", "success", "success", "success", "otp_failed", "role_mismatch", "suspended", "rate_limited"] as const);
      db.logins.push({ id: `la${i}`, at: ago(14, 0.001), email: role === "student" ? pick(students).email : role === "guide" ? pick(guides).email : role === "college" ? pick(colleges).email : pick(db.staff).email, role, result: res, ip: `49.${int(200, 207)}.${int(0, 255)}.${int(1, 254)}` }); }
    db.logins.sort((a, b) => b.at - a.at);
  }
}
