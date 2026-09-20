// features/college/tabs/profile-sections.tsx — the remaining Profile tab
// panels for the college portal (image-ditto rebuild, §6.1j).
//
// Panels: Legal & Recognition, Official Representative, Contact & Location,
// Bank Details (D3 — preserved 7th section, see client-web-architecture §6.1j),
// Social & Online Presence, Media (D4 — honest, no fake uploads).
//
// Legal/Representative/Contact/Bank reuse the SAME form logic and mutation
// paths as the previous profile editor (§3.5 single path): useUpdateSection →
// PATCH /college/{section}. Social rides useUpdateProfile → PATCH /college/profile.
'use client';
import { useState, useRef } from 'react';
import Image from 'next/image';
import { Btn, Card, Field, TInput, SearchSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { collegeImage } from '@/lib/campus-photo';
import {
  useDeleteCollegePhoto,
  useReorderCollegePhotos,
  useUpdateProfile,
  useUpdateSection,
  useUploadCollegeImage,
  useUploadCollegeLogo,
  useUploadCollegePhoto,
} from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { INDIA_STATES, DISTRICTS_BY_STATE } from '@/lib/india';
import type { CollegeDetail } from '@/hooks/use-college-detail';

// SectionCard — shared card chrome: title + subtitle + optional right slot.
function SectionCard({ title, subtitle, children, right, embedded = false }: {
  title: string; subtitle?: string; children: React.ReactNode; right?: React.ReactNode; embedded?: boolean;
}) {
  if (embedded) return <div className="space-y-4">{children}</div>;
  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-base font-bold" style={{ color: T.ink }}>{title}</p>
          {subtitle && <p className="text-xs mt-0.5" style={{ color: C.body }}>{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </Card>
  );
}

export function LegalPanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [legal, setLegal] = useState({
    aishe: c.legal?.aishe || '', ugc: c.legal?.ugc || '', aicte: c.legal?.aicte || '',
    naac: c.legal?.naac || '', nba: c.legal?.nba || '', nirf: c.legal?.nirf || '',
    affiliation_number: c.legal?.affiliation_number || '', validity: c.legal?.validity || '',
  });
  const save = () => updateSection.mutate({ section: 'legal', data: legal as Record<string, unknown> }, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard embedded={embedded} title="Legal & Recognition" subtitle="Approvals, accreditations and registration codes.">
      <div className="grid md:grid-cols-2 gap-3">
        {(
          [['aishe', 'AISHE Code'], ['ugc', 'UGC recognition'], ['aicte', 'AICTE approval'],
            ['naac', 'NAAC'], ['nba', 'NBA'], ['nirf', 'NIRF'],
            ['affiliation_number', 'Affiliation number'], ['validity', 'Accreditation validity']] as [keyof typeof legal, string][]
        ).map(([k, l]) => (
          <Field key={k} label={l}><TInput value={legal[k] || ''} onChange={(e) => setLegal({ ...legal, [k]: e.target.value })} /></Field>
        ))}
      </div>
      <Btn tone="trust" className="!text-xs" onClick={save} disabled={updateSection.isPending}>Save changes</Btn>
    </SectionCard>
  );
}

export function RepresentativePanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [rep, setRep] = useState({
    name: c.representative?.name || '', designation: c.representative?.designation || '',
    email: c.representative?.email || '', mobile: c.representative?.mobile || '',
    department: c.representative?.department || '',
  });
  const save = () => updateSection.mutate({ section: 'representative', data: rep as Record<string, unknown> }, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard embedded={embedded} title="Official Representative" subtitle="The point of contact for admission and portal enquiries.">
      <div className="grid md:grid-cols-2 gap-3">
        {(
          [['name', 'Name'], ['designation', 'Designation'], ['email', 'Official email'],
            ['mobile', 'Official mobile'], ['department', 'Department']] as [keyof typeof rep, string][]
        ).map(([k, l]) => (
          <Field key={k} label={l}><TInput value={rep[k] || ''} onChange={(e) => setRep({ ...rep, [k]: e.target.value })} /></Field>
        ))}
      </div>
      <Btn tone="trust" className="!text-xs" onClick={save} disabled={updateSection.isPending}>Save changes</Btn>
    </SectionCard>
  );
}

export function ContactPanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const { notify } = useToast();
  const updateProfile = useUpdateProfile();
  const [loc, setLoc] = useState({
    state: c.state || '', district: c.district || '', city: c.city || '',
    locality: c.locality || '', pin: c.pin || '', address: c.address || '',
  });
  const save = () => updateProfile.mutate(loc as Record<string, string>, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard embedded={embedded} title="Contact & Location" subtitle="Campus address and where your institution is located.">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="State">
          <SearchSelect
            options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
            value={loc.state}
            onChange={(v) => { setLoc({ ...loc, state: v, district: '', city: '' }); }}
            placeholder="Search state…"
          />
        </Field>
        <Field label="District">
          {DISTRICTS_BY_STATE[loc.state] ? (
            <SearchSelect
              options={DISTRICTS_BY_STATE[loc.state].map((d) => ({ value: d, label: d }))}
              value={loc.district}
              onChange={(v) => setLoc({ ...loc, district: v, city: '' })}
              placeholder="Search district…"
              disabled={!loc.state}
              emptyText="No districts available yet."
            />
          ) : (
            <TInput value={loc.district} disabled={!loc.state} onChange={(e) => setLoc({ ...loc, district: e.target.value })}
              placeholder={loc.state ? 'Type your district' : 'Select a state first'} />
          )}
        </Field>
        <Field label="City / Town"><TInput value={loc.city} onChange={(e) => setLoc({ ...loc, city: e.target.value })} /></Field>
        <Field label="Locality"><TInput value={loc.locality} onChange={(e) => setLoc({ ...loc, locality: e.target.value })} /></Field>
        <Field label="PIN code"><TInput value={loc.pin} onChange={(e) => setLoc({ ...loc, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field>
        <Field label="Full address"><TInput value={loc.address} onChange={(e) => setLoc({ ...loc, address: e.target.value })} /></Field>
      </div>
      <Btn tone="trust" className="!text-xs" onClick={save} disabled={updateProfile.isPending}>Save changes</Btn>
    </SectionCard>
  );
}

export function BankPanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [bank, setBank] = useState({
    account_name: c.bank_details?.account_name || '', account_number: c.bank_details?.account_number || '',
    ifsc: c.bank_details?.ifsc || '',
  });
  const save = () => updateSection.mutate({ section: 'bank', data: bank as Record<string, unknown> }, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard embedded={embedded} title="Bank Details" subtitle="Where admission payments and refunds are settled (self-reported).">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Account name"><TInput value={bank.account_name} onChange={(e) => setBank({ ...bank, account_name: e.target.value })} /></Field>
        <Field label="Account number"><TInput value={bank.account_number} onChange={(e) => setBank({ ...bank, account_number: e.target.value })} /></Field>
        <Field label="IFSC"><TInput value={bank.ifsc} onChange={(e) => setBank({ ...bank, ifsc: e.target.value })} /></Field>
      </div>
      <Btn tone="trust" className="!text-xs" onClick={save} disabled={updateSection.isPending}>Save changes</Btn>
    </SectionCard>
  );
}

const SOCIAL_FIELDS = [
  ['linkedin_url', 'LinkedIn', 'Linkedin'],
  ['twitter_url', 'Twitter / X', 'Twitter'],
  ['instagram_url', 'Instagram', 'Instagram'],
  ['youtube_url', 'YouTube', 'Youtube'],
  ['facebook_url', 'Facebook', 'Link'],
] as const;

export function SocialPanel({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateProfile = useUpdateProfile();
  const [social, setSocial] = useState({
    linkedin_url: c.linkedin_url || '', twitter_url: c.twitter_url || '',
    instagram_url: c.instagram_url || '', youtube_url: c.youtube_url || '',
    facebook_url: c.facebook_url || '',
  });
  const save = () => updateProfile.mutate(social as Record<string, string>, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard title="Social & Online Presence" subtitle="Links to your official social profiles (must be full http(s) URLs).">
      <div className="grid md:grid-cols-2 gap-3">
        {SOCIAL_FIELDS.map(([k, label, iconName]) => {
          const IconComp = (I as unknown as Record<string, React.FC<{ size?: number }>>)[iconName];
          return (
            <Field key={k} label={label}>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: `${T.trust}14`, color: T.trust }}>
                  {IconComp ? <IconComp size={15} /> : <I.Link size={15} />}
                </span>
                <TInput
                  value={social[k as keyof typeof social] as string}
                  placeholder="https://…"
                  onChange={(e) => setSocial({ ...social, [k]: e.target.value })}
                />
              </div>
            </Field>
          );
        })}
      </div>
      <Btn tone="trust" className="!text-xs" onClick={save} disabled={updateProfile.isPending}>Save changes</Btn>
    </SectionCard>
  );
}

export function MediaPanel({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const uploadCover = useUploadCollegeImage();
  const uploadLogo = useUploadCollegeLogo();
  const uploadPhoto = useUploadCollegePhoto();
  const deletePhoto = useDeleteCollegePhoto();
  const reorderPhotos = useReorderCollegePhotos();
  const coverRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  function onCover(e: React.ChangeEvent<HTMLInputElement>) {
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
    uploadCover.mutate({ file }, { onSuccess: () => notify('Cover photo uploaded.') });
  }

  function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|svg\+xml)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
      notify('Use a JPG, PNG, WEBP or SVG logo up to 2MB.');
      return;
    }
    uploadLogo.mutate({ file }, { onSuccess: () => notify('Logo uploaded.') });
  }

  function onGallery(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const valid = files.filter((file) => /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 5 * 1024 * 1024);
    if (valid.length !== files.length) notify('Some files were skipped. Gallery photos must be JPG, PNG or WEBP up to 5MB.');
    valid.slice(0, Math.max(0, 20 - (c.photos?.length || 0))).forEach((file) =>
      uploadPhoto.mutate({ file }, { onSuccess: () => notify('Gallery photo uploaded.') }),
    );
  }

  function movePhoto(index: number, direction: -1 | 1) {
    const ids = (c.photos || []).map((photo) => photo.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderPhotos.mutate(ids, { onSuccess: () => notify('Gallery order updated.') });
  }

  return (
    <SectionCard title="Media" subtitle="Manage the logo, 16:9 cover and gallery shown on your public profile.">
      <div className="flex flex-col sm:flex-row items-start gap-4">
        <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-lumina-muted">
          {c.logo_url ? <Image src={c.logo_url} alt={`${c.name} logo`} fill sizes="112px" className="object-contain p-2" /> :
            <span className="flex h-full items-center justify-center text-3xl font-bold text-lumina-primary">{c.short_name?.slice(0, 3) || c.name.slice(0, 2)}</span>}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-lumina-foreground">College logo</p>
          <p className="mt-1 text-xs text-lumina-muted-foreground">Square artwork, at least 512×512px. JPG, PNG, WEBP or SVG; max 2MB.</p>
          <input ref={logoRef} type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="hidden" onChange={onLogo} />
          <Btn tone="trust" className="mt-3 !text-xs" disabled={uploadLogo.isPending} onClick={() => logoRef.current?.click()}>{uploadLogo.isPending ? 'Uploading…' : c.logo_url ? 'Replace logo' : 'Upload logo'}</Btn>
        </div>
      </div>

      <div className="border-t border-lumina-border pt-4">
        <p className="text-sm font-semibold text-lumina-foreground">Cover photo</p>
        <p className="mt-1 text-xs text-lumina-muted-foreground">16:9 composition, at least 1280×720px recommended.</p>
        <div className="relative mt-3 aspect-video w-full max-w-md overflow-hidden rounded-2xl">
          <Image src={collegeImage(c.id, c.image_url || '')} alt={`${c.name} cover`} fill sizes="448px" className="object-cover" />
        </div>
        <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onCover} />
        <Btn tone="trust" className="mt-3 !text-xs" disabled={uploadCover.isPending} onClick={() => coverRef.current?.click()}>{uploadCover.isPending ? 'Uploading…' : c.image_url ? 'Replace cover' : 'Upload cover'}</Btn>
      </div>

      <div className="border-t border-lumina-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-semibold text-lumina-foreground">Gallery</p><p className="mt-1 text-xs text-lumina-muted-foreground">Up to 20 photos · 16:9, 1280×720px recommended.</p></div>
          <input ref={galleryRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onGallery} />
          <Btn tone="trust" className="!text-xs" disabled={uploadPhoto.isPending || (c.photos?.length || 0) >= 20} onClick={() => galleryRef.current?.click()}><I.Upload size={13} className="mr-1 inline" /> Add photos</Btn>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(c.photos || []).map((photo, index) => <div key={photo.id} className="group relative aspect-video overflow-hidden rounded-2xl"><Image src={photo.url} alt="Campus gallery" fill sizes="240px" className="object-cover" /><div className="absolute bottom-2 left-2 flex gap-1"><button type="button" aria-label="Move photo earlier" disabled={index === 0 || reorderPhotos.isPending} onClick={() => movePhoto(index, -1)} className="rounded-full bg-lumina-card/90 p-2 text-lumina-primary shadow disabled:opacity-40"><I.ArrowL size={14} /></button><button type="button" aria-label="Move photo later" disabled={index === (c.photos?.length || 0) - 1 || reorderPhotos.isPending} onClick={() => movePhoto(index, 1)} className="rounded-full bg-lumina-card/90 p-2 text-lumina-primary shadow disabled:opacity-40"><I.ArrowR size={14} /></button></div><button type="button" aria-label="Delete photo" onClick={() => deletePhoto.mutate(photo.id)} className="absolute right-2 top-2 rounded-full bg-lumina-card/90 p-2 text-lumina-destructive shadow"><I.Trash2 size={14} /></button></div>)}
        </div>
      </div>
    </SectionCard>
  );
}
