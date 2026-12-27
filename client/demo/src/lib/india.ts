// india.ts — shared reference constants for location/preference cascades.
// Ported from reference/aarvethu-app-v8.html (INDIA_STATES, DISTRICTS_BY_STATE,
// OWNERSHIP_TYPES). Used by profile cascades, GeoLocateButton, and the search
// filters.
//
// Course/degree vocabulary deliberately does NOT live here any more — see the
// retired STREAM_DEGREE_COURSE note below and read the platform-owned taxonomy
// from GET /api/course-definitions instead.
 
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
 
  // INDIA_STATES_AND_UTS — the full 28 states + 8 union territories (Delhi is
  // already in INDIA_STATES). Added 2026-10-11 for the landing hero location
  // dropdown; INDIA_STATES itself is left untouched because profile forms,
  // partner registration and GeoLocate depend on its exact 28-row shape.
  export const INDIA_STATES_AND_UTS = [
    ...INDIA_STATES,
    'Andaman and Nicobar Islands',
    'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu',
    'Jammu and Kashmir',
    'Ladakh',
    'Lakshadweep',
    'Puducherry',
  ].sort();
 
  // Districts keyed by state (representative subset — reference is illustrative).
 export const DISTRICTS_BY_STATE: Record<string, string[]> = {
   'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Salem', 'Tiruchirappalli', 'Tirunelveli', 'Vellore', 'Erode'],
   Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Aurangabad', 'Thane'],
   Karnataka: ['Bengaluru', 'Mysuru', 'Hubballi', 'Mangaluru', 'Belagavi', 'Davanagere'],
   Delhi: ['New Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi'],
   'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Allahabad', 'Ghaziabad'],
   Kerala: ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kollam'],
 };
 
 // STREAM_DEGREE_COURSE — stream -> degrees -> courses cascade.
//
// RETIRED 2026-10-16 (server migration 086, strict course taxonomy). It was a
// hand-maintained copy of the course vocabulary living in the client while the
// real vocabulary lived in college-typed free text, so the two drifted: a
// student could pick "Engineering → B.Tech → Computer Science" and be matched
// against a college whose course said "CSE Dept". The vocabulary is now
// platform-owned and served by GET /api/course-definitions — read it through
// hooks/use-course-definitions.ts (useCourseDefinitions / degreesIn /
// branchesForDegree). It is kept here only as a commented reference for the
// grouping it implied; do not reintroduce it as a data source.

 // OWNERSHIP_TYPES — search filter options.
 export const OWNERSHIP_TYPES = ['Government', 'Private', 'Deemed University', 'Autonomous'];
 
// INSTITUTION_TYPES was removed (2026-10-10): the partner/registration pickers
// now read the admin-managed taxonomy via useCollegeCategories(), server-seeded
// from these same values (migration 074). `institution_type` survives only as the
// derived primary-category mirror (docs/db-schema.md §16.3).


 // PARTNER_OWNERSHIP_TYPES — reference partner form ownership options
 // (aarvethu-app-v8.html:60).
 export const PARTNER_OWNERSHIP_TYPES = ['Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other'];
