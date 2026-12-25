import type { MetadataRoute } from 'next';
import { getPublicCareerHubEnabled, getPublicCollegeSitemap } from '@/lib/public-catalog';
import { absoluteUrl } from '@/lib/site-url';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A standalone, indexable URL per legal document (user-directed 2026-10-13).
  // The Privacy Notice, Fee & Charges and Service Levels were previously
  // unreachable as documents of their own — the DPDP text lived as a heading
  // inside the Terms row, so it had no URL to cite, no sitemap entry and nothing
  // a consent checkbox could point at. Contact, FAQs and How It Works close the
  // remaining gaps an anonymous visitor had (the only help page, /guidelines, is
  // student-gated).
  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/about'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/guides'), changeFrequency: 'monthly', priority: 0.8 },
    { url: absoluteUrl('/partner'), changeFrequency: 'monthly', priority: 0.8 },
    { url: absoluteUrl('/partner/founding100'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/learning'), changeFrequency: 'weekly', priority: 0.8 },
    { url: absoluteUrl('/membership'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/verify'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absoluteUrl('/how-it-works'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/faqs'), changeFrequency: 'monthly', priority: 0.6 },
    { url: absoluteUrl('/contact'), changeFrequency: 'monthly', priority: 0.5 },
    { url: absoluteUrl('/terms'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absoluteUrl('/privacy'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absoluteUrl('/refund-policy'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absoluteUrl('/fees'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absoluteUrl('/support-sla'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absoluteUrl('/guide-agreement'), changeFrequency: 'yearly', priority: 0.2 },
  ];
  const [colleges, careerHubEnabled] = await Promise.all([
    getPublicCollegeSitemap(),
    getPublicCareerHubEnabled(),
  ]);
  return [
    ...staticPages,
    ...(careerHubEnabled
      ? [{ url: absoluteUrl('/careers'), changeFrequency: 'weekly' as const, priority: 0.8 }]
      : []),
    ...colleges.map((college) => ({
      url: absoluteUrl(`/colleges/${college.seo_slug}`),
      lastModified: new Date(college.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
