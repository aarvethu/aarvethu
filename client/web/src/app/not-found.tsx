// not-found.tsx — the site 404 (user-directed decision, 2026-10-10; §6.1ar).
// Previously the raw Next.js 404 was the most unfinished public surface. It now
// renders through the same public primitives as every other page: LuminaPageShell
// + PageHero, one plain-language line, and a single orange recovery action back
// to the home page plus a secondary read-more link to /about.
'use client';
import { useRouter } from 'next/navigation';
import { Btn } from '@/components/ui';
import { PageHero } from '@/components/marketing/page-hero';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

export default function NotFound() {
  const router = useRouter();
  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="404"
        title="This page does not exist."
        lead="The link may be broken or the page may have moved. Head back home, or read how AARVETHU works."
        actions={
          <>
            <Btn onClick={() => router.push('/')}>Back to home</Btn>
            <button
              onClick={() => router.push('/about')}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-ed-blue hover:underline"
            >
              About AARVETHU →
            </button>
          </>
        }
      />
    </LuminaPageShell>
  );
}
