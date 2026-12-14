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
import { useState } from 'react';
import Image from 'next/image';
import { Btn, Card, Field, TInput, SearchSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { EmailOtpField } from '@/components/email-otp-field';
import { StudentBadge } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { collegeImage } from '@/lib/campus-photo';
import {
  useDeleteCollegePhoto,
  useReorderCollegePhotos,
  useUpdateProfile,
  useUpdateSection,
} from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { INDIA_STATES, DISTRICTS_BY_STATE } from '@/lib/india';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import { fieldError, missingRequired } from '../profile/required-fields';
import { MediaUploadDialog, type MediaUploadKind } from '../profile/media-upload-dialog';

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
  const updateSection = useUpdateSection();
  const legal = useSectionDraft<Record<string, string>>({
    aishe: c.legal?.aishe || '', ugc: c.legal?.ugc || '', aicte: c.legal?.aicte || '',
    naac: c.legal?.naac || '', nba: c.legal?.nba || '', nirf: c.legal?.nirf || '',
    affiliation_number: c.legal?.affiliation_number || '', validity: c.legal?.validity || '',
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  // All 8 legal fields are mandatory (user-directed 2026-09-28); mirrored
  // server-side in requiredSectionFields["legal"].
  const missing = missingRequired('legal', legal.value);
  const err = (key: string) => fieldError('legal', key, legal.value, legal.dirty);
  async function save() {
    await updateSection.mutateAsync({ section: 'legal', data: legal.value as Record<string, unknown> });
    legal.markSaved();
  }
  const { inCard } = useSectionSaveAction('legal', { dirty: legal.dirty, pending: updateSection.isPending, error, invalid: missing.length > 0, save });
  return (
    <SectionCard embedded={embedded} title="Legal & Recognition" subtitle="Approvals, accreditations and registration codes.">
      <div className="grid md:grid-cols-2 gap-3">
        {(
          [['aishe', 'AISHE Code', true], ['ugc', 'UGC recognition', true], ['aicte', 'AICTE approval', true],
            ['naac', 'NAAC', true], ['nba', 'NBA', true], ['nirf', 'NIRF', true],
            ['affiliation_number', 'Affiliation number', true], ['validity', 'Accreditation validity', true]] as [keyof typeof legal.value, string, boolean][]
        ).map(([k, l, required]) => (
          <Field key={k} label={l} required={required} error={err(k)}><TInput required={required} value={legal.value[k] || ''} onChange={(e) => legal.setValue({ ...legal.value, [k]: e.target.value })} /></Field>
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={legal.dirty} pending={updateSection.isPending} error={error} invalid={missing.length > 0} invalidMessage="Fill every required field (marked *) before saving." onSave={save} />}
    </SectionCard>
  );
}

export function RepresentativePanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const updateSection = useUpdateSection();
  // Proof-only OTP token for a changed representative email (user-directed
  // 2026-10-13); mirrors the same server-side enforcement as the basic card.
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const rep = useSectionDraft<Record<string, string>>({
    name: c.representative?.name || '', designation: c.representative?.designation || '',
    email: c.representative?.email || '', mobile: c.representative?.mobile || '',
    department: c.representative?.department || '',
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  // Department joined the mandatory set (user-directed 2026-09-28); mirrored
  // server-side in requiredSectionFields["representative"].
  const missing = missingRequired('representative', rep.value);
  const err = (key: string) => fieldError('representative', key, rep.value, rep.dirty);
  const emailChanged =
    (rep.value.email || '').trim().toLowerCase() !== (c.representative?.email || '').trim().toLowerCase();
  const invalid = missing.length > 0 || (emailChanged && !emailToken);
  async function save() {
    const data: Record<string, unknown> = { ...rep.value };
    if (emailChanged) data.emailVerificationTokens = { email: emailToken };
    await updateSection.mutateAsync({ section: 'representative', data });
    rep.markSaved();
  }
  const { inCard } = useSectionSaveAction('representative', { dirty: rep.dirty, pending: updateSection.isPending, error, invalid, save });
  return (
    <SectionCard embedded={embedded} title="Official Representative" subtitle="The point of contact for admission and portal enquiries.">
      <div className="grid md:grid-cols-2 gap-3">
        {(
          [['name', 'Name', true], ['designation', 'Designation', true], ['email', 'Official email', true],
            ['mobile', 'Official mobile', true], ['department', 'Department', true]] as [keyof typeof rep.value, string, boolean][]
        ).map(([k, l, required]) => (
          k === 'email' ? (
            <EmailOtpField
              key={k}
              label={l}
              value={rep.value[k] || ''}
              onChange={(v) => rep.setValue({ ...rep.value, email: v })}
              purpose="verify:college-profile-edit"
              requireOtp={emailChanged}
              required
              onVerified={setEmailToken}
              compact
            />
          ) : (
            <Field key={k} label={l} required={required} error={err(k)}><TInput required={required} value={rep.value[k] || ''} onChange={(e) => rep.setValue({ ...rep.value, [k]: e.target.value })} /></Field>
          )
        ))}
      </div>
      {!inCard && <SectionSaveFooter dirty={rep.dirty} pending={updateSection.isPending} error={error} invalid={invalid} invalidMessage="Verify the new email, then fill every required field (marked *) before saving." onSave={save} />}
    </SectionCard>
  );
}

export function ContactPanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const updateProfile = useUpdateProfile();
  const loc = useSectionDraft<Record<string, string>>({
    state: c.state || '', district: c.district || '', city: c.city || '',
    locality: c.locality || '', pin: c.pin || '', address: c.address || '',
    // Campus 360° (migration 114) — saved with the same one-click card save.
    street_view_embed_url: c.street_view_embed_url || '',
    street_view_pano_id: c.street_view_pano_id || '',
    street_view_heading: String(c.street_view_heading ?? 0),
    street_view_pitch: String(c.street_view_pitch ?? 0),
    campus_latitude: typeof c.campus_latitude === 'number' ? String(c.campus_latitude) : '',
    campus_longitude: typeof c.campus_longitude === 'number' ? String(c.campus_longitude) : '',
  });
  const error = updateProfile.error ? (updateProfile.error instanceof Error ? updateProfile.error.message : 'Could not save.') : null;
  // All 6 location fields are mandatory (user-directed 2026-09-28); the merged
  // rule lives server-side in UpdateBasicDetails (location card).
  const missing = missingRequired('location', loc.value);
  const err = (key: string) => fieldError('location', key, loc.value, loc.dirty);
  async function save() {
    await updateProfile.mutateAsync(loc.value);
    loc.markSaved();
  }
  const { inCard } = useSectionSaveAction('contact', { dirty: loc.dirty, pending: updateProfile.isPending, error, invalid: missing.length > 0, save });
  return (
    <SectionCard embedded={embedded} title="Contact & Location" subtitle="Campus address and where your institution is located.">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="State" required error={err('state')}>
          <SearchSelect
            options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
            value={loc.value.state}
            onChange={(v) => { loc.setValue({ ...loc.value, state: v, district: '', city: '' }); }}
            placeholder="Search state…"
          />
        </Field>
        <Field label="District" required error={err('district')}>
          {DISTRICTS_BY_STATE[loc.value.state] ? (
            <SearchSelect
              options={DISTRICTS_BY_STATE[loc.value.state].map((d) => ({ value: d, label: d }))}
              value={loc.value.district}
              onChange={(v) => loc.setValue({ ...loc.value, district: v, city: '' })}
              placeholder="Search district…"
              disabled={!loc.value.state}
              emptyText="No districts available yet."
            />
          ) : (
            <TInput value={loc.value.district} disabled={!loc.value.state} onChange={(e) => loc.setValue({ ...loc.value, district: e.target.value })}
              placeholder={loc.value.state ? 'Type your district' : 'Select a state first'} />
          )}
        </Field>
        <Field label="City / Town" required error={err('city')}><TInput value={loc.value.city} onChange={(e) => loc.setValue({ ...loc.value, city: e.target.value })} /></Field>
        <Field label="Locality" required error={err('locality')}><TInput value={loc.value.locality} onChange={(e) => loc.setValue({ ...loc.value, locality: e.target.value })} /></Field>
        <Field label="PIN code" required error={err('pin')}><TInput inputMode="numeric" value={loc.value.pin} onChange={(e) => loc.setValue({ ...loc.value, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field>
        <Field label="Full address" required error={err('address')}><TInput value={loc.value.address} onChange={(e) => loc.setValue({ ...loc.value, address: e.target.value })} /></Field>
      </div>
      <div className="mt-5 border-t border-lumina-border pt-4">
        <p className="text-sm font-bold uppercase tracking-wide text-lumina-foreground">360° Campus Street View</p>
        <p className="mt-1 text-xs text-lumina-muted-foreground">
          Paste the Google Maps embed URL (or its full iframe code) from Google Maps → Share → Embed a map.
          No API key needed. Coordinates power the satellite fallback for campuses without Street View.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Street View embed URL">
              <textarea
                value={loc.value.street_view_embed_url}
                onChange={(e) => loc.setValue({ ...loc.value, street_view_embed_url: e.target.value })}
                rows={2}
                placeholder="https://www.google.com/maps/embed?pb=… or <iframe src=…"
                className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              />
            </Field>
          </div>
          <Field label="Panorama ID" hint="Optional — only used when the embed URL is empty and the platform embed key is configured.">
            <TInput value={loc.value.street_view_pano_id} onChange={(e) => loc.setValue({ ...loc.value, street_view_pano_id: e.target.value.trim() })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Heading" hint="0–360">
              <TInput inputMode="numeric" value={loc.value.street_view_heading} onChange={(e) => loc.setValue({ ...loc.value, street_view_heading: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
            </Field>
            <Field label="Pitch" hint="-90 to 90">
              <TInput inputMode="numeric" value={loc.value.street_view_pitch} onChange={(e) => loc.setValue({ ...loc.value, street_view_pitch: e.target.value.replace(/[^0-9-]/g, '').slice(0, 3) })} />
            </Field>
          </div>
          <Field label="Campus latitude">
            <TInput inputMode="decimal" value={loc.value.campus_latitude} onChange={(e) => loc.setValue({ ...loc.value, campus_latitude: e.target.value.replace(/[^0-9.-]/g, '').slice(0, 16) })} placeholder="11.0168" />
          </Field>
          <Field label="Campus longitude">
            <TInput inputMode="decimal" value={loc.value.campus_longitude} onChange={(e) => loc.setValue({ ...loc.value, campus_longitude: e.target.value.replace(/[^0-9.-]/g, '').slice(0, 16) })} placeholder="76.9558" />
          </Field>
        </div>
      </div>
      {!inCard && <SectionSaveFooter dirty={loc.dirty} pending={updateProfile.isPending} error={error} invalid={missing.length > 0} invalidMessage="Fill every required field (marked *) before saving." onSave={save} />}
    </SectionCard>
  );
}

export function BankPanel({ c, embedded = false }: { c: CollegeDetail; embedded?: boolean }) {
  const updateSection = useUpdateSection();
  const bank = useSectionDraft<Record<string, string>>({
    account_name: c.bank_details?.account_name || '', account_number: c.bank_details?.account_number || '',
    ifsc: c.bank_details?.ifsc || '',
  });
  const error = updateSection.error ? (updateSection.error instanceof Error ? updateSection.error.message : 'Could not save.') : null;
  // Bank fields were already mandatory; the gate now enforces them in the UI
  // too, plus IFSC/account-number shape (a bad IFSC silently breaks payouts).
  const missing = missingRequired('bank', bank.value);
  const err = (key: string) => fieldError('bank', key, bank.value, bank.dirty);
  async function save() {
    await updateSection.mutateAsync({ section: 'bank', data: bank.value as Record<string, unknown> });
    bank.markSaved();
  }
  const { inCard } = useSectionSaveAction('bank', { dirty: bank.dirty, pending: updateSection.isPending, error, invalid: missing.length > 0, save });
  return (
    <SectionCard embedded={embedded} title="Bank Details" subtitle="Where admission payments and refunds are settled (self-reported).">
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Account name" required error={err('account_name')}><TInput required value={bank.value.account_name} onChange={(e) => bank.setValue({ ...bank.value, account_name: e.target.value })} /></Field>
        <Field label="Account number" required error={err('account_number')}><TInput required inputMode="numeric" value={bank.value.account_number} onChange={(e) => bank.setValue({ ...bank.value, account_number: e.target.value.replace(/\D/g, '').slice(0, 18) })} /></Field>
        <Field label="IFSC" required error={err('ifsc')}><TInput required value={bank.value.ifsc} onChange={(e) => bank.setValue({ ...bank.value, ifsc: e.target.value.toUpperCase().slice(0, 11) })} /></Field>
      </div>
      {!inCard && <SectionSaveFooter dirty={bank.dirty} pending={updateSection.isPending} error={error} invalid={missing.length > 0} invalidMessage="Fill every required field (marked *) before saving." onSave={save} />}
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
  const deletePhoto = useDeleteCollegePhoto();
  const reorderPhotos = useReorderCollegePhotos();
  const [uploadKind, setUploadKind] = useState<MediaUploadKind | null>(null);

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
          <Btn tone="trust" className="mt-3 !text-xs" onClick={() => setUploadKind('logo')}>{c.logo_url ? 'Replace logo' : 'Upload logo'}</Btn>
        </div>
      </div>

      <div className="border-t border-lumina-border pt-4">
        <p className="text-sm font-semibold text-lumina-foreground">Cover photo</p>
        <p className="mt-1 text-xs text-lumina-muted-foreground">16:9 composition, at least 1280×720px recommended.</p>
        <div className="relative mt-3 aspect-video w-full max-w-md overflow-hidden rounded-2xl">
          <Image src={collegeImage(c.id, c.image_url || '')} alt={`${c.name} cover`} fill sizes="448px" className="object-cover" />
        </div>
        <Btn tone="trust" className="mt-3 !text-xs" onClick={() => setUploadKind('cover')}>{c.image_url ? 'Replace cover' : 'Upload cover'}</Btn>
      </div>

      <div className="border-t border-lumina-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-semibold text-lumina-foreground">Gallery</p><p className="mt-1 text-xs text-lumina-muted-foreground">Up to 20 photos · 16:9, 1280×720px recommended.</p></div>
          <Btn tone="trust" className="!text-xs" disabled={(c.photos?.length || 0) >= 20} onClick={() => setUploadKind('gallery')}><I.Upload size={13} className="mr-1 inline" /> Add photos ({c.photos?.length || 0}/20)</Btn>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(c.photos || []).map((photo, index) => <div key={photo.id} className="group relative aspect-video overflow-hidden rounded-2xl"><Image src={photo.url} alt="Campus gallery" fill sizes="240px" className="object-cover" /><div className="absolute bottom-2 left-2 flex gap-1"><button type="button" aria-label="Move photo earlier" disabled={index === 0 || reorderPhotos.isPending} onClick={() => movePhoto(index, -1)} className="rounded-full bg-lumina-card/90 p-2 text-lumina-primary shadow disabled:opacity-40"><I.ArrowL size={14} /></button><button type="button" aria-label="Move photo later" disabled={index === (c.photos?.length || 0) - 1 || reorderPhotos.isPending} onClick={() => movePhoto(index, 1)} className="rounded-full bg-lumina-card/90 p-2 text-lumina-primary shadow disabled:opacity-40"><I.ArrowR size={14} /></button></div><button type="button" aria-label="Delete photo" onClick={() => deletePhoto.mutate(photo.id)} className="absolute right-2 top-2 rounded-full bg-lumina-card/90 p-2 text-lumina-destructive shadow"><I.Trash2 size={14} /></button></div>)}
        </div>
      </div>
      <MediaUploadDialog kind={uploadKind || 'cover'} open={uploadKind !== null} onClose={() => setUploadKind(null)} existingCount={c.photos?.length || 0} />
    </SectionCard>
  );
}
