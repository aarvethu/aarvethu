'use client';
import { useState } from 'react';
import Image from 'next/image';
import { EmptyState } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import type { CollegePhoto } from '@/hooks/use-college-detail';

export function ProfileGallery({ photos }: { photos: CollegePhoto[] }) {
  const [active, setActive] = useState<number | null>(null);
  if (!photos.length) return <StudentCard className="p-6"><EmptyState title="No gallery photos yet" description="This college has not published campus photos." icon={<I.Camera size={28} />} /></StudentCard>;
  return <><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{photos.map((photo, index) => <button type="button" key={photo.id} onClick={() => setActive(index)} className="relative aspect-video overflow-hidden rounded-2xl shadow-sm"><Image src={photo.url} alt={`Campus photo ${index + 1}`} fill sizes="(max-width:640px) 100vw, 360px" className="object-cover" /></button>)}</div>{active !== null && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" role="dialog" aria-modal="true" aria-label="Campus gallery"><button type="button" onClick={() => setActive(null)} aria-label="Close gallery" className="absolute right-5 top-5 rounded-full bg-white/15 p-3 text-white"><I.X size={22} /></button><button type="button" onClick={() => setActive((active - 1 + photos.length) % photos.length)} aria-label="Previous photo" className="absolute left-4 rounded-full bg-white/15 p-3 text-white"><I.ArrowL size={22} /></button><div className="relative h-[75vh] w-[82vw]"><Image src={photos[active].url} alt={`Campus photo ${active + 1}`} fill sizes="82vw" className="object-contain" /></div><button type="button" onClick={() => setActive((active + 1) % photos.length)} aria-label="Next photo" className="absolute right-4 rounded-full bg-white/15 p-3 text-white"><I.ArrowR size={22} /></button></div>}</>;
}
