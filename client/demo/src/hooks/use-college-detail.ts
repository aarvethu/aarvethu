 // use-college-detail.ts — TanStack Query hook for the catalog domain.
 // GET /colleges/:id — full read-side college profile (non-mocked, from PostgreSQL).
 // Mirrors the backend catalog.CollegeDetail DTO in server/internal/domain/catalog/model.go.
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 export interface CollegeLegal {
   aishe: string;
   ugc: string;
   aicte: string;
   naac: string;
   nba: string;
   nirf: string;
   affiliation_number: string;
   validity: string;
 }
 
 export interface CollegeRepresentative {
   name: string;
   designation: string;
   email: string;
   mobile: string;
   department: string;
 }
 
 export interface CollegeBankDetails {
   account_name: string;
   account_number: string;
   ifsc: string;
 }
 
 export interface CollegeInfra {
   campus_area: string;
   buildings?: number;
   classrooms?: number;
   labs?: number;
   library: boolean;
   hostel_boys: boolean;
   hostel_girls: boolean;
   cafeteria: boolean;
   sports: boolean;
   gym: boolean;
   auditorium: boolean;
   medical: boolean;
   transport: boolean;
   wifi: boolean;
   accessibility: boolean;
   parking: boolean;
 }
 
 export interface CollegeAdmission {
   eligibility: string;
   entrance_exam: string;
   merit_criteria: string;
   cutoff: string;
   counselling: string;
   required_documents: string;
   application_fee?: number;
   admission_fee?: number;
   selection_process: string;
   interview: string;
   deadline: string;
   refund_cancellation: string;
   admission_cancellation_days?: number;
 }
 
 export interface CollegePlacement {
   percentage: number;
   avg_package?: number;
   median_package?: number;
   highest_package?: number;
   lowest_package?: number;
   students_placed?: number;
   recruiters: string[];
   year: string;
   training_mock_interviews: boolean;
   training_resume_support: boolean;
   training_aptitude: boolean;
   training_soft_skills: boolean;
   training_industry_interaction: boolean;
 }
 
 export interface CollegeHostel {
   boys_available: boolean;
   boys_capacity?: number;
   boys_room_types: string[];
   girls_available: boolean;
   girls_capacity?: number;
   girls_room_types: string[];
   fee?: number;
   deposit?: number;
   mess_fee?: number;
   electricity: string;
   laundry: boolean;
   amenities: string[];
   visitor_rules: string;
   curfew: string;
   distance_from_academic: string;
   last_updated: string;
   verification_status: string;
 }
 
 export interface CollegeFoodMenu {
   day: string;
   breakfast: string;
   lunch: string;
   snacks: string;
   dinner: string;
 }
 
 export interface CollegeFood {
   options: string[];
   last_updated: string;
   menu: CollegeFoodMenu[];
 }
 
 export interface CourseFees {
   tuition: number;
   admission: number;
   exam: number;
   hostel: number;
   mess: number;
   other: number;
   total: number;
   installments: string;
   refund_policy: string;
   scholarship: string;
 }
 
/**
   * A college's course. The identity triple (degree + branch + shortform) is
   * platform-owned (migration 086): it comes from the catalog.course_definitions
   * row this course points at, and `name` is derived from degree + shortform —
   * never typed by the college. See hooks/use-course-definitions.ts.
   */
  export interface CourseDetail {
    id: string;
    college_id: string;
    course_code: string;
    /** The chosen definition; the authoritative identity. */
    course_definition_id: string;
    name: string;
    degree: string;
    branch: string;
    shortform: string;
    /** 'ug' | 'pg' | 'diploma' | 'phd' — drives the search level filter. */
    level: string;
    duration: string;
    study_mode: string;
    eligibility: string;
    exam: string;
    admission_route: string;
    /**
     * @deprecated Pre-086 free-text identity. Use `branch`. Still returned for
     * one release so a cached pre-cutover bundle renders instead of a blank line.
     */
    department?: string;
    /** @deprecated Always empty in practice; use `branch`. */
    specialization?: string;
    seats_total: number;
    seats_remaining: number;
    seat_status: string;
    admission_open: boolean;
    app_start: string;
    app_deadline: string;
    course_start: string;
    archived: boolean;
    fees: CourseFees;
  }
 
 export interface ReviewDetail {
   id: string;
   college_id: string;
   student_email: string;
   status: string;
   rating_academics: number;
   rating_faculty: number;
   rating_infrastructure: number;
   rating_hostel: number;
   rating_food: number;
   rating_placement: number;
   rating_campus_life: number;
   rating_value: number;
   text: string;
   college_response?: string;
   date: string;
 }

export interface CollegePhoto {
  id: string;
  url: string;
  position: number;
}
 
export interface CollegeDetail {
  id: string;
  seo_slug: string;
   college_code: string;
   name: string;
   short_name: string;
   institution_type: string;
   ownership: string;
   state: string;
   city: string;
   district: string;
   locality: string;
   pin: string;
   address: string;
   website: string;
   official_email: string;
   official_phone: string;
   alt_phone: string;
   established_year?: number;
   partner_status: string;
   // V4.0 §13 (migration 097): drives the profile CTA variant.
   listing_type?: 'verified_partner' | 'information_listing';
   is_published?: boolean;
   rating: number;
   reviews_count: number;
   score: number;
   sponsored: boolean;
   min_tuition?: number;
   startup_flags: Record<string, unknown>;
   career_flags: Record<string, unknown>;
   industry_flags: Record<string, unknown>;
  panorama_scenes: string[];
  scholarships: string;
  correction_note?: string;
  suspend_reason?: string;
  // Phase C public social-proof aggregates (migration 023 fn).
  applications_30d?: number;
  views_30d?: number;
  courses_count?: number;
  has_open_drive?: boolean;
  // Profile content (migration 031/032) — image-ditto profile-tab rebuild.
  description: string;
  students_count?: number;
  linkedin_url: string;
  twitter_url: string;
  instagram_url: string;
  youtube_url: string;
  facebook_url: string;
	  image_url: string;
	  logo_url: string;
	  photos: CollegePhoto[];
  updated_at: string;

  // Campus 360° (migration 114). All optional — when no embed URL and no
  // key-based source exists the profile hides the 360° tab entirely.
  street_view_embed_url?: string;
  street_view_pano_id?: string;
  street_view_heading?: number;
  street_view_pitch?: number;
  campus_latitude?: number;
  campus_longitude?: number;
 
   legal?: CollegeLegal;
   representative?: CollegeRepresentative;
   bank_details?: CollegeBankDetails;
   infra?: CollegeInfra;
   admission?: CollegeAdmission;
   placement?: CollegePlacement;
   hostel?: CollegeHostel;
   food?: CollegeFood;
   courses: CourseDetail[];
   reviews: ReviewDetail[];
 }
 
export async function fetchCollegeDetail(id: string): Promise<CollegeDetail> {
  const res = await api<{ college: CollegeDetail }>(`/colleges/${encodeURIComponent(id)}`);
  return res.college;
}

 // useCollegeDetail fetches the full profile for one college.
 // When the college does not resolve (404), the query errors and the page shows
 // the "not found" state.
export function useCollegeDetail(id: string, initialData?: CollegeDetail) {
  return useQuery<CollegeDetail>({
    queryKey: ['college', id],
    queryFn: () => fetchCollegeDetail(id),
    enabled: !!id,
    initialData,
    staleTime: 5 * 60_000,
  });
}
