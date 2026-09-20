import Image from 'next/image';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { collegeImage } from '@/lib/campus-photo';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function ProfileHero({ college, saved, comparing, onSave, onCompare, onApply, onGallery }: {
  college: CollegeDetail; saved: boolean; comparing: boolean; onSave: () => void; onCompare: () => void; onApply: () => void; onGallery: () => void;
}) {
  const photos = college.photos || [];
  const images = [college.image_url, ...photos.map((photo) => photo.url)].filter(Boolean);
  const display = images.length ? images : [collegeImage(college.id), collegeImage(`${college.id}-2`), collegeImage(`${college.id}-3`)];
  const initials = (college.short_name || college.name).split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase();
  return <StudentCard className="mb-5 p-4 sm:p-6">
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)] lg:items-stretch">
      <div className="flex min-w-0 flex-col justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lumina-border bg-lumina-card text-2xl font-bold text-lumina-primary">
            {college.logo_url ? <Image src={college.logo_url} alt={`${college.name} logo`} fill sizes="96px" className="object-contain p-2" /> : initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-semibold text-lumina-foreground">{college.name}</h1>{college.partner_status === 'verified' && <StudentBadge variant="success"><I.ShieldCheck size={13} /> Verified</StudentBadge>}{college.sponsored && <StudentBadge variant="warning">Sponsored</StudentBadge>}</div>
            <p className="mt-2 flex flex-wrap items-center gap-1 text-sm text-lumina-muted-foreground"><I.MapPin size={14} /> {college.city}, {college.state}{college.established_year ? ` · Est. ${college.established_year}` : ''}{college.ownership ? ` · ${college.ownership}` : ''}</p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">{college.institution_type}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><span className="flex items-center gap-1 font-semibold text-lumina-foreground"><I.Star size={14} fill="currentColor" /> {college.rating || '—'} <span className="font-normal text-lumina-muted-foreground">({college.reviews_count} reviews)</span></span><StudentBadge variant="info" appearance="solid">AARVETHU {college.score}/100</StudentBadge></div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2"><Btn variant="outline" tone="trust" onClick={onSave}>{saved ? '★ Saved' : '☆ Save'}</Btn><Btn variant="outline" tone="growth" onClick={onCompare}>{comparing ? '✓ Comparing' : '+ Compare'}</Btn><Btn tone="action" onClick={onApply}>Apply Now <span aria-hidden>→</span></Btn></div>
      </div>
      <button type="button" onClick={onGallery} className="grid min-h-[260px] grid-cols-[2fr_1fr] grid-rows-2 gap-2 overflow-hidden rounded-2xl text-left" aria-label="Open college gallery">
        <span className="relative row-span-2"><Image src={display[0]} alt={`${college.name} campus`} fill priority sizes="(max-width:1024px) 66vw, 420px" className="object-cover" /></span>
        {[display[1] || display[0], display[2] || display[0]].map((src, index) => <span key={`${src}-${index}`} className="relative overflow-hidden"><Image src={src} alt="Campus" fill sizes="220px" className="object-cover" />{index === 1 && <span className="absolute inset-0 flex items-center justify-center bg-black/45 px-2 text-center text-sm font-bold text-white">{photos.length ? `+${photos.length} Photos` : 'Representative campus images'}</span>}</span>)}
      </button>
    </div>
  </StudentCard>;
}
