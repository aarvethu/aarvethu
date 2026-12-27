// Ambient bridge: `@playwright/test` is installed under client/web (the repo
// has no e2e-local node_modules). Dynamic import types point at the real
// installed Playwright test types so tsc run from client/web resolves them.
declare module '@playwright/test' {
  export const test: typeof import('../../client/web/node_modules/playwright/types/test').test;
  export const expect: typeof import('../../client/web/node_modules/playwright/types/test').expect;
  export type Page = import('../../client/web/node_modules/playwright/types/test').Page;
  export type Locator = import('../../client/web/node_modules/playwright/types/test').Locator;
  export type Browser = import('../../client/web/node_modules/playwright/types/test').Browser;
  export type BrowserContext = import('../../client/web/node_modules/playwright/types/test').BrowserContext;
}
