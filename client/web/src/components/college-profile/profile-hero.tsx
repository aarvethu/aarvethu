import Image from 'next/image';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { collegeImage } from '@/lib/campus-photo';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { ProfileStatStrip } from './profile-stat-strip';

export function ProfileHero({
  college,
  saved,
  comparing,
  onSave,
  onCompare,
  onApply,
  onSupport,
  onGallery,
  onTab,
  variant = 'public',
  editableLogo,
  editableCover,
}: {
  college: CollegeDetail;
  saved?: boolean;
  comparing?: boolean;
  onSave?: () => void;
  onCompare?: () => void;
  onApply?: () => void;
  onSupport?: () => void;
  onGallery?: () => void;
  onTab?: (tab: string) => void;
  variant?: 'public' | 'self-edit';
  editableLogo?: React.ReactNode;
  editableCover?: React.ReactNode;
}) {
  const photos = college.photos || [];
  const images = [college.image_url, ...photos.map((photo) => photo.url)].filter(Boolean);
  const display = images.length
    ? images
    : [collegeImage(college.id), collegeImage(`${college.id}-2`), collegeImage(`${college.id}-3`)];
  const initials = (college.short_name || college.name)
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

  return (
    <StudentCard className="mb-4">
      <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(400px,0.92fr)] lg:items-stretch">
        <div className="flex min-w-0 flex-col justify-between gap-5">
          <div className="flex items-start gap-4">
            {editableLogo || <div className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lumina-border bg-lumina-card text-2xl font-bold text-aarvethu-trust sm:h-32 sm:w-32">
              {college.logo_url ? (
                <Image src={college.logo_url} alt={`${college.name} logo`} fill sizes="128px" className="object-contain p-2" />
              ) : initials}
            </div>}
            <div className="min-w-0 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold leading-tight text-lumina-foreground sm:text-3xl">{college.name}</h1>
                {college.partner_status === 'verified' && <StudentBadge variant="success"><I.ShieldCheck size={13} /> Verified</StudentBadge>}
                {college.sponsored && <StudentBadge variant="warning">Sponsored</StudentBadge>}
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-lumina-muted-foreground">
                <I.MapPin size={14} className="text-aarvethu-trust" />
                <span>{college.city}, {college.state}</span>
                {college.established_year && <><span aria-hidden>·</span><span>Est. {college.established_year}</span></>}
                {college.ownership && <><span aria-hidden>·</span><span>{college.ownership}</span></>}
              </p>
              <p className="mt-1.5 text-sm text-lumina-muted-foreground">{college.institution_type}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <span className="flex items-center gap-1.5 font-semibold text-lumina-foreground">
                  <span className="text-aarvethu-action"><I.Star size={16} fill="currentColor" /></span>
                  {college.rating || '—'}
                  <span className="font-normal text-lumina-muted-foreground">({college.reviews_count} reviews)</span>
                </span>
                <StudentBadge variant="info" appearance="solid">AARVETHU {college.score}/100</StudentBadge>
              </div>
            </div>
          </div>
          {variant === 'public' && <div className="flex flex-wrap gap-2 sm:pl-36">
            <Btn variant="outline" tone="trust" onClick={onSave}><I.Bookmark size={15} className="mr-2 inline" />{saved ? 'Saved' : 'Save'}</Btn>
            <Btn variant="outline" tone="trust" onClick={onCompare}><I.Columns size={15} className="mr-2 inline" />{comparing ? 'Comparing' : 'Compare'}</Btn>
            {college.listing_type === 'information_listing' ? (
              <Btn tone="action" className="min-w-40" onClick={onSupport}>Get Free Guidance <span className="ml-2" aria-hidden>→</span></Btn>
            ) : (
              <Btn tone="action" className="min-w-40" onClick={onApply}>Apply Now <span className="ml-2" aria-hidden>→</span></Btn>
            )}
          </div>}
        </div>

        {editableCover || <button type="button" onClick={onGallery} className="grid min-h-[220px] grid-cols-[2.35fr_1fr] grid-rows-2 gap-1.5 overflow-hidden rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust" aria-label="Open college gallery">
          <span className="relative row-span-2">
            <Image src={display[0]} alt={`${college.name} campus`} fill priority sizes="(max-width:1024px) 70vw, 480px" className="object-cover" />
          </span>
          {[display[1] || display[0], display[2] || display[0]].map((src, index) => (
            <span key={`${src}-${index}`} className="relative overflow-hidden">
              <Image src={src} alt="Campus" fill sizes="190px" className="object-cover" />
              {index === 1 && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 px-2 text-center text-sm font-bold text-white">
                  {photos.length ? `+${photos.length} Photos` : 'Representative images'}
                </span>
              )}
            </span>
          ))}
        </button>}
      </div>
      <ProfileStatStrip college={college} onTab={onTab || (() => undefined)} />
    </StudentCard>
  );
}
