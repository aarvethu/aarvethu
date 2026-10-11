import type { MetadataRoute } from 'next';
import { getPublicCollegeSitemap } from '@/lib/public-catalog';
import { absoluteUrl } from '@/lib/site-url';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/about'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/guides'), changeFrequency: 'monthly', priority: 0.8 },
    { url: absoluteUrl('/partner'), changeFrequency: 'monthly', priority: 0.8 },
    { url: absoluteUrl('/partner/founding100'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/terms'), changeFrequency: 'yearly', priority: 0.2 },
    { url: absoluteUrl('/refund-policy'), changeFrequency: 'yearly', priority: 0.2 },
  ];
  const colleges = await getPublicCollegeSitemap();
  return [
    ...staticPages,
    ...colleges.map((college) => ({
      url: absoluteUrl(`/colleges/${college.seo_slug}`),
      lastModified: new Date(college.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
