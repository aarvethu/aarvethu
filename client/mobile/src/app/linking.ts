import type {LinkingOptions} from '@react-navigation/native';
const num = (value: string) => {const n = Number(value); return Number.isFinite(n) ? n : undefined;};
const flag = (value: string) => ['1', 'true'].includes(value);

/** Deep-link parity for web query intent: routes carry tab/focus/guide params
 *  plus every search filter the web honors (query/state/ownership/
 *  institutionType/category/sort/minFee/maxFee/courseLevel/degree/branch/
 *  hostel/openOnly/availOnly), so a shared URL loses no filter on either side. */
export const linking: LinkingOptions<any> = {
  prefixes: ['aarvethu://', 'https://app.aarvethu.in/'],
  config: {screens: {Portal: {screens: {StudentPortal: {screens: {Home: 'dashboard', Search: {path: 'search', parse: {query: String, state: String, ownership: String, institutionType: String, category: String, sort: String, minFee: num, maxFee: num, courseLevel: String, degree: String, branch: String, hostel: flag, openOnly: flag, availOnly: flag}}, Compare: 'compare', Applications: {path: 'applications', parse: {tab: String, focus: String, pay: String}}, Profile: {path: 'profile', parse: {tab: String}}}}, CutoffPredictor: 'cutoff-predictor', SavedColleges: 'saved-colleges', Guides: {path: 'guides', parse: {guide: String, collegeId: String}}, Guidelines: 'guidelines'}}, CollegeProfile: 'colleges/:id', Apply: 'apply/:collegeId', Chat: 'chats/:id'}},
};
