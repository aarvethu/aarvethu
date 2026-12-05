const configuredSiteUrl = import.meta.env.VITE_SITE_URL || 'http://localhost:3000';

export const siteUrl = new URL(configuredSiteUrl);

export function absoluteUrl(path = '/'): string {
  return new URL(path, siteUrl).toString();
}
