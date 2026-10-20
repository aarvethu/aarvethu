import type {LinkingOptions} from '@react-navigation/native';

/** Deep-link parity for web query intent: routes carry tab/focus/guide params. */
export const linking: LinkingOptions<any> = {
  prefixes: ['aarvethu://', 'https://app.aarvethu.in/'],
  config: {screens: {Portal: {screens: {StudentPortal: {screens: {Home: 'dashboard', Search: {path: 'search', parse: {query: String, state: String, category: String, degree: String, branch: String}}, Compare: 'compare', Applications: {path: 'applications', parse: {tab: String, focus: String, pay: String}}, Profile: {path: 'profile', parse: {tab: String}}}}, CutoffPredictor: 'cutoff-predictor', SavedColleges: 'saved-colleges', Guides: {path: 'guides', parse: {guide: String, collegeId: String}}, Guidelines: 'guidelines'}}, CollegeProfile: 'colleges/:id', Apply: 'apply/:collegeId', Chat: 'chats/:id'}},
};
