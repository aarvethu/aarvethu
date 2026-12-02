// partner-catalogue.ts — sample data for the learning, career and certificate
// surfaces added for the v4 target workflow (AARVETHU_Complete_User_Flow_Guide).
//
// SAMPLE DATA, not a live source. The learning/career partner APIs do not exist
// yet; these rows stand in until they do and must be replaced by API reads when
// the partner domains ship. The certificate lookup is likewise a sandbox:
// real records will come from the verification service.

export type LearningMode = "Online" | "Classroom" | "Hybrid";

export type LearningProgramme = {
  id: string;
  provider: string;
  providerCity: string;
  title: string;
  category: "Technology" | "Test prep" | "Design" | "Language" | "Business" | "Vocational";
  mode: LearningMode;
  duration: string;
  language: string;
  batch: string;
  seats: number;
  fee: number;
  concessionFee?: number;
  freeDemo: boolean;
  certificateIssuer: string;
  eligibility: string;
  syllabus: string[];
  refund: string;
};

export type CareerType = "Internship" | "Job" | "Apprenticeship" | "Training";

export type CareerCompany = {
  id: string;
  name: string;
  industry: string;
  type: "Startup" | "SME" | "Corporate" | "MNC" | "NGO";
  hq: string;
  website: string;
  roles: number;
};

export type CareerOpportunity = {
  id: string;
  companyId: string;
  title: string;
  type: CareerType;
  degrees: string[];
  skills: string[];
  location: string;
  mode: "On-site" | "Remote" | "Hybrid";
  duration: string;
  stipend: string;
  vacancies: number;
  deadline: string;
  eligibility: string;
  process: string[];
};

export type CertificateRecord = {
  code: string;
  status: "verified" | "revoked";
  holder: string;
  issuer: string;
  programme: string;
  issuedOn: string;
  validTill: string;
  kind: "Course completion" | "Student membership";
};

export const LEARNING_PROGRAMMES: LearningProgramme[] = [
  {
    id: "LP-101",
    provider: "Nexa Academy",
    providerCity: "Bengaluru",
    title: "Full-stack Development Bootcamp",
    category: "Technology",
    mode: "Hybrid",
    duration: "16 weeks",
    language: "English",
    batch: "12 Jan 2027",
    seats: 30,
    fee: 45000,
    concessionFee: 38500,
    freeDemo: true,
    certificateIssuer: "Nexa Academy",
    eligibility: "Any degree; basic programming preferred",
    syllabus: ["JavaScript and TypeScript", "React and Next.js", "Node and PostgreSQL", "Deployment and interviews"],
    refund: "Full refund within 7 days of the first class; pro-rata after that.",
  },
  {
    id: "LP-102",
    provider: "Vidya Prep",
    providerCity: "Coimbatore",
    title: "NEET 2027 Intensive",
    category: "Test prep",
    mode: "Classroom",
    duration: "10 months",
    language: "English, Tamil",
    batch: "05 Jan 2027",
    seats: 60,
    fee: 72000,
    concessionFee: 64000,
    freeDemo: true,
    certificateIssuer: "Vidya Prep",
    eligibility: "Class 12 passed or pursuing; Physics, Chemistry, Biology",
    syllabus: ["Physics", "Chemistry", "Biology", "Weekly full-length tests"],
    refund: "Refundable before the second test series; see centre terms.",
  },
  {
    id: "LP-103",
    provider: "Sakura Languages",
    providerCity: "Chennai",
    title: "Japanese N5 with JLPT practice",
    category: "Language",
    mode: "Online",
    duration: "12 weeks",
    language: "English, Japanese",
    batch: "20 Jan 2027",
    seats: 25,
    fee: 12000,
    freeDemo: true,
    certificateIssuer: "Sakura Languages",
    eligibility: "Open to all; no prior Japanese needed",
    syllabus: ["Hiragana and Katakana", "N5 grammar", "Listening practice", "JLPT mock tests"],
    refund: "Cancel within 48 hours of enrolment for a full refund.",
  },
  {
    id: "LP-104",
    provider: "Craft & Code",
    providerCity: "Remote",
    title: "UI/UX Design Fellowship",
    category: "Design",
    mode: "Online",
    duration: "14 weeks",
    language: "English",
    batch: "02 Feb 2027",
    seats: 20,
    fee: 28000,
    concessionFee: 24000,
    freeDemo: false,
    certificateIssuer: "Craft & Code",
    eligibility: "Portfolio preferred, not required",
    syllabus: ["Research and wireframes", "Design systems", "Prototyping", "Portfolio review"],
    refund: "Full refund before week 2; no refund after the first project review.",
  },
  {
    id: "LP-105",
    provider: "Numerix",
    providerCity: "Hyderabad",
    title: "Data Analytics with Python",
    category: "Technology",
    mode: "Online",
    duration: "8 weeks",
    language: "English",
    batch: "08 Jan 2027",
    seats: 120,
    fee: 0,
    freeDemo: true,
    certificateIssuer: "Numerix",
    eligibility: "Any degree; no coding experience needed",
    syllabus: ["Python basics", "Pandas", "SQL", "Dashboards"],
    refund: "Free course; no payment is collected.",
  },
  {
    id: "LP-106",
    provider: "SpeakWell",
    providerCity: "Coimbatore",
    title: "Spoken English for Interviews",
    category: "Language",
    mode: "Hybrid",
    duration: "6 weeks",
    language: "English, Tamil",
    batch: "15 Jan 2027",
    seats: 40,
    fee: 4999,
    freeDemo: true,
    certificateIssuer: "SpeakWell",
    eligibility: "Open to all",
    syllabus: ["Fluency drills", "Group discussion", "Interview answers", "Mock interviews"],
    refund: "Refundable within the first week.",
  },
  {
    id: "LP-107",
    provider: "Ledger Lab",
    providerCity: "Madurai",
    title: "Tally and GST Practitioner",
    category: "Business",
    mode: "Classroom",
    duration: "10 weeks",
    language: "Tamil, English",
    batch: "22 Jan 2027",
    seats: 35,
    fee: 15000,
    concessionFee: 13000,
    freeDemo: false,
    certificateIssuer: "Ledger Lab",
    eligibility: "Commerce students and graduates",
    syllabus: ["Bookkeeping", "Tally Prime", "GST returns", "Payroll"],
    refund: "Full refund within 5 days of joining.",
  },
  {
    id: "LP-108",
    provider: "AeroMinds",
    providerCity: "Coimbatore",
    title: "Drone Pilot Certification",
    category: "Vocational",
    mode: "Classroom",
    duration: "4 weeks",
    language: "English",
    batch: "10 Feb 2027",
    seats: 15,
    fee: 22000,
    freeDemo: false,
    certificateIssuer: "AeroMinds",
    eligibility: "18+; Class 10 passed; medical self-declaration",
    syllabus: ["DGCA rules", "Flight practice", "Maintenance", "Assessment"],
    refund: "Refundable before flight practice begins.",
  },
];

export const CAREER_COMPANIES: CareerCompany[] = [
  { id: "C-01", name: "Zephyr Systems", industry: "SaaS", type: "Startup", hq: "Coimbatore", website: "https://example.com/zephyr", roles: 2 },
  { id: "C-02", name: "Bluewave Analytics", industry: "Data and analytics", type: "Corporate", hq: "Bengaluru", website: "https://example.com/bluewave", roles: 1 },
  { id: "C-03", name: "Kite Mobility", industry: "Electric vehicles", type: "Startup", hq: "Chennai", website: "https://example.com/kite", roles: 1 },
  { id: "C-04", name: "Northstar Finance", industry: "Fintech", type: "MNC", hq: "Mumbai", website: "https://example.com/northstar", roles: 1 },
  { id: "C-05", name: "Lumen Health", industry: "Healthtech", type: "Startup", hq: "Hyderabad", website: "https://example.com/lumen", roles: 1 },
  { id: "C-06", name: "Greenfield Agritech", industry: "Agritech", type: "SME", hq: "Coimbatore", website: "https://example.com/greenfield", roles: 1 },
  { id: "C-07", name: "Orbit Studios", industry: "Media", type: "SME", hq: "Remote", website: "https://example.com/orbit", roles: 1 },
  { id: "C-08", name: "Tinker Labs", industry: "Edtech", type: "NGO", hq: "Pune", website: "https://example.com/tinker", roles: 1 },
];

export const CAREER_OPPORTUNITIES: CareerOpportunity[] = [
  {
    id: "CO-201",
    companyId: "C-01",
    title: "Software Engineering Intern",
    type: "Internship",
    degrees: ["B.E. / B.Tech"],
    skills: ["JavaScript", "React", "SQL"],
    location: "Coimbatore",
    mode: "Hybrid",
    duration: "6 months",
    stipend: "₹25,000 / month",
    vacancies: 2,
    deadline: "20 Jan 2027",
    eligibility: "Pre-final or final year CSE, IT or ECE",
    process: ["Application review", "Coding test", "Interview", "Offer"],
  },
  {
    id: "CO-202",
    companyId: "C-02",
    title: "Data Analyst Intern",
    type: "Internship",
    degrees: ["Any degree"],
    skills: ["Excel", "SQL", "Python"],
    location: "Bengaluru",
    mode: "On-site",
    duration: "4 months",
    stipend: "₹20,000 / month",
    vacancies: 3,
    deadline: "18 Jan 2027",
    eligibility: "Final year or graduated within 12 months",
    process: ["Application review", "SQL test", "Interview", "Offer"],
  },
  {
    id: "CO-203",
    companyId: "C-03",
    title: "Mechanical Design Trainee",
    type: "Apprenticeship",
    degrees: ["B.E. / B.Tech Mechanical"],
    skills: ["SolidWorks", "CAD"],
    location: "Chennai",
    mode: "On-site",
    duration: "12 months",
    stipend: "₹18,000 / month",
    vacancies: 4,
    deadline: "28 Jan 2027",
    eligibility: "Mechanical or Automobile graduates, 2026 or 2027",
    process: ["Application review", "Design task", "Interview", "Offer"],
  },
  {
    id: "CO-204",
    companyId: "C-04",
    title: "Operations Associate",
    type: "Job",
    degrees: ["B.Com", "BBA", "Any degree"],
    skills: ["Excel", "Communication"],
    location: "Mumbai",
    mode: "On-site",
    duration: "Full time",
    stipend: "₹4.2 LPA",
    vacancies: 6,
    deadline: "31 Jan 2027",
    eligibility: "Graduates with 0–2 years of experience",
    process: ["Application review", "Aptitude test", "Two interviews", "Offer"],
  },
  {
    id: "CO-205",
    companyId: "C-05",
    title: "Product Design Intern",
    type: "Internship",
    degrees: ["B.Des", "B.E. / B.Tech"],
    skills: ["Figma", "User research"],
    location: "Hyderabad",
    mode: "Hybrid",
    duration: "6 months",
    stipend: "₹22,000 / month",
    vacancies: 1,
    deadline: "25 Jan 2027",
    eligibility: "Final year students with a portfolio",
    process: ["Portfolio review", "Design exercise", "Interview"],
  },
  {
    id: "CO-206",
    companyId: "C-06",
    title: "Field Research Trainee",
    type: "Training",
    degrees: ["B.Sc Agriculture", "B.Sc Botany"],
    skills: ["Field sampling", "Tamil"],
    location: "Coimbatore",
    mode: "On-site",
    duration: "3 months",
    stipend: "₹15,000 / month",
    vacancies: 5,
    deadline: "10 Feb 2027",
    eligibility: "Agriculture or life science students",
    process: ["Application review", "Field interview"],
  },
  {
    id: "CO-207",
    companyId: "C-07",
    title: "Video Editor Apprentice",
    type: "Apprenticeship",
    degrees: ["Any degree"],
    skills: ["Premiere Pro", "After Effects"],
    location: "Remote",
    mode: "Remote",
    duration: "6 months",
    stipend: "₹12,000 / month",
    vacancies: 2,
    deadline: "05 Feb 2027",
    eligibility: "Portfolio of two edited videos",
    process: ["Portfolio review", "Paid test edit", "Interview"],
  },
  {
    id: "CO-208",
    companyId: "C-08",
    title: "Content and Community Intern",
    type: "Internship",
    degrees: ["Any degree"],
    skills: ["Writing", "Social media"],
    location: "Pune",
    mode: "Hybrid",
    duration: "3 months",
    stipend: "₹10,000 / month",
    vacancies: 2,
    deadline: "15 Feb 2027",
    eligibility: "Students in any year",
    process: ["Writing sample", "Interview"],
  },
];

export const CERTIFICATES: CertificateRecord[] = [
  {
    code: "ARV-CERT-2026-000118",
    status: "verified",
    holder: "A. Sharma",
    issuer: "Nexa Academy",
    programme: "Full-stack Development Bootcamp",
    issuedOn: "18 Nov 2026",
    validTill: "Lifetime",
    kind: "Course completion",
  },
  {
    code: "ARV-CERT-2026-000204",
    status: "verified",
    holder: "R. Iyer",
    issuer: "AARVETHU",
    programme: "Student Membership — B.Tech CSE",
    issuedOn: "02 Oct 2026",
    validTill: "31 Jul 2027",
    kind: "Student membership",
  },
  {
    code: "ARV-CERT-2026-000311",
    status: "verified",
    holder: "M. Nair",
    issuer: "Numerix",
    programme: "Data Analytics with Python",
    issuedOn: "14 Sep 2026",
    validTill: "Lifetime",
    kind: "Course completion",
  },
  {
    code: "ARV-CERT-2026-000077",
    status: "revoked",
    holder: "S. Kumar",
    issuer: "Craft & Code",
    programme: "UI/UX Design Fellowship",
    issuedOn: "01 Aug 2026",
    validTill: "Revoked",
    kind: "Course completion",
  },
];

const CERTIFICATE_CODE = /^ARV-CERT-\d{4}-\d{6}$/;

export function isCertificateCode(code: string): boolean {
  return CERTIFICATE_CODE.test(code.trim().toUpperCase());
}

export function lookupCertificate(code: string): CertificateRecord | null {
  const normalised = code.trim().toUpperCase();
  return CERTIFICATES.find((c) => c.code === normalised) ?? null;
}

export function inr(value: number): string {
  if (value === 0) return "Free";
  return `₹${value.toLocaleString("en-IN")}`;
}

export function companyById(id: string): CareerCompany | undefined {
  return CAREER_COMPANIES.find((c) => c.id === id);
}
