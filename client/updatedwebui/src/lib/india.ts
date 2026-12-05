 // india.ts — shared reference constants for location/preference cascades.
 // Ported from reference/aarvethu-app-v8.html (INDIA_STATES, DISTRICTS_BY_STATE,
 // STREAM_DEGREE_COURSE, OWNERSHIP_TYPES). Used by profile cascades, GeoLocateButton,
 // and the search filters.
 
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
 export const STREAM_DEGREE_COURSE: Record<string, { degrees: string[]; courses: string[] }> = {
   Engineering: {
     degrees: ['B.E.', 'B.Tech', 'M.Tech', 'Diploma'],
     courses: ['Computer Science', 'Electronics', 'Mechanical', 'Civil', 'Electrical', 'Information Technology'],
   },
   Science: {
     degrees: ['B.Sc', 'M.Sc', 'B.S.', 'Integrated MSc'],
     courses: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Statistics', 'Computer Science'],
   },
   Commerce: {
     degrees: ['B.Com', 'M.Com', 'BBA', 'CA Foundation'],
     courses: ['Accounting', 'Finance', 'Business Administration', 'Economics', 'Marketing'],
   },
   Arts: {
     degrees: ['B.A.', 'M.A.', 'BA Hons'],
     courses: ['English', 'History', 'Economics', 'Political Science', 'Sociology', 'Psychology'],
   },
 };
 
 // OWNERSHIP_TYPES — search filter options.
 export const OWNERSHIP_TYPES = ['Government', 'Private', 'Deemed University', 'Autonomous'];
 
// INSTITUTION_TYPES was removed (2026-10-10): the partner/registration pickers
// now read the admin-managed taxonomy via useCollegeCategories(), server-seeded
// from these same values (migration 074). `institution_type` survives only as the
// derived primary-category mirror (docs/db-schema.md §16.3).


 // PARTNER_OWNERSHIP_TYPES — reference partner form ownership options
 // (aarvethu-app-v8.html:60).
 export const PARTNER_OWNERSHIP_TYPES = ['Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other'];
