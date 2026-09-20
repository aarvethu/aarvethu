// features/college/tabs/profile-sections.tsx — the remaining Profile tab
// panels for the college portal (image-ditto rebuild, §6.1j).
//
// Panels: Legal & Recognition, Official Representative, Contact & Location,
// Bank Details (D3 — preserved 7th section, see client-web-architecture §6.1j),
// Social & Online Presence, Documents & Media (D4 — honest, no fake uploads).
//
// Legal/Representative/Contact/Bank reuse the SAME form logic and mutation
// paths as the previous profile editor (§3.5 single path): useUpdateSection →
// PATCH /college/{section}. Social rides useUpdateProfile → PATCH /college/profile.
'use client';
import { useState, useRef } from 'react';
import Image from 'next/image';
import { Btn, Card, Field, TInput, SearchSelect, Unavailable } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { collegeImage } from '@/lib/campus-photo';
import { useUpdateProfile, useUpdateSection, useUploadCollegeImage } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { INDIA_STATES, DISTRICTS_BY_STATE } from '@/lib/india';
import type { CollegeDetail } from '@/hooks/use-college-detail';

// SectionCard — shared card chrome: title + subtitle + optional right slot.
function SectionCard({ title, subtitle, children, right }: {
  title: string; subtitle?: string; children: React.ReactNode; right?: React.ReactNode;
}) {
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

export function LegalPanel({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [legal, setLegal] = useState({
    aishe: c.legal?.aishe || '', ugc: c.legal?.ugc || '', aicte: c.legal?.aicte || '',
    naac: c.legal?.naac || '', nba: c.legal?.nba || '', nirf: c.legal?.nirf || '',
    affiliation_number: c.legal?.affiliation_number || '', validity: c.legal?.validity || '',
  });
  const save = () => updateSection.mutate({ section: 'legal', data: legal as Record<string, unknown> }, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard title="Legal & Recognition" subtitle="Approvals, accreditations and registration codes.">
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

export function RepresentativePanel({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [rep, setRep] = useState({
    name: c.representative?.name || '', designation: c.representative?.designation || '',
    email: c.representative?.email || '', mobile: c.representative?.mobile || '',
    department: c.representative?.department || '',
  });
  const save = () => updateSection.mutate({ section: 'representative', data: rep as Record<string, unknown> }, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard title="Official Representative" subtitle="The point of contact for admission and portal enquiries.">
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

export function ContactPanel({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateProfile = useUpdateProfile();
  const [loc, setLoc] = useState({
    state: c.state || '', district: c.district || '', city: c.city || '',
    locality: c.locality || '', pin: c.pin || '', address: c.address || '',
  });
  const save = () => updateProfile.mutate(loc as Record<string, string>, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard title="Contact & Location" subtitle="Campus address and where your institution is located.">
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

export function BankPanel({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateSection = useUpdateSection();
  const [bank, setBank] = useState({
    account_name: c.bank_details?.account_name || '', account_number: c.bank_details?.account_number || '',
    ifsc: c.bank_details?.ifsc || '',
  });
  const save = () => updateSection.mutate({ section: 'bank', data: bank as Record<string, unknown> }, { onSuccess: () => notify('All changes saved') });
  return (
    <SectionCard title="Bank Details" subtitle="Where admission payments and refunds are settled (self-reported).">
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
  const upload = useUploadCollegeImage();
  const scenes = c.panorama_scenes || [];
  const fileRef = useRef<HTMLInputElement>(null);
  const imageUrl = c.image_url || '';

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
    upload.mutate({ file }, { onSuccess: () => notify('Building image uploaded.') });
  }

  return (
    <SectionCard title="Documents & Media" subtitle="Upload your building photo and manage panoramas for your public profile.">
      {/* Building photo — empty state shows the upload CTA; else 4:3 preview + Replace. */}
      <div className="flex flex-col sm:flex-row items-start gap-4">
        <div className="relative rounded-xl overflow-hidden w-full sm:w-56 shrink-0" style={{ aspectRatio: '4 / 3' }}>
          <Image
            src={collegeImage(c.id, imageUrl)}
            alt={`${c.name} building`}
            fill
            sizes="(max-width: 640px) 100vw, 224px"
            className="object-cover"
          />
          {imageUrl && (
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold shadow-sm"
              style={{ background: 'rgba(255,255,255,0.95)', color: T.growth }}>
              <I.CheckCircle size={12} /> Uploaded
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold" style={{ color: T.ink }}>College building photo</p>
          <p className="text-xs mt-0.5" style={{ color: C.muted }}>
            {imageUrl
              ? 'Your uploaded building photo is shown across your college cards and public profile.'
              : 'No building photo yet — upload one so your college cards show a real image.'}
          </p>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <Btn tone="trust" className="!text-xs" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
              <I.Upload size={13} className="mr-1 inline" />
              {upload.isPending ? 'Uploading…' : imageUrl ? 'Replace image' : 'Upload college building image'}
            </Btn>
            {imageUrl && (
              <p className="text-[11px]" style={{ color: C.muted }}>Standard 4:3 crop · min 800px wide recommended</p>
            )}
          </div>
        </div>
      </div>

      {/* Panorama scenes */}
      {scenes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {scenes.map((s) => <StudentBadge key={s} variant="info">{s}</StudentBadge>)}
        </div>
      )}
      <div className="pt-1">
        <Unavailable label="Official document uploads for your public profile aren't available yet. Manage student documents in the Documents tab." />
      </div>
    </SectionCard>
  );
}
