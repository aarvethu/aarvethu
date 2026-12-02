/** Crawling is not access control; these routes already enforce their own session rules. */
export const ACCOUNT_ONLY_SEARCH_PATHS = [
  '/admin/dashboard', '/applications', '/apply', '/college/dashboard',
  '/college/onboarding', '/compare', '/cutoff-predictor', '/dashboard',
  '/guide/dashboard', '/guidelines', '/passport', '/profile', '/saved-colleges', '/search',
  '/superadmin', '/supportadmin', '/support/dashboard', '/verify-mobile', '/register',
] as const;

export function accountSearchMeta(path: string) {
  return ACCOUNT_ONLY_SEARCH_PATHS.some((entry) => entry === path)
    ? [{ name: 'robots', content: 'noindex, follow' }]
    : [];
}