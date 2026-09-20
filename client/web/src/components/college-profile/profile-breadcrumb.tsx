import Link from 'next/link';
import { I } from '@/components/ui/icons';

export function ProfileBreadcrumb({ name, city, state, onShare }: { name: string; city: string; state: string; onShare: () => void }) {
  return <div className="mb-4 flex items-center justify-between gap-3 text-xs text-lumina-muted-foreground">
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
      <Link href="/">Home</Link><span>›</span><Link href="/search">Colleges</Link><span>›</span>
      <Link href={`/search?state=${encodeURIComponent(state)}`}>{state}</Link><span>›</span>
      <Link href={`/search?query=${encodeURIComponent(city)}`}>{city}</Link><span>›</span><span className="truncate text-lumina-foreground">{name}</span>
    </nav>
    <button type="button" onClick={onShare} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 font-semibold text-lumina-primary hover:bg-lumina-muted"><I.Share2 size={15} /> Share</button>
  </div>;
}
