'use client';

import { useState } from 'react';
import Image from 'next/image';
import { I } from '@/components/ui/icons';
import { collegeImage } from '@/lib/campus-photo';
import { useToast } from '@/lib/toast-context';
import {
  useDeleteCollegePhoto,
  useReorderCollegePhotos,
} from '@/features/college/hooks';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { MediaUploadDialog } from './media-upload-dialog';

export function EditableLogo({ college }: { college: CollegeDetail }) {
  const [open, setOpen] = useState(false);
  const initials = (college.short_name || college.name).split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase();

  return (
    <>
      <div className="group relative mx-auto flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lumina-border bg-lumina-card text-2xl font-bold text-aarvethu-trust sm:mx-0 sm:h-32 sm:w-32">
        {college.logo_url ? <Image src={college.logo_url} alt={`${college.name} logo`} fill sizes="128px" className="object-contain p-2" /> : initials}
        <button type="button" onClick={() => setOpen(true)} className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/55 px-2 text-xs font-bold text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
          <I.Camera size={15} /> {college.logo_url ? 'Replace logo' : 'Upload logo'}
        </button>
      </div>
      <MediaUploadDialog kind="logo" open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function EditableCoverPhoto({ college }: { college: CollegeDetail }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="group relative min-h-[180px] overflow-hidden rounded-2xl sm:min-h-[220px]">
        <Image src={collegeImage(college.id, college.image_url || '')} alt={`${college.name} campus`} fill priority sizes="(max-width:1024px) 100vw, 480px" className="object-cover" />
        <button type="button" onClick={() => setOpen(true)} className="absolute inset-0 flex items-center justify-center gap-2 bg-black/45 text-sm font-bold text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
          <I.Camera size={17} /> {college.image_url ? 'Replace photo' : 'Upload building photo'}
        </button>
      </div>
      <MediaUploadDialog kind="cover" open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function EditableGallery({ college }: { college: CollegeDetail }) {
  const [open, setOpen] = useState(false);
  const remove = useDeleteCollegePhoto();
  const reorder = useReorderCollegePhotos();
  const { notify } = useToast();
  const photos = college.photos || [];

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= photos.length) return;
    const ids = photos.map((photo) => photo.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate(ids, { onSuccess: () => notify('Gallery order updated.') });
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo, index) => (
          <div key={photo.id} className="group relative aspect-video overflow-hidden rounded-2xl bg-lumina-muted">
            <Image src={photo.url} alt={`${college.name} gallery photo ${index + 1}`} fill sizes="(max-width:640px) 100vw, 320px" className="object-cover" />
            <div className="absolute inset-x-2 bottom-2 flex justify-between gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
              <div className="flex gap-1">
                <button type="button" aria-label="Move photo earlier" disabled={index === 0 || reorder.isPending} onClick={() => move(index, -1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-lumina-foreground disabled:opacity-40"><I.ChevronDown size={15} className="rotate-90" /></button>
                <button type="button" aria-label="Move photo later" disabled={index === photos.length - 1 || reorder.isPending} onClick={() => move(index, 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-lumina-foreground disabled:opacity-40"><I.ChevronDown size={15} className="-rotate-90" /></button>
              </div>
              <button type="button" aria-label="Delete photo" disabled={remove.isPending} onClick={() => remove.mutate(photo.id, { onSuccess: () => notify('Gallery photo deleted.') })} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-red-700"><I.X size={15} /></button>
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setOpen(true)} disabled={photos.length >= 20} className="flex aspect-video min-h-32 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-lumina-border bg-lumina-muted/40 text-sm font-bold text-aarvethu-trust disabled:opacity-50">
          <I.Upload size={22} /> <span className="mt-2">Add photos ({photos.length}/20)</span>
        </button>
      </div>
      <MediaUploadDialog kind="gallery" open={open} onClose={() => setOpen(false)} existingCount={photos.length} />
    </div>
  );
}
