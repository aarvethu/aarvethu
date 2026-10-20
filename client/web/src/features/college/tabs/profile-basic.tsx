// features/college/tabs/profile-basic.tsx — the Basic Information panel for
// the college portal Profile tab (image-ditto rebuild, §6.1j).
//
// One panel with two modes (read / edit) behind a single "Edit" toggle:
//   read  — 2-col grid of InfoTiles (icon square + label + value), QuickInfo
//           stat tiles, and the About paragraph.
//   edit  — the same grid becomes editable inputs; About becomes a textarea
//           with a live n/500 counter.
//
// Mutations ride the existing single-path hook useUpdateProfile (§3.5) →
// PATCH /college/profile → UpdateBasicDetails whitelist (server-side).
'use client';
import { useState } from 'react';
import { Btn, Card, Field, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { EmailOtpField } from '@/components/email-otp-field';
import { T, C } from '@/lib/tokens';
import { useUpdateProfile } from '@/features/college/hooks';
import { SectionSaveFooter, useSectionDraft, useSectionSaveAction } from '../profile/section-save';
import { fieldError, missingRequired } from '../profile/required-fields';
import type { CollegeDetail } from '@/hooks/use-college-detail';

// InfoTile — the image's read-mode tile: pastel icon square + xs label + value.
function InfoTile({
  icon,
  label,
  value,
  accent = T.trust,
  action,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  accent?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border p-3"
      style={{ background: `${accent}0d`, borderColor: `${accent}26` }}>
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: `${accent}14`, color: accent }}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium" style={{ color: C.muted }}>{label}</p>
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold truncate" style={{ color: T.ink }}>{value}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

export function BasicInfoPanel({ c, embedded = false, classificationEditable = false }: { c: CollegeDetail; embedded?: boolean; classificationEditable?: boolean }) {
  const updateProfile = useUpdateProfile();
  // Proof-only OTP token for a changed official email (user-directed 2026-10-13).
  // Changing the official contact without proving the new mailbox lets a
  // hijacked session reroute admissions mail, so the server enforces it too.
  const [officialEmailToken, setOfficialEmailToken] = useState<string | null>(null);

  // §6.1k — a fresh college faces empty columns, so default to EDIT mode until
  // the basic details are populated (once filled, present the read view with
  // the Edit toggle). "Empty" = every editable basic field is blank.
  const basicEmpty =
    !c.name && !c.short_name && !c.established_year && !c.website &&
    !c.official_email && !c.official_phone && !c.alt_phone && !c.description;
  const [editing, setEditing] = useState(embedded || basicEmpty);
  const basic = useSectionDraft<Record<string, string>>({
    name: c.name || '', short_name: c.short_name || '',
    established_year: String(c.established_year || ''),
    website: c.website || '', official_email: c.official_email || '',
    official_phone: c.official_phone || '', alt_phone: c.alt_phone || '',
    students_count: c.students_count == null ? '' : String(c.students_count),
    linkedin_url: c.linkedin_url || '', twitter_url: c.twitter_url || '',
    instagram_url: c.instagram_url || '', youtube_url: c.youtube_url || '',
    facebook_url: c.facebook_url || '',
  });
  const about = useSectionDraft(c.description || '');

  const aboutValid = about.value.length <= 500;
  const dirty = basic.dirty || about.dirty;
  const error = updateProfile.error ? (updateProfile.error instanceof Error ? updateProfile.error.message : 'Could not save.') : null;

  // Mandatory gate (user-directed 2026-09-28): every Basic field is required.
  // The rule is mirrored server-side in UpdateBasicDetails, so the asterisk is
  // real rather than client-only theatre (§3.4).
  const values = { ...basic.value, description: about.value };
  const missing = missingRequired('basic', values);
  const showErrors = dirty;
  const err = (key: string) => fieldError('basic', key, values, showErrors);
  // The official email only needs a fresh proof when it actually changes.
  const officialEmailChanged =
    (basic.value.official_email || '').trim().toLowerCase() !== (c.official_email || '').trim().toLowerCase();
  const invalid = missing.length > 0 || !aboutValid || (officialEmailChanged && !officialEmailToken);

  // Website read-mode link: never double the scheme (https://https://…).
  const websiteHref = c.website
    ? (/^https?:\/\//i.test(c.website) ? c.website : `https://${c.website}`)
    : undefined;

  async function save() {
    const payload: Record<string, unknown> = {
      ...basic.value,
      students_count: basic.value.students_count ? Number(basic.value.students_count) : null,
      description: about.value,
    };
    if (officialEmailChanged) {
      payload.emailVerificationTokens = { official_email: officialEmailToken };
    }
    await updateProfile.mutateAsync(payload);
    basic.markSaved();
    about.markSaved();
  }

  const { inCard } = useSectionSaveAction('basic', {
    dirty,
    pending: updateProfile.isPending,
    error,
    invalid,
    save,
  });

  // Quick-info stat tiles (D6 — real figures only, no fabricated counts).
  const quick = [
    {
      label: 'Total courses', value: String(c.courses.length || 0), accent: T.growth, icon: <I.BookOpen size={17} />,
    },
    {
      label: 'Students',
      value: c.students_count != null ? String(c.students_count) : '—',
      accent: T.trust,
      icon: <I.Users size={17} />,
    },
    {
      label: 'Placement rate',
      value: c.placement?.percentage != null ? `${Math.round(c.placement.percentage)}%` : '—',
      accent: '#7C3AED',
      icon: <I.TrendingUp size={17} />,
    },
    {
      label: 'Campus size',
      value: c.infra?.campus_area || '—',
      accent: T.action,
      icon: <I.MapPin size={17} />,
    },
  ];

  // basicFields drives the edit grid. Every Basic field is mandatory
  // (user-directed 2026-09-28); the same list lives server-side.
  const basicFields: Array<{ key: string; label: string; placeholder?: string; numeric?: boolean; year?: boolean }> = [
    { key: 'name', label: 'Name' },
    { key: 'short_name', label: 'Short name' },
    { key: 'established_year', label: 'Year established', year: true },
    { key: 'website', label: 'Website', placeholder: 'https://…' },
    { key: 'official_email', label: 'Official email' },
    { key: 'official_phone', label: 'Official phone' },
    { key: 'alt_phone', label: 'Alt phone' },
    { key: 'students_count', label: 'Students', numeric: true },
    { key: 'linkedin_url', label: 'LinkedIn', placeholder: 'https://…' },
    { key: 'twitter_url', label: 'Twitter / X', placeholder: 'https://…' },
    { key: 'instagram_url', label: 'Instagram', placeholder: 'https://…' },
    { key: 'youtube_url', label: 'YouTube', placeholder: 'https://…' },
    { key: 'facebook_url', label: 'Facebook', placeholder: 'https://…' },
  ];

  return (
    <Card className={embedded ? "space-y-5 !rounded-none !border-0 !bg-transparent !p-0 !shadow-none" : "p-5 space-y-5"}>
      {/* Panel header: title + saved-status indicator + Edit toggle */}
      {!embedded && <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-base font-bold" style={{ color: T.ink }}>Basic Information</p>
          <p className="text-xs mt-0.5" style={{ color: C.body }}>Your institution&apos;s core public details.</p>
        </div>
        <Btn tone="trust" variant={editing ? 'outline' : 'solid'} className="!text-xs" onClick={() => setEditing(!editing)}>
          <I.Pencil size={13} className="mr-1 inline" /> {editing ? 'Cancel' : 'Edit'}
        </Btn>
      </div>}

      {/* Quick info stat tiles */}
      {!embedded && <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {quick.map((q) => (
          <div key={q.label} className="rounded-xl border p-3.5"
            style={{ background: `${q.accent}0f`, borderColor: `${q.accent}26` }}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                style={{ background: `${q.accent}14`, color: q.accent }}>{q.icon}</div>
              <p className="text-[11px] font-medium" style={{ color: C.body }}>{q.label}</p>
            </div>
            <p className="text-xl font-extrabold" style={{ color: T.ink }}>{q.value}</p>
          </div>
        ))}
      </div>}

      {/* Basic details grid — read or edit mode */}
      {editing ? (
        <div className="grid md:grid-cols-2 gap-3">
          {basicFields.map(({ key, label, placeholder, numeric, year }) => (
            key === 'official_email' ? (
              <EmailOtpField
                key={key}
                label={label}
                value={basic.value[key] ?? ''}
                onChange={(v) => basic.setValue({ ...basic.value, [key]: v })}
                purpose="verify:college-profile-edit"
                requireOtp={officialEmailChanged}
                institutional={officialEmailChanged}
                required
                onVerified={setOfficialEmailToken}
                compact
              />
            ) : (
              <Field key={key} label={label} required error={err(key)}>
                <TInput
                  required
                  placeholder={placeholder}
                  inputMode={numeric ? 'numeric' : undefined}
                  value={basic.value[key]}
                  onChange={(e) => {
                    let v = e.target.value;
                    if (year) v = v.replace(/\D/g, '').slice(0, 4);
                    else if (numeric) v = v.replace(/\D/g, '');
                    basic.setValue({ ...basic.value, [key]: v });
                  }}
                />
              </Field>
            )
          ))}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          <InfoTile icon={<I.Building size={17} />} label="Name" value={c.name || '—'} />
          <InfoTile icon={<I.Tag size={17} />} label="Short name" value={c.short_name || '—'} accent={T.growth} />
          <InfoTile icon={<I.Calendar size={17} />} label="Established" value={c.established_year ? String(c.established_year) : '—'} accent={T.action} />
          <InfoTile icon={<I.GraduationCap size={17} />} label="Institution type" value={c.institution_type || '—'} accent="#7C3AED" />
          <InfoTile icon={<I.Mail size={17} />} label="Official email" value={c.official_email || '—'} accent={T.growth} />
          <InfoTile icon={<I.Phone size={17} />} label="Official phone" value={c.official_phone || '—'} accent={T.action} />
          <InfoTile
            icon={<I.Globe size={17} />} label="Website" accent="#7C3AED"
            value={c.website || '—'}
            action={websiteHref ? (
              <a href={websiteHref} target="_blank" rel="noreferrer"
                className="text-[11px] font-semibold inline-flex items-center gap-1"
                style={{ color: T.trust }}>
                <I.ExternalLink size={12} />
              </a>
            ) : undefined}
          />
        </div>
      )}

      {/* About your institution */}
      <div className="space-y-2 pt-1">
        <Field
          label="About your institution"
          required
          error={!aboutValid ? 'Description must be 500 characters or fewer.' : err('description')}
        >
          <textarea
            value={about.value}
            onChange={(e) => about.setValue(e.target.value)}
            rows={4}
            maxLength={500}
            placeholder="Write a brief description of your institution…"
            className="w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2"
            style={{ borderColor: C.border, color: T.ink, fontFamily: 'inherit' }}
          />
        </Field>
        <div className="flex items-center justify-between">
          <p className="text-xs" style={{ color: C.body }}>Brief description shown on your public college profile.</p>
          <p className="text-[11px] font-medium" style={{ color: aboutValid ? C.muted : C.danger }}>
            {about.value.length}/500
          </p>
        </div>
      </div>
      {!classificationEditable && <p className="text-[11px]" style={{ color: C.muted }}>
        Institution type and Ownership are set by AARVETHU at verification, so they are not editable here.
      </p>}
      {!inCard && editing && (
        <SectionSaveFooter
          dirty={dirty}
          pending={updateProfile.isPending}
          error={error}
          invalid={invalid}
          invalidMessage="Fill every required field (marked *) before saving."
          onSave={save}
          onCancel={editing ? () => setEditing(false) : undefined}
        />
      )}
    </Card>
  );
}
