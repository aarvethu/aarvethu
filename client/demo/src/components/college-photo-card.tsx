// college-photo-card.tsx — shared photo college card (extracted from the home
// page "Popular Colleges" rail, §6.1c). One rich card used by:
//   • home page Popular Colleges rail
//   • student dashboard "Recommended For You" grid (§6.1e)
//   • search results grid
// Renders a deterministic stock campus photo, a derived badge, real
// ownership/NAAC pills, real courses_count + reviews_count stats, and a View
// Details CTA. Optional heart-save overlay (used on the dashboard) toggles via
// useToggleSave — the single mutation path.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import type { CollegeCard } from '@/hooks/use-colleges';
import { collegeImage, campusPhoto } from '@/lib/campus-photo';
import { useStudentProfile, useToggleSave, useToggleCompare } from '@/features/student/hooks';
import { useToast } from '@/lib/toast-context';
import { fetchCollegeDetail } from '@/hooks/use-college-detail';
import { useAuth } from '@/lib/auth-context';
import { useFireLead } from '@/features/guide/hooks';
import { hasSessionCookie } from '@/lib/session-cookie';

const BADGE_VIOLET = '#7C3AED';

// Deterministic badge derived from REAL card fields (doc §6.1c).
function cardBadge(c: CollegeCard): { label: string; color: string; icon: React.ReactNode } {
  if (c.sponsored) return { label: 'Sponsored', color: T.action, icon: <I.GraduationCap size={13} /> };
  if (c.has_open_drive) return { label: 'Trending', color: BADGE_VIOLET, icon: <I.Trend size={13} /> };
  if (c.score === 0) return { label: 'Top Rated', color: T.action, icon: <I.Star size={13} /> };
  return { label: 'Top Choice', color: T.action, icon: <I.Star size={13} /> };
}

export const CollegePhotoCard: React.FC<{
  college: CollegeCard;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  sizes?: string;
  showHeart?: boolean;
  onView?: () => void;
}> = ({
  college,
  className = '',
  imgClassName = '',
  priority = false,
  sizes = '(max-width:640px) 100vw, (max-width:1024px) 50vw, 33vw',
  showHeart = false,
  onView,
}) => {
  const router = useRouter();
  const { user } = useAuth();
  const fireLead = useFireLead();
  const queryClient = useQueryClient();
  const toggleSave = useToggleSave();
  const toggleCompare = useToggleCompare();
  const { notify } = useToast();
  // Authenticated read: never fire GET /student/profile on a public route.
  // hasSessionCookie() is the cheap local heuristic every other student surface
  // gates on (dashboard.tsx, college-area.tsx, score-badge.tsx); without it this
  // shared card emits an anonymous 401 → /auth/refresh pair on /, /search, etc.
  const hasSession = hasSessionCookie();
  const { data: profileData } = useStudentProfile(hasSession);
  const saved = (profileData?.saved_colleges || []).includes(college.id);
  const inCompare = (profileData?.compare_list || []).includes(college.id);
  const [imgSrc, setImgSrc] = useState(() => collegeImage(college.id, college.image_url));
  const badge = cardBadge(college);
  const isInfoListing = college.listing_type === 'information_listing';
  const goApply = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    router.push(`/apply?collegeId=${college.id}`);
  };
  const goGuidance = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    router.push(`/guides?collegeId=${encodeURIComponent(college.id)}`);
  };
  const navigate = onView ?? (() => router.push(`/colleges/${college.seo_slug || college.id}`));
  const goView = () => {
    if (user?.role === 'student') fireLead.mutate({ collegeId: college.id });
    navigate();
  };
  const prefetch = () => queryClient.prefetchQuery({
    queryKey: ['college', college.id],
    queryFn: () => fetchCollegeDetail(college.id),
    staleTime: 5 * 60_000,
  });

  const onSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleSave.mutate(college.id, {
      onSuccess: () => {
        if (!saved) {
          notify('College saved.');
          return;
        }
        // Undo keeps the card in place instead of a silent, permanent removal.
        notify('Removed from saved colleges.', 'info', {
          actionLabel: 'Undo',
          onAction: () => toggleSave.mutate(college.id),
        });
      },
    });
  };

  const onCompare = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleCompare.mutate(college.id, {
      onSuccess: (res) => {
        if (res && 'full' in res && res.full) notify('Up to 5 colleges can be compared.');
        else if (res && 'removed' in res) notify('Removed from comparison.');
        else notify('Added to comparison.');
      },
    });
  };

  return (
    <article
      className={`student-card-hover flex flex-col cursor-pointer overflow-hidden rounded-2xl border-0 bg-lumina-card text-lumina-foreground shadow-[var(--lumina-card-shadow)] outline-none hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 ${className}`}
      onClick={goView}
      onPointerEnter={prefetch}
      onTouchStart={prefetch}
      onFocus={prefetch}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          goView();
        }
      }}
      role="link"
      tabIndex={0}
    >
      <div className="college-card-media relative">
        <Image
          src={imgSrc}
          alt={college.name}
          fill
          sizes={sizes}
          className={`object-cover ${imgClassName}`}
          priority={priority}
          onError={() => setImgSrc(campusPhoto(college.id) === imgSrc ? '/images/hero-campus.webp' : campusPhoto(college.id))}
        />
        <span
          className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shadow-sm"
          style={{ background: 'rgba(255,255,255,0.95)', color: T.ink }}
        >
          <span style={{ color: badge.color }}>{badge.icon}</span>
          {badge.label}
        </span>
        {showHeart && (
          <button
            onClick={onSave}
            className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2"
            style={{ background: saved ? T.action : 'rgba(255,255,255,0.9)' }}
            aria-label={saved ? 'Remove from saved colleges' : 'Save college'}
          >
            <I.Heart size={15} color={saved ? '#fff' : T.action} fill={saved ? '#fff' : 'none'} />
          </button>
        )}
      </div>
      <div className="p-4 flex flex-1 flex-col gap-2">
        <p className="font-bold text-[15px] leading-tight line-clamp-2 min-h-[2.5rem]">{college.name}</p>
        <p className="text-xs flex items-center gap-1" style={{ color: T.body }}>
          <I.MapPin size={13} color={T.trust} /> {college.city}, {college.state}
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(0,82,204,0.08)', color: T.trust }}>
            {college.ownership}
          </span>
          {college.naac && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: `${T.growth}1f`, color: T.growthInk }}>
              NAAC {college.naac}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 mt-1">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: C.bubble }}>
              <I.BookOpen size={14} color={T.trust} />
            </span>
            <div>
              <p className="font-bold text-sm leading-none" style={{ color: T.ink }}>{college.courses_count ?? 0}+</p>
              <p className="text-[10px] mt-0.5" style={{ color: T.muted }}>Courses</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: C.bubble }}>
              <I.Users size={14} color={T.action} />
            </span>
            <div>
              <p className="font-bold text-sm leading-none" style={{ color: T.ink }}>{college.reviews_count}+</p>
              <p className="text-[10px] mt-0.5" style={{ color: T.muted }}>Reviews</p>
            </div>
          </div>
        </div>
        <div className="mt-auto space-y-2 pt-2">
          <div className="flex gap-2">
            {isInfoListing ? (
              <Btn tone="action" className="flex-1" onClick={goGuidance}>
                Get Free Guidance
              </Btn>
            ) : (
              <>
                <Btn tone="action" className="flex-1" onClick={goApply}>
                  Apply Now
                </Btn>
                <Btn variant="outline" tone="trust" className="flex-1" onClick={goGuidance}>
                  Get Free Guidance
                </Btn>
              </>
            )}
          </div>
          {isInfoListing && (
            <p className="text-center text-[11px] leading-snug" style={{ color: T.muted }}>
              Direct online admission unavailable
            </p>
          )}
          <div className="flex items-center justify-between">
            <button
              onClick={(event) => {
                event.stopPropagation();
                goView();
              }}
              className="text-xs font-medium rounded-lg px-1 py-1 outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary"
              style={{ color: T.trust }}
            >
              View details →
            </button>
            <button
              onClick={onCompare}
              className="text-xs font-medium rounded-xl px-2.5 min-h-[44px] outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2"
              style={{
                background: inCompare ? `${T.growth}22` : `${T.border}66`,
                color: inCompare ? T.growth : T.ink,
              }}
            >
              {inCompare ? '✓ Compared' : '+ Compare'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
