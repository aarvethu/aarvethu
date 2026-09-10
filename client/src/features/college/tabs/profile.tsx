// features/college/tabs/profile.tsx — the college portal Profile editor tab.
'use client';
import { useState } from 'react';
import { Btn, Card, Field, TInput, SearchSelect } from '@/components/ui';
import { useUpdateProfile, useUpdateSection } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { INDIA_STATES, DISTRICTS_BY_STATE } from '@/lib/india';
import type { CollegeDetail } from '@/hooks/use-college-detail';

export function ProfileTab({ c }: { c: CollegeDetail }) {
  const { notify } = useToast();
  const updateProfile = useUpdateProfile();
  const updateSection = useUpdateSection();

  const [basic, setBasic] = useState({
    name: c.name || '', short_name: c.short_name || '', established_year: String(c.established_year || ''),
    website: c.website || '', official_email: c.official_email || '', official_phone: c.official_phone || '',
    alt_phone: c.alt_phone || '',
  });
  const [legal, setLegal] = useState({
    aishe: c.legal?.aishe || '', ugc: c.legal?.ugc || '', aicte: c.legal?.aicte || '',
    naac: c.legal?.naac || '', nba: c.legal?.nba || '', nirf: c.legal?.nirf || '',
    affiliation_number: c.legal?.affiliation_number || '', validity: c.legal?.validity || '',
  });
  const [rep, setRep] = useState({
    name: c.representative?.name || '', designation: c.representative?.designation || '',
    email: c.representative?.email || '', mobile: c.representative?.mobile || '',
    department: c.representative?.department || '',
  });
  const [loc, setLoc] = useState({
    state: c.state || '', district: c.district || '', city: c.city || '',
    locality: c.locality || '', pin: c.pin || '', address: c.address || '',
  });
  const [bank, setBank] = useState({
    account_name: c.bank_details?.account_name || '', account_number: c.bank_details?.account_number || '',
    ifsc: c.bank_details?.ifsc || '',
  });

  function saveBasic() {
    updateProfile.mutate(basic as Record<string, string>, { onSuccess: () => notify('Saved.') });
  }
  function saveLocation() {
    updateProfile.mutate(loc as Record<string, string>, { onSuccess: () => notify('Saved.') });
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <p className="text-sm font-bold">Basic details</p>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Name"><TInput value={basic.name} onChange={(e) => setBasic({ ...basic, name: e.target.value })} /></Field>
          <Field label="Short name"><TInput value={basic.short_name} onChange={(e) => setBasic({ ...basic, short_name: e.target.value })} /></Field>
          <Field label="Year established"><TInput value={basic.established_year} onChange={(e) => setBasic({ ...basic, established_year: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
          <Field label="Website"><TInput value={basic.website} onChange={(e) => setBasic({ ...basic, website: e.target.value })} /></Field>
          <Field label="Official email"><TInput value={basic.official_email} onChange={(e) => setBasic({ ...basic, official_email: e.target.value })} /></Field>
          <Field label="Official phone"><TInput value={basic.official_phone} onChange={(e) => setBasic({ ...basic, official_phone: e.target.value })} /></Field>
          <Field label="Alt phone"><TInput value={basic.alt_phone} onChange={(e) => setBasic({ ...basic, alt_phone: e.target.value })} /></Field>
        </div>
        <Btn className="!text-xs" onClick={saveBasic}>Save basic details</Btn>
      </Card>

      <Card className="p-4 space-y-3">
        <p className="text-sm font-bold">Legal &amp; recognition</p>
        <div className="grid md:grid-cols-2 gap-3">
          {(
            [
              ['aishe', 'AISHE Code'], ['ugc', 'UGC recognition'], ['aicte', 'AICTE approval'],
              ['naac', 'NAAC'], ['nba', 'NBA'], ['nirf', 'NIRF'],
              ['affiliation_number', 'Affiliation number'], ['validity', 'Accreditation validity'],
            ] as [keyof typeof legal, string][]
          ).map(([k, l]) => (
            <Field key={k} label={l}>
              <TInput value={legal[k] || ''} onChange={(e) => setLegal({ ...legal, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'legal', data: legal as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
          Save legal &amp; recognition
        </Btn>
      </Card>

      <Card className="p-4 space-y-3">
        <p className="text-sm font-bold">Official representative</p>
        <div className="grid md:grid-cols-2 gap-3">
          {(
            [
              ['name', 'Name'], ['designation', 'Designation'], ['email', 'Official email'],
              ['mobile', 'Official mobile'], ['department', 'Department'],
            ] as [keyof typeof rep, string][]
          ).map(([k, l]) => (
            <Field key={k} label={l}>
              <TInput value={rep[k] || ''} onChange={(e) => setRep({ ...rep, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'representative', data: rep as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
          Save official representative
        </Btn>
      </Card>

      <Card className="p-4 space-y-3">
        <p className="text-sm font-bold">Location</p>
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
        <Btn className="!text-xs" onClick={saveLocation}>Save location</Btn>
      </Card>

      <Card className="p-4 space-y-3">
        <p className="text-sm font-bold">Bank details</p>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Account name"><TInput value={bank.account_name} onChange={(e) => setBank({ ...bank, account_name: e.target.value })} /></Field>
          <Field label="Account number"><TInput value={bank.account_number} onChange={(e) => setBank({ ...bank, account_number: e.target.value })} /></Field>
          <Field label="IFSC"><TInput value={bank.ifsc} onChange={(e) => setBank({ ...bank, ifsc: e.target.value })} /></Field>
        </div>
        <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'bank', data: bank as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
          Save bank details
        </Btn>
      </Card>
    </div>
  );
}
