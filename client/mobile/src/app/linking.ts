import type {LinkingOptions} from '@react-navigation/native';

/** Deep-link parity for web query intent: routes carry tab/focus/guide params. */
export const linking: LinkingOptions<any> = {
  prefixes: ['aarvethu://', 'https://app.aarvethu.in/'],
  config: {screens: {Portal: {screens: {StudentPortal: {screens: {Home: 'dashboard', Search: 'search', Compare: 'compare', Applications: {path: 'applications', parse: {tab: String, focus: String}}, Profile: {path: 'profile', parse: {tab: String}}}}, CutoffPredictor: 'cutoff-predictor', SavedColleges: 'saved-colleges', Guides: {path: 'guides', parse: {guide: String}}, Guidelines: 'guidelines'}}, CollegeProfile: 'colleges/:id', Apply: 'apply/:collegeId', Chat: 'chats/:id'}},
};
