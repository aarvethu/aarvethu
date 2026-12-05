import Link from '@/compat/next-link';
import { I } from '@/components/ui/icons';

export function ProfileBreadcrumb({ name, city, state, onShare }: { name: string; city: string; state: string; onShare: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 text-xs text-lumina-muted-foreground">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
        <Link href="/" className="shrink-0 hover:text-aarvethu-trust">Home</Link><span className="shrink-0">›</span>
        <Link href="/search" className="shrink-0 hover:text-aarvethu-trust">Colleges</Link>
        <span className="hidden shrink-0 md:inline">›</span>
        <Link href={`/search?state=${encodeURIComponent(state)}`} className="hidden shrink-0 hover:text-aarvethu-trust md:inline">{state}</Link>
        <span className="hidden shrink-0 md:inline">›</span>
        <Link href={`/search?query=${encodeURIComponent(city)}`} className="hidden shrink-0 hover:text-aarvethu-trust md:inline">{city}</Link>
        <span className="hidden shrink-0 md:inline">›</span>
        <span className="hidden truncate text-lumina-foreground md:inline">{name}</span>
      </nav>
      <button type="button" onClick={onShare} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 font-semibold text-aarvethu-trust hover:bg-lumina-info/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust"><I.Share2 size={15} /> Share</button>
    </div>
  );
}
