 // india.ts — shared reference constants for location cascades.
 // Ported from reference/aarvethu-app-v8.html (INDIA_STATES, DISTRICTS_BY_STATE,
 // OWNERSHIP_TYPES). Used by profile cascades, GeoLocateButton, and the search
 // filters. STREAM_DEGREE_COURSE was RETIRED (migration 086, 2026-10-16): the
 // course vocabulary is platform-owned and served by GET /course-definitions —
 // read it through hooks.ts' useCourseDefinitions(). Do not reintroduce it as a
 // data source. Mirror of client/web/src/lib/india.ts.

 export const INDIA_STATES = [
   'Andhra Pradesh',
   'Arunachal Pradesh',
   'Assam',
   'Bihar',
   'Chhattisgarh',
   'Delhi',
   'Goa',
   'Gujarat',
   'Haryana',
   'Himachal Pradesh',
   'Jharkhand',
   'Karnataka',
   'Kerala',
   'Madhya Pradesh',
   'Maharashtra',
   'Manipur',
   'Meghalaya',
   'Mizoram',
   'Nagaland',
   'Odisha',
   'Punjab',
   'Rajasthan',
   'Sikkim',
   'Tamil Nadu',
   'Telangana',
   'Tripura',
   'Uttar Pradesh',
   'Uttarakhand',
   'West Bengal',
 ];

 // Districts keyed by state (representative subset — reference is illustrative).
export const DISTRICTS_BY_STATE: Record<string, string[]> = {
   'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Salem', 'Tiruchirappalli', 'Tirunelveli', 'Vellore', 'Erode'],
   Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Aurangabad', 'Thane'],
   Karnataka: ['Bengaluru', 'Mysuru', 'Hubballi', 'Mangaluru', 'Belagavi', 'Davanagere'],
   Delhi: ['New Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi'],
   'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Allahabad', 'Ghaziabad'],
   Kerala: ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kollam'],
 };

// STREAM_DEGREE_COURSE — RETIRED 2026-10-16 (migration 086).
 // The degree/branch vocabulary is now platform-owned and served by
 // GET /course-definitions through features/student/hooks.ts' useCourseDefinitions().
 // Do not reintroduce a static stream→degree→course map: the regex-classified
 // free text it fed is the root cause of the search filter/count conflict. The
 // web copy of this map was deleted the same day; the mobile copy followed via
 // the mobile parity port (client/mobile/src/lib/course-taxonomy.ts).

 // OWNERSHIP_TYPES — search filter options.
 export const OWNERSHIP_TYPES = ['Government', 'Private', 'Deemed University', 'Autonomous'];

 // INSTITUTION_TYPES — reference partner form options (aarvethu-app-v8.html:59).
 export const INSTITUTION_TYPES = [
   'Engineering College',
   'Arts & Science College',
   'Medical College',
   'Dental College',
   'Pharmacy College',
   'Nursing College',
   'Law College',
   'Agriculture College',
   'Veterinary College',
   'Polytechnic',
   'Architecture College',
   'Management College',
   'Hotel Management College',
   'Teacher Education College',
   'Design College',
   'Fashion College',
   'Allied Health Sciences College',
   'Physiotherapy College',
   'Paramedical College',
   'Computer/IT College',
   'University',
   'Deemed University',
   'Autonomous College',
   'Government College',
   'Private College',
   'Other Higher Education Institution',
 ];

 // PARTNER_OWNERSHIP_TYPES — reference partner form ownership options
 // (aarvethu-app-v8.html:60).
export const PARTNER_OWNERSHIP_TYPES = ['Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other'];
export const DISTRICTS = DISTRICTS_BY_STATE;
