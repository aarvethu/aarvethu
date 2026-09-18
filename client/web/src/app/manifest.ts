import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AARVETHU — College Admissions Platform',
    short_name: 'AARVETHU',
    description: 'Discover, compare, verify and apply to colleges across India.',
    start_url: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#062B52',
    icons: [{ src: '/icon.svg', type: 'image/svg+xml' }],
  };
}
