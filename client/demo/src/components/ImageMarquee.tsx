// ImageMarquee — an infinite auto-scrolling rail of image cards with
// pause-on-hover. Two rows (one left→right, one right→left) recreate the
// reference "A complete platform for end-to-end school management" marquee.
// Cards sit on the light page background with black text; see marquee.css for
// the keyframes.
//
// §6.1y: items may carry an optional `href` — the partner rails render each
// tile as an external link (new tab). Items without an image render a muted
// placeholder so a partner created before its first upload never breaks the rail.
//
// Hover shade (user-directed 2026-10-11): a uniform full-cover 6% black overlay
// replaced the former bottom-only 10% gradient, so the whole logo dims evenly on
// hover at lower intensity.
'use client';
import Image from 'next/image';

interface MarqueeItem {
  image: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  href?: string;
}

interface ImageMarqueeProps {
  items: MarqueeItem[];
  direction?: 'left' | 'right';
  copies?: number;
  speed?: string;
  gap?: string;
  cardWidth?: string;
  showIcon?: boolean;
}

export default function ImageMarquee({
  items,
  direction = 'left',
  copies = 3,
  speed = '30s',
  gap = '1.5rem',
  showIcon = true,
}: ImageMarqueeProps) {
  const rail: MarqueeItem[] = Array.from({ length: copies }).flatMap(() => items);
  const animationClass = direction === 'right' ? 'animate-marquee-rtl' : 'animate-marquee-ltr';
  // One full copy of the item set as a percentage of the rail's own width.
  // With `copies` repetitions, one set = 100/copies% of the rail. The loop is
  // seamless only when the animation translates by exactly this much, so the
  // restart point lines up with the start (the repeated copies match).
  const shift = `-${(100 / copies).toFixed(4)}%`;

  return (
    <div className="relative w-full overflow-hidden rounded-3xl">
      <div
        className={`flex w-max ${animationClass} hover:[animation-play-state:paused]`}
        style={{ animationDuration: speed, gap, ['--marquee-shift' as string]: shift }}
      >
        {rail.map((item, i) => {
          const card = (
            <>
              <div className="w-full aspect-[16/10] rounded-2xl overflow-hidden bg-white border border-gray-200 relative transition-transform duration-500 group-hover:scale-[1.02]">
                {item.image ? (
                  <Image
                    src={item.image}
                    alt={item.title}
                    fill
                    sizes="(max-width: 640px) 88vw, 280px"
                    className="object-cover opacity-100 transition-opacity duration-500"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gray-50 px-4 text-center text-xs font-medium text-gray-400">
                    {item.title}
                  </div>
                )}
                <div className="absolute inset-0 bg-black/[0.06] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              </div>
              {showIcon && (
                <div className="flex items-center gap-3 px-1">
                  <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 group-hover:bg-blue-500/10 group-hover:text-blue-600 transition-colors">
                    {item.icon}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-black text-sm font-semibold tracking-wide">{item.title}</span>
                    <span className="text-black/50 text-xs font-medium">{item.subtitle}</span>
                  </div>
                </div>
              )}
            </>
          );
          const className = 'flex flex-col gap-3 shrink-0 group cursor-pointer w-[min(88vw,420px)] sm:w-[280px]';
          return item.href ? (
            <a
              key={`${item.title}-${i}`}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={item.title}
              className={className}
            >
              {card}
            </a>
          ) : (
            <div key={`${item.title}-${i}`} className={className}>
              {card}
            </div>
          );
        })}
      </div>
    </div>
  );
}
