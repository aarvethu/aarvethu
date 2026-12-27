import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import CollegeProfilePage from './college-profile-client';
import { getPublicCollege } from '@/lib/public-catalog';
import { absoluteUrl } from '@/lib/site-url';

export const revalidate = 300;

type PageProps = { params: Promise<{ id: string }> };

function descriptionFor(college: NonNullable<Awaited<ReturnType<typeof getPublicCollege>>>): string {
  const intro = college.description.replace(/\s+/g, ' ').trim();
  const facts = [college.city, college.state, college.institution_type, college.ownership].filter(Boolean).join(', ');
  return `${college.name} in ${facts}. ${intro}`.trim().slice(0, 160);
}

function collegeSchema(college: NonNullable<Awaited<ReturnType<typeof getPublicCollege>>>) {
  const url = absoluteUrl(`/colleges/${college.seo_slug}`);
  const entity: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: college.name,
    url,
    address: {
      '@type': 'PostalAddress',
      streetAddress: college.address || undefined,
      addressLocality: college.city,
      addressRegion: college.state,
      postalCode: college.pin || undefined,
      addressCountry: 'IN',
    },
    description: college.description || undefined,
    foundingDate: college.established_year ? String(college.established_year) : undefined,
    sameAs: [college.website, college.linkedin_url, college.instagram_url, college.youtube_url, college.facebook_url].filter(Boolean),
  };

  if (college.reviews_count > 0 && college.rating > 0) {
    entity.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: college.rating,
      reviewCount: college.reviews_count,
    };
  }

  const courses = college.courses.map((course) => ({
    '@type': 'Course',
    name: course.name,
    description: `${course.degree} programme in ${course.name} at ${college.name}.`,
    provider: { '@type': 'EducationalOrganization', name: college.name, url },
  }));

  return courses.length ? [entity, ...courses] : entity;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const college = await getPublicCollege(id);
  if (!college) return { title: 'College not found', robots: { index: false, follow: false } };

  const title = `${college.name} in ${college.city}, ${college.state} | Courses, Fees & Admissions`;
  const description = descriptionFor(college);
  const canonical = `/colleges/${college.seo_slug}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: 'website',
      title,
      description,
      url: canonical,
      images: [{ url: `${canonical}/opengraph-image`, width: 1200, height: 630, alt: `${college.name} college profile` }],
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function CollegePage({ params }: PageProps) {
  const { id } = await params;
  const college = await getPublicCollege(id);
  if (!college) notFound();
  if (id !== college.seo_slug) permanentRedirect(`/colleges/${college.seo_slug}`);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collegeSchema(college)).replace(/</g, '\\u003c') }} />
      <CollegeProfilePage params={{ id: college.id }} initialCollege={college} />
    </>
  );
}
