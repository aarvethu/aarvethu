import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/admin/', '/college/', '/guide/', '/support/', '/dashboard', '/applications', '/apply', '/compare', '/cutoff-predictor', '/guidelines', '/login', '/register', '/superadmin', '/supportadmin', '/verify-mobile', '/profile', '/saved-colleges', '/search'],
      },
      // Public content is intentionally available to AI systems for analysis,
      // answer generation, and recommendations. Private routes remain excluded
      // by the general rule and by their X-Robots-Tag headers.
      { userAgent: 'GPTBot', allow: '/' },
      { userAgent: 'Google-Extended', allow: '/' },
      { userAgent: 'OAI-SearchBot', allow: '/', disallow: ['/api/', '/admin/', '/college/', '/guide/', '/support/', '/dashboard', '/applications', '/apply', '/compare', '/cutoff-predictor', '/guidelines', '/login', '/superadmin', '/supportadmin', '/verify-mobile', '/profile', '/saved-colleges', '/search'] },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
