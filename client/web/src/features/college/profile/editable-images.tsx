'use client';

import { useRef } from 'react';
import Image from 'next/image';
import { I } from '@/components/ui/icons';
import { collegeImage } from '@/lib/campus-photo';
import { useToast } from '@/lib/toast-context';
import {
  useDeleteCollegePhoto,
  useReorderCollegePhotos,
  useUploadCollegeImage,
  useUploadCollegeLogo,
  useUploadCollegePhoto,
} from '@/features/college/hooks';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/;

export function EditableLogo({ college }: { college: CollegeDetail }) {
  const ref = useRef<HTMLInputElement>(null);
  const upload = useUploadCollegeLogo();
  const { notify } = useToast();
  const initials = (college.short_name || college.name).split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase();

  function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!IMAGE_TYPES.test(file.type) || file.size > 2 * 1024 * 1024) {
      notify('Use a JPG, PNG or WEBP logo up to 2MB.');
      return;
    }
    upload.mutate({ file }, { onSuccess: () => notify('Logo uploaded.') });
  }

  return (
    <div className="group relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lumina-border bg-lumina-card text-2xl font-bold text-aarvethu-trust sm:h-32 sm:w-32">
      {college.logo_url ? <Image src={college.logo_url} alt={`${college.name} logo`} fill sizes="128px" className="object-contain p-2" /> : initials}
      <button type="button" onClick={() => ref.current?.click()} disabled={upload.isPending} className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/55 px-2 text-xs font-bold text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
        <I.Camera size={15} /> {upload.isPending ? 'Uploading…' : college.logo_url ? 'Replace logo' : 'Upload logo'}
      </button>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
    </div>
  );
}

export function EditableCoverPhoto({ college }: { college: CollegeDetail }) {
  const ref = useRef<HTMLInputElement>(null);
  const upload = useUploadCollegeImage();
  const { notify } = useToast();

  function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!IMAGE_TYPES.test(file.type) || file.size > 5 * 1024 * 1024) {
      notify('Use a JPG, PNG or WEBP image up to 5MB.');
      return;
    }
    upload.mutate({ file }, { onSuccess: () => notify('Building photo uploaded.') });
  }

  return (
    <div className="group relative min-h-[220px] overflow-hidden rounded-2xl">
      <Image src={collegeImage(college.id, college.image_url || '')} alt={`${college.name} campus`} fill priority sizes="(max-width:1024px) 100vw, 480px" className="object-cover" />
      <button type="button" onClick={() => ref.current?.click()} disabled={upload.isPending} className="absolute inset-0 flex items-center justify-center gap-2 bg-black/45 text-sm font-bold text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
        <I.Camera size={17} /> {upload.isPending ? 'Uploading…' : college.image_url ? 'Replace photo' : 'Upload building photo'}
      </button>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
    </div>
  );
}

export function EditableGallery({ college }: { college: CollegeDetail }) {
  const ref = useRef<HTMLInputElement>(null);
  const upload = useUploadCollegePhoto();
  const remove = useDeleteCollegePhoto();
  const reorder = useReorderCollegePhotos();
  const { notify } = useToast();
  const photos = college.photos || [];

  function onFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    const room = Math.max(0, 20 - photos.length);
    if (!room) {
      notify('The gallery is limited to 20 photos.');
      return;
    }
    const valid = files.filter((file) => IMAGE_TYPES.test(file.type) && file.size <= 5 * 1024 * 1024).slice(0, room);
    if (valid.length !== files.length) notify('Some photos were skipped. Use JPG, PNG or WEBP files up to 5MB; the gallery holds 20.');
    valid.forEach((file) => upload.mutate({ file }, { onSuccess: () => notify('Gallery photo uploaded.') }));
  }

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
        <button type="button" onClick={() => ref.current?.click()} disabled={upload.isPending || photos.length >= 20} className="flex aspect-video min-h-32 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-lumina-border bg-lumina-muted/40 text-sm font-bold text-aarvethu-trust disabled:opacity-50">
          <I.Upload size={22} /> <span className="mt-2">{upload.isPending ? 'Uploading…' : '+ Add photos'}</span>
        </button>
      </div>
      <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFiles} />
    </div>
  );
}
