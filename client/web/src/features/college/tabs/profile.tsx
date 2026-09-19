// features/college/tabs/profile.tsx — the college portal Profile tab
// (image-ditto rebuild, §6.1j).
//
// Thin orchestrator: ProfileHero + left sub-nav + one section switch. The
// section content lives in profile-basic.tsx (Basic Information) and
// profile-sections.tsx (Legal / Representative / Contact / Bank / Social /
// Media). Section selection is local state (D7) — the top-level `?tab=profile`
// deep link and the college sidebar stay unchanged.
'use client';
import { useState, useRef } from 'react';
import Image from 'next/image';
import { I } from '@/components/ui/icons';
import { Btn, Modal } from '@/components/ui';
import { T, C } from '@/lib/tokens';
import { collegeImage } from '@/lib/campus-photo';
import { useUploadCollegeImage } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { BasicInfoPanel } from './profile-basic';
import { LegalPanel, RepresentativePanel, ContactPanel, BankPanel, SocialPanel, MediaPanel } from './profile-sections';

type SectionId = 'basic' | 'legal' | 'representative' | 'contact' | 'social' | 'media' | 'bank';

const PROFILE_SECTIONS: { id: SectionId; label: string; icon: keyof typeof I }[] = [
  { id: 'basic', label: 'Basic Information', icon: 'Building' },
  { id: 'legal', label: 'Legal & Recognition', icon: 'ShieldCheck' },
  { id: 'representative', label: 'Official Representative', icon: 'UserRound' },
  { id: 'contact', label: 'Contact & Location', icon: 'MapPin' },
  { id: 'social', label: 'Social & Online Presence', icon: 'Link' },
  { id: 'media', label: 'Documents & Media', icon: 'File' },
  // D3 — Bank Details survives as a 7th section (working, traced feature; not
  // shown in the mockup's 6 items). Recorded in client-web-architecture §6.1j.
  { id: 'bank', label: 'Bank Details', icon: 'Wallet' },
];

// ProfileHero — the profile banner. Background is the wide college-profile-hero
// webp stretched with cover (kept per user choice, §6.1e precedent), but WITHOUT
// any dark overlay or text shade. The section stretches to the image with minimal
// vertical padding, laying the college building photo (left) next to the text
// (right) directly on the image. No tagline quote — the real accreditation lines
// (institution type / ownership / AICTE / NAAC) render stacked, driven by actual
// college data (§6.1k). Clicking the building photo opens a Modal to upload/replace
// the image (mirrors MediaPanel's upload rules in profile-sections.tsx).
function ProfileHero({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const upload = useUploadCollegeImage();
  const fileRef = useRef<HTMLInputElement>(null);
  const [showModal, setShowModal] = useState(false);
  const imageUrl = c.image_url || '';

  const accreditation: { text: string; icon: keyof typeof I }[] = [];
  if (c.institution_type) accreditation.push({ text: c.institution_type, icon: 'GraduationCap' });
  if (c.ownership) accreditation.push({ text: c.ownership, icon: 'Building' });
  if (c.legal?.aicte) accreditation.push({ text: `AICTE ${c.legal.aicte}`, icon: 'ShieldCheck' });
  if (c.legal?.naac) accreditation.push({ text: `NAAC ${c.legal.naac}`, icon: 'CheckCircle' });

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      notify('Only JPG, PNG or WEBP images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Image must be 5MB or smaller.');
      return;
    }
    upload.mutate(
      { file },
      {
        onSuccess: () => {
          notify('Building image uploaded.');
          setShowModal(false);
        },
      },
    );
  }

  function chooseImage() {
    setShowModal(false);
    fileRef.current?.click();
  }

  return (
    <div
      className="rounded-2xl overflow-hidden relative"
      style={{
        backgroundImage: `url('/images/college-profile-hero.webp')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="flex flex-col sm:flex-row items-stretch gap-5 px-5 sm:px-7 py-3 sm:py-4">
        {/* Building photo — left. Clicking opens the upload prompt. */}
        <div className="relative shrink-0 w-full sm:w-56 md:w-64 self-center">
          <button
            onClick={() => setShowModal(true)}
            className="relative block w-full text-left rounded-xl overflow-hidden border shadow-sm cursor-pointer"
            style={{ aspectRatio: '4 / 3' }}
            aria-label={`${imageUrl ? 'Change' : 'Upload'} ${c.name} building photo`}
          >
            <Image
              src={collegeImage(c.id, imageUrl)}
              alt={`${c.name} building`}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 768px) 224px, 256px"
              className="object-cover"
            />
            <span
              className="absolute inset-0 flex items-center justify-center gap-1.5 text-xs font-semibold"
              style={{ background: 'rgba(10,16,50,0.45)', color: '#fff', opacity: 0, transition: 'opacity .15s' }}
            >
              <I.Camera size={15} />
              {imageUrl ? 'Change photo' : 'Upload photo'}
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
        </div>

        {/* Text block — right, directly on the image (no shade). */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <h2 className="text-2xl font-bold leading-tight" style={{ color: T.ink }}>{c.name}</h2>
          <div className="flex items-center gap-2 mt-1.5 text-xs flex-wrap" style={{ color: C.body }}>
            <I.MapPin size={13} style={{ color: T.trust }} />
            <span className="min-w-0">{[c.city, c.state].filter(Boolean).join(', ') || '—'}</span>
            <span style={{ color: C.muted }}>·</span>
            <span className="font-mono min-w-0">{c.college_code}</span>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-0.5 mt-2">
            {accreditation.map((a) => {
              const IconComp = I[a.icon];
              return (
                <span key={a.text} className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: T.ink }}>
                  <IconComp size={15} style={{ color: T.trust }} />
                  {a.text}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={imageUrl ? 'Change building photo' : 'Upload building photo'}>
        <div className="flex flex-col gap-4">
          <p className="text-sm" style={{ color: C.body }}>
            {imageUrl
              ? 'Replace the current building photo. JPG, PNG or WEBP, 5MB or smaller.'
              : 'Add a building photo so your college cards and public profile show a real image. JPG, PNG or WEBP, 5MB or smaller.'}
          </p>
          <div className="flex gap-2 flex-wrap">
            <Btn tone="trust" disabled={upload.isPending} onClick={chooseImage}>
              <I.Upload size={13} className="mr-1 inline" />
              {upload.isPending ? 'Uploading…' : 'Choose image'}
            </Btn>
            <Btn variant="outline" tone="action" onClick={() => setShowModal(false)}>
              Cancel
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function ProfileTab({ c }: { c: CollegeDetail }) {
  const [section, setSection] = useState<SectionId>('basic');

  return (
    <div className="space-y-4">
      <ProfileHero c={c} />
      <div className="flex gap-4">
        {/* Left sub-nav */}
        <nav className="hidden md:block w-56 shrink-0 space-y-1">
          {PROFILE_SECTIONS.map((s) => {
            const IconComp = I[s.icon];
            const active = section === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-left transition-colors"
                style={
                  active
                    ? { background: `${T.trust}14`, color: T.trust, fontWeight: 600 }
                    : { color: C.body, fontWeight: 500 }
                }
              >
                <IconComp size={16} />
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mobile: horizontal scroll pill row */}
        <div className="md:hidden -mx-4 px-4 pb-1 overflow-x-auto whitespace-nowrap">
          <div className="inline-flex gap-2">
            {PROFILE_SECTIONS.map((s) => {
              const active = section === s.id;
              const IconComp = I[s.icon];
              return (
                <button
                  key={s.id}
                  onClick={() => setSection(s.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full"
                  style={
                    active
                      ? { background: `${T.trust}14`, color: T.trust }
                      : { background: C.bubble, color: C.body }
                  }
                >
                  <IconComp size={13} />
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section content */}
        <div className="flex-1 min-w-0">
          {section === 'basic' && <BasicInfoPanel c={c} />}
          {section === 'legal' && <LegalPanel c={c} />}
          {section === 'representative' && <RepresentativePanel c={c} />}
          {section === 'contact' && <ContactPanel c={c} />}
          {section === 'social' && <SocialPanel c={c} />}
          {section === 'media' && <MediaPanel c={c} />}
          {section === 'bank' && <BankPanel c={c} />}
        </div>
      </div>
    </div>
  );
}
