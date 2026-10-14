// landing-hero-panel.tsx — Super Admin "Landing hero image" card (§6.1b).
//
// One slot (system.landing_assets key 'hero'): preview the current hero, upload
// a replacement WEBP, or remove it to revert to the static default. Renders in
// the same Landing tab as the partner rails. Lumina primitives only
// (StudentCard, Btn, Modal, StudentBadge, StudentSkeleton, StudentInlineError).
'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Btn, Modal, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard, StudentCardHeader, StudentCardTitle } from '@/components/ui/student-card';
import { useToast } from '@/lib/toast-context';
import { ADMIN_HELP } from './help-content';
import { apiErrorMessage } from '@/lib/api-client';
import { useAdminLandingHero, useDeleteLandingHero } from './hooks';
import { LandingHeroUploadDialog } from './landing-hero-upload-dialog';

// Matches the landing view fallback; shown when no admin upload exists.
const DEFAULT_HERO = '/images/hero-campus.webp';

export function LandingHeroPanel() {
  const { data, isLoading, error } = useAdminLandingHero();
  const remove = useDeleteLandingHero();
  const { notify } = useToast();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const hero = data?.hero;
  const uploaded = !!hero?.uploaded;
  const previewUrl = hero?.image_url || DEFAULT_HERO;

  if (isLoading) {
    return <StudentSkeleton className="h-64 w-full" />;
  }
  if (error) {
    return <StudentInlineError>{apiErrorMessage(error, 'Unable to load the landing hero. Please retry.')}</StudentInlineError>;
  }

  return (
    <StudentCard>
      <StudentCardHeader className="flex items-center justify-between gap-3 pb-2">
        <div className="flex items-center gap-1">
          <StudentCardTitle className="text-lg">Landing hero image</StudentCardTitle>
          <InfoButton entry={ADMIN_HELP['landing.hero']} />
        </div>
      </StudentCardHeader>
      <div className="px-6 pb-6 space-y-4">
        <div className="relative h-56 w-full overflow-hidden rounded-2xl bg-lumina-muted">
          <Image
            src={previewUrl}
            alt="Landing hero preview"
            fill
            unoptimized
            className="object-cover"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StudentBadge variant={uploaded ? 'success' : 'warning'}>
            {uploaded
              ? `Uploaded${hero?.width && hero?.height ? ` ${hero.width}×${hero.height}` : ''}`
              : 'Using default'}
          </StudentBadge>
          {hero?.updated_at && (
            <span className="text-[11px] text-lumina-muted-foreground">
              Last updated {new Date(hero.updated_at).toLocaleString()}
            </span>
          )}
          {!uploaded && <InfoButton entry={ADMIN_HELP['landing.hero.default']} />}
        </div>

        <p className="text-sm text-lumina-muted-foreground">
          {uploaded
            ? 'Shown on the home page as a background, cropped to fit the hero band (any aspect ratio, portrait 9:16 included).'
            : 'No custom image yet, so the static default hero renders. Upload a WEBP to replace it.'}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <Btn onClick={() => setUploadOpen(true)}>
            <I.Upload size={14} className="mr-1 inline" /> {uploaded ? 'Replace image' : 'Upload image'}
          </Btn>
          <InfoButton entry={ADMIN_HELP['landing.hero.upload']} />
          <Btn
            variant="outline"
            tone="danger"
            disabled={!uploaded || remove.isPending}
            onClick={() => setConfirmRemove(true)}
          >
            <I.Trash2 size={14} className="mr-1 inline" /> Remove
          </Btn>
          <InfoButton entry={ADMIN_HELP['landing.hero.remove']} />
        </div>
      </div>

      <LandingHeroUploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />

      {confirmRemove && (
        <Modal open onClose={() => setConfirmRemove(false)} title="Remove landing hero image">
          <div className="space-y-4">
            <p className="text-sm">
              Remove the uploaded hero image? The home page reverts to the static
              default hero.
            </p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmRemove(false)}>Cancel</Btn>
              <Btn
                tone="danger"
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(undefined, {
                    onSuccess: () => { notify('Hero image removed.'); setConfirmRemove(false); },
                    onError: (e) => notify(apiErrorMessage(e, 'Could not remove hero image.'), 'error'),
                  });
                }}
              >
                {remove.isPending ? 'Removing…' : 'Remove'}
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </StudentCard>
  );
}
