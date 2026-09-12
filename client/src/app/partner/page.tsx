 // Partner With Us — ported from reference PartnerWithUs() (aarvethu-app-v8.html:1162–1224).
 // Public route (no RoleGate). Registers a college partner via POST /auth/register
 // with role=college — the server creates the draft catalog.colleges row +
 // college_representative and links college_id to the user (migration 020).
 // On success the partner is redirected to /college/onboarding (overview tab).
 'use client';
 import { useState } from 'react';
 import { useRouter } from 'next/navigation';
 import { T, C, PAGE_CONTAINER } from '@/lib/tokens';
  import { Btn, Card, Field, TInput, TSelect, SearchSelect, SectionHeader } from '@/components/ui';
  import { I } from '@/components/ui/icons';
  import { INDIA_STATES, DISTRICTS_BY_STATE, INSTITUTION_TYPES, PARTNER_OWNERSHIP_TYPES } from '@/lib/india';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';

 const EMAIL_RE = /^[^@]+@[^@]+\.[^@]+$/;
 const PASSWORD_OK = (p: string) => p.length >= 8 && /[a-zA-Z]/.test(p) && /[0-9]/.test(p);

 // §6.1d benefits strip — real platform value props (same copy as About).
 const BENEFITS: { icon: React.ReactNode; title: string; desc: string }[] = [
   { icon: <I.ShieldCheck size={20} />, title: 'Verified reach', desc: 'Appear beside verified colleges students actively compare.' },
   { icon: <I.TrendingUp size={20} />, title: 'Transparent outcomes', desc: 'Real placement, fee and seat data — clearly labelled.' },
   { icon: <I.Users size={20} />, title: 'One dashboard', desc: 'Manage courses, seats, documents and applications in one place.' },
 ];
 
 export default function PartnerPage() {
   const router = useRouter();
   const { register } = useAuth();
   const { notify } = useToast();
   const [submitting, setSubmitting] = useState(false);
 
   const blank = {
     institutionType: '',
     ownership: '',
     name: '',
     shortName: '',
     establishedYear: '',
     website: '',
     officialEmail: '',
     officialPhone: '',
     repName: '',
     repDesignation: '',
     repEmail: '',
     repMobile: '',
     state: '',
     district: '',
     city: '',
     pin: '',
     address: '',
     loginEmail: '',
     loginPassword: '',
   };
   const [form, setForm] = useState(blank);
   const set = (k: keyof typeof blank) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
 
   async function submit() {
     const errors: string[] = [];
     if (!form.institutionType) errors.push('Select an institution type.');
     if (!form.ownership) errors.push('Select an ownership type.');
     if (!form.name) errors.push('Institution name is required.');
     if (!EMAIL_RE.test(form.officialEmail)) errors.push('Enter a valid official email.');
     if (!form.repName) errors.push('Official representative name is required.');
     if (!form.state || !form.city) errors.push('State and city are required.');
     if (!EMAIL_RE.test(form.loginEmail)) errors.push('Enter a valid login email for the college portal.');
     if (!PASSWORD_OK(form.loginPassword)) errors.push('Portal password must be 8+ characters with a letter and a number.');
     if (errors.length) {
       notify(errors[0]);
       return;
     }
 
     setSubmitting(true);
     try {
       await register({
         email: form.loginEmail,
         password: form.loginPassword,
         name: form.name,
         role: 'college',
         consent: true,
         institutionType: form.institutionType,
         ownership: form.ownership,
         shortName: form.shortName,
         establishedYear: form.establishedYear ? Number(form.establishedYear) : undefined,
         website: form.website,
         officialEmail: form.officialEmail,
         officialPhone: form.officialPhone,
         repName: form.repName,
         repDesignation: form.repDesignation,
         repEmail: form.repEmail,
         repMobile: form.repMobile,
         state: form.state,
         district: form.district,
         city: form.city,
         pin: form.pin,
         address: form.address,
       });
       notify('Institution registered — complete your profile to submit for verification.');
       router.push('/college/onboarding');
     } catch (err) {
       notify(err instanceof Error ? err.message : 'Registration failed.');
       setSubmitting(false);
     }
   }
 
    return (
      <div>
        <div className={`${PAGE_CONTAINER} py-10`}>
          {/* Page header — enterprise style */}
          <header className="max-w-3xl mb-10">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
              Partner with us
            </p>
            <h1 className="mt-2 text-3xl md:text-4xl font-black tracking-tight" style={{ color: T.ink }}>
              Bring your institution to AARVETHU.
            </h1>
            <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: T.body }}>
              Register your college in minutes and manage courses, seats, documents and
              applications from one trusted dashboard.
            </p>
          </header>

          {/* Benefits strip */}
          <div className="grid sm:grid-cols-3 gap-4 mb-10">
            {BENEFITS.map((b) => (
              <Card key={b.title} className="p-4">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-3" style={{ background: `${T.trust}14`, color: T.trust }}>
                  {b.icon}
                </div>
                <p className="font-bold text-sm" style={{ color: T.ink }}>{b.title}</p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: T.body }}>{b.desc}</p>
              </Card>
            ))}
          </div>

          <div className="max-w-3xl mx-auto space-y-6">
            <Card className="p-5 md:p-6 space-y-4">
              <SectionHeader title="Institution details" />
              <div className="grid md:grid-cols-2 gap-3">
                <Field label="Institution type">
                  <TSelect value={form.institutionType} onChange={(e) => set('institutionType')(e.target.value)}>
                    <option value="">Select type</option>
                    {INSTITUTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </TSelect>
                </Field>
                <Field label="Ownership">
                  <TSelect value={form.ownership} onChange={(e) => set('ownership')(e.target.value)}>
                    <option value="">Select ownership</option>
                    {PARTNER_OWNERSHIP_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </TSelect>
                </Field>
                <Field label="Institution name">
                  <TInput value={form.name} onChange={(e) => set('name')(e.target.value)} />
                </Field>
                <Field label="Short name">
                  <TInput value={form.shortName} onChange={(e) => set('shortName')(e.target.value)} />
                </Field>
                <Field label="Year established">
                  <TInput
                    value={form.establishedYear}
                    onChange={(e) => set('establishedYear')(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                </Field>
                <Field label="Official website">
                  <TInput value={form.website} onChange={(e) => set('website')(e.target.value)} />
                </Field>
                <Field label="Official email">
                  <TInput value={form.officialEmail} onChange={(e) => set('officialEmail')(e.target.value)} />
                </Field>
                <Field label="Official phone">
                  <TInput value={form.officialPhone} onChange={(e) => set('officialPhone')(e.target.value)} />
                </Field>
              </div>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
              <SectionHeader title="Official representative" />
              <div className="grid md:grid-cols-2 gap-3">
                <Field label="Name">
                  <TInput value={form.repName} onChange={(e) => set('repName')(e.target.value)} />
                </Field>
                <Field label="Designation">
                  <TInput value={form.repDesignation} onChange={(e) => set('repDesignation')(e.target.value)} />
                </Field>
                <Field label="Official email">
                  <TInput value={form.repEmail} onChange={(e) => set('repEmail')(e.target.value)} />
                </Field>
                <Field label="Official mobile">
                  <TInput value={form.repMobile} onChange={(e) => set('repMobile')(e.target.value)} />
                </Field>
              </div>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
              <SectionHeader title="Location" />
              <div className="grid md:grid-cols-2 gap-3">
                <Field label="State">
                  <SearchSelect
                    options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
                    value={form.state}
                    onChange={(v) => {
                      set('state')(v);
                      set('district')('');
                      set('city')('');
                    }}
                    placeholder="Search state…"
                  />
                </Field>
                <Field label="District">
                  {DISTRICTS_BY_STATE[form.state] ? (
                    <SearchSelect
                      options={DISTRICTS_BY_STATE[form.state].map((d) => ({ value: d, label: d }))}
                      value={form.district}
                      onChange={(v) => {
                        set('district')(v);
                        set('city')('');
                      }}
                      placeholder="Search district…"
                      disabled={!form.state}
                      emptyText="No districts available yet."
                    />
                  ) : (
                    <TInput
                      value={form.district}
                      disabled={!form.state}
                      onChange={(e) => set('district')(e.target.value)}
                      placeholder={form.state ? 'Type your district' : 'Select a state first'}
                    />
                  )}
                </Field>
                <Field label="City / Town">
                  <TInput value={form.city} onChange={(e) => set('city')(e.target.value)} />
                </Field>
                <Field label="PIN code">
                  <TInput value={form.pin} onChange={(e) => set('pin')(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                </Field>
                <Field label="Full address">
                  <TInput value={form.address} onChange={(e) => set('address')(e.target.value)} />
                </Field>
              </div>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
              <SectionHeader title="Set your College Portal login" />
              <div className="grid md:grid-cols-2 gap-3">
                <Field label="Login email">
                  <TInput value={form.loginEmail} onChange={(e) => set('loginEmail')(e.target.value)} />
                </Field>
                <Field label="Password">
                  <TInput
                    type="password"
                    value={form.loginPassword}
                    onChange={(e) => set('loginPassword')(e.target.value)}
                  />
                </Field>
              </div>
            </Card>

            <p className="text-xs" style={{ color: C.muted }}>
              Documents and student details stay private and access-controlled. Student numbers are
              masked from institutions until consent.
            </p>

            <Btn className="w-full" onClick={submit} disabled={submitting}>
              {submitting ? 'Registering…' : 'Register institution'}
            </Btn>
          </div>
        </div>
      </div>
    );
 }
