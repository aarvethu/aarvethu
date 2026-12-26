// partner-application-form.tsx — the Wave 2 full partner-application form
// (migration 145; flows PUB-APPLY-GUIDE / COLLEGE / LEARNING / CAREER).
//
// One form, four conditional tracks. Every option list mirrors the server's
// payload validation (server/internal/domain/partnerreq/applications.go) via
// lib/partner-onboarding.ts, and the declaration is the verbatim v1 statement
// the server requires. The form proves mailbox ownership with EmailOtpField
// (purpose verify:partner-request) before submission.
'use client';
import { useState } from 'react';
import { Btn, Field, SearchSelect, TInput } from '@/components/ui';
import { EmailOtpField } from '@/components/email-otp-field';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { usePartnerApplication, usePartnerResubmit } from '@/hooks/use-partner-applications';
import {
  APPLICATION_KIND_OPTIONS,
  CAREER_FUNCTIONS,
  CAREER_INDUSTRIES,
  CAREER_INTERNSHIP_MODES,
  CAREER_JOB_TYPES,
  CAREER_OPPORTUNITIES,
  CAREER_PARTNER_TYPES,
  CAREER_WORK_MODES,
  COLLEGE_AFFILIATION_TYPES,
  COLLEGE_INSTITUTION_TYPES,
  COLLEGE_PURPOSES,
  GUIDE_APPLICANT_TYPES,
  GUIDE_CONSULTANCY_ROLES,
  GUIDE_LANGUAGES,
  LEARNING_CATEGORIES,
  LEARNING_DELIVERY_MODES,
  LEARNING_FEE_MODELS,
  LEARNING_ISSUER_TYPES,
  LEARNING_PROVIDER_TYPES,
  LEARNING_SUBJECTS,
  PARTNER_DECLARATIONS,
  buildPartnerApplicationPayload,
  type PartnerApplicationKind,
} from '@/lib/partner-onboarding';

type Values = Record<string, string>;
type Lists = Record<string, string[]>;

const opts = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

const splitList = (raw: string): string[] =>
  raw.split(',').map((s) => s.trim()).filter(Boolean);

export function PartnerApplicationForm({
  initialKind,
  lockKind = false,
  onSuccess,
  resubmit,
}: {
  initialKind?: PartnerApplicationKind;
  lockKind?: boolean;
  onSuccess?: (reference: string) => void;
  resubmit?: { applicationId: string; token: string };
}) {
  const [kind, setKind] = useState<PartnerApplicationKind>(initialKind ?? 'college');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [org, setOrg] = useState('');
  const [proof, setProof] = useState('');  const [v, setV] = useState<Values>({});
  const [lists, setLists] = useState<Lists>({});
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const apply = usePartnerApplication();
  const sendCorrection = usePartnerResubmit();
  const pending = resubmit ? sendCorrection.isPending : apply.isPending;

  const set = (key: string) => (value: string) => setV((p) => ({ ...p, [key]: value }));
  const setList = (key: string) => (next: string[]) => setLists((p) => ({ ...p, [key]: next }));
  const toggleIn = (key: string, value: string) =>
    setList(key)(
      (lists[key] ?? []).includes(value)
        ? (lists[key] ?? []).filter((x) => x !== value)
        : [...(lists[key] ?? []), value],
    );
  const val = (key: string) => v[key] ?? '';
  const list = (key: string) => lists[key] ?? [];

  const declaration = PARTNER_DECLARATIONS[kind];
  const payload = buildPartnerApplicationPayload(kind, { strings: v, arrays: lists });
  const ready =
    name.trim() !== '' &&
    email.trim() !== '' &&
    phone.trim() !== '' &&
    proof !== '' &&
    val('declaration') === 'yes';

  const submit = () => {
    setError('');
    const handlers = {
      onSuccess: (res: { application?: { application_id?: string } }) => {
        const id = res.application?.application_id ?? resubmit?.applicationId ?? '';
        setReference(id);
        onSuccess?.(id);
      },
      onError: (e: unknown) =>
        setError(e instanceof Error ? e.message : 'Could not submit the application.'),
    };
    if (resubmit) {
      sendCorrection.mutate(
        {
          applicationId: resubmit.applicationId,
          token: resubmit.token,
          email,
          kind,
          payload,
          emailVerificationToken: proof,
        },
        handlers,
      );
      return;
    }
    apply.mutate(
      { kind, name, email, phone, org, payload, emailVerificationToken: proof },
      handlers,
    );
  };

  if (reference) {
    return (
      <div className="max-w-3xl">
        <h3 className="text-2xl font-semibold text-lumina-foreground">
          {resubmit ? 'Correction sent' : 'Application received'}
        </h3>
        <p className="mt-2 text-sm text-lumina-muted-foreground">
          Reference <span className="font-mono">{reference}</span>.{' '}
          {resubmit
            ? 'Our team will review the updated details and email the decision to'
            : 'Our team reviews new applications and emails the decision to'}{' '}
          {email.trim()}.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-4">
      <Field label="Partner type" required>
        <SearchSelect
          options={APPLICATION_KIND_OPTIONS.map((o) => ({ ...o }))}
          value={kind}
          onChange={(next) => setKind(next as PartnerApplicationKind)}
          disabled={lockKind}
          placeholder="Choose the partner track…"
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact name" required>
          <TInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
        </Field>
        <Field label="Contact phone" required>
          <TInput type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
        </Field>
        <Field label="Organisation" hint="Leave empty for individual guides.">
          <TInput value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Organisation name" />
        </Field>
      </div>

      {kind === 'guide' && <GuideFields val={val} list={list} set={set} toggle={toggleIn} setList={setList} />}
      {kind === 'college' && <CollegeFields val={val} list={list} set={set} toggle={toggleIn} setList={setList} />}
      {kind === 'learning' && <LearningFields val={val} list={list} set={set} toggle={toggleIn} />}
      {kind === 'career' && <CareerFields val={val} list={list} set={set} toggle={toggleIn} />}

      <Field label="Verify your email" required>
        <EmailOtpField
          label="Contact email"
          value={email}
          onChange={(next) => {
            setEmail(next);
            setProof('');
          }}
          purpose="verify:partner-request"
          onVerified={(token) => setProof(token ?? '')}
          hint="We verify this so we can send the decision"
        />
      </Field>

      <fieldset className="rounded-2xl border border-lumina-border p-4">
        <legend className="px-1 text-sm font-semibold text-lumina-foreground">Declaration</legend>
        <label className="flex items-start gap-3 text-sm text-lumina-foreground">
          <input
            type="checkbox"
            checked={val('declaration') === 'yes'}
            onChange={(e) => set('declaration')(e.target.checked ? 'yes' : '')}
            className="mt-1 h-5 w-5"
          />
          <span>
            {declaration.text}{' '}
            <span className="text-lumina-muted-foreground">(version {declaration.version})</span>
          </span>
        </label>
      </fieldset>

      {error ? <StudentInlineError>{error}</StudentInlineError> : null}
      <Btn tone="action" full onClick={submit} disabled={!ready || pending}>
        {pending ? 'Submitting…' : resubmit ? 'Send correction' : 'Submit application'}
      </Btn>
    </div>
  );
}

type Bag = {
  val: (key: string) => string;
  list: (key: string) => string[];
  set: (key: string) => (value: string) => void;
  toggle: (key: string, value: string) => void;
  setList?: (key: string) => (next: string[]) => void;
};

function CheckRow({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <label className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-lumina-border px-3 text-sm">
      <input type="checkbox" className="h-4 w-4" checked={checked} onChange={onToggle} />
      {label}
    </label>
  );
}

function GuideFields({ val, list, set, toggle, setList }: Bag) {
  const consultancy = val('applicant_type') === 'consultancy';
  const pairs = list('location_pairs');
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Applicant type" required>
          <SearchSelect
            options={GUIDE_APPLICANT_TYPES.map((o) => ({ ...o }))}
            value={val('applicant_type')}
            onChange={set('applicant_type')}
            placeholder="Individual or consultancy…"
          />
        </Field>
        {consultancy && (
          <>
            <Field label="Consultancy legal name" required>
              <TInput value={val('legal_name')} onChange={(e) => set('legal_name')(e.target.value)} />
            </Field>
            <Field label="Work email" required hint="Must be an institutional domain.">
              <TInput type="email" value={val('work_email')} onChange={(e) => set('work_email')(e.target.value)} />
            </Field>
            <Field label="Your role" required>
              <SearchSelect
                options={opts(GUIDE_CONSULTANCY_ROLES)}
                value={val('role')}
                onChange={set('role')}
                placeholder="Role in the consultancy…"
              />
            </Field>
            {val('role') === 'Other' && (
              <Field label="Role details" required>
                <TInput value={val('role_other')} onChange={(e) => set('role_other')(e.target.value)} />
              </Field>
            )}
          </>
        )}
        <Field label="Experience (years)" hint="Optional, whole years, zero or more.">
          <TInput
            type="number"
            min={0}
            step={1}
            value={val('experience_years')}
            onChange={(e) => set('experience_years')(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Languages" required hint="Choose every language you can guide in.">
        <div className="flex flex-wrap gap-2">
          {GUIDE_LANGUAGES.map((lang) => (
            <CheckRow key={lang} label={lang} checked={list('languages').includes(lang)} onToggle={() => toggle('languages', lang)} />
          ))}
        </div>
      </Field>
      <Field label="Districts you cover" required hint="Add one state and district pair at a time.">
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <TInput value={val('pair_state')} onChange={(e) => set('pair_state')(e.target.value)} placeholder="State" />
            <TInput value={val('pair_district')} onChange={(e) => set('pair_district')(e.target.value)} placeholder="District" />
          </div>
          <Btn
            variant="outline"
            size="sm"
            type="button"
            onClick={() => {
              const state = val('pair_state').trim();
              const district = val('pair_district').trim();
              if (!state || !district || !setList) return;
              setList('location_pairs')([...pairs, `${state}|${district}`]);
              set('pair_state')('');
              set('pair_district')('');
            }}
          >
            Add district
          </Btn>
          {pairs.length > 0 && (
            <ul className="space-y-1 text-sm text-lumina-foreground">
              {pairs.map((p, i) => (
                <li key={`${p}-${i}`} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                  <span>{p.replace('|', ' — ')}</span>
                  <button
                    type="button"
                    className="min-h-[40px] px-2 text-sm text-red-700"
                    onClick={() => setList?.('location_pairs')(pairs.filter((_, idx) => idx !== i))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>
    </>
  );
}

function CollegeFields({ val, list, set, toggle }: Bag) {
  const purpose = list('purpose');
  const affiliation = val('affiliation_type');
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Institution type" required>
          <SearchSelect
            options={opts(COLLEGE_INSTITUTION_TYPES)}
            value={val('institution_type')}
            onChange={set('institution_type')}
            placeholder="College, University…"
          />
        </Field>
        {val('institution_type') === 'Other' && (
          <Field label="Institution type details" required>
            <TInput value={val('institution_type_other')} onChange={(e) => set('institution_type_other')(e.target.value)} />
          </Field>
        )}
        <Field label="Institution name" required>
          <TInput value={val('institution_name')} onChange={(e) => set('institution_name')(e.target.value)} />
        </Field>
        <Field label="District" required>
          <TInput value={val('district')} onChange={(e) => set('district')(e.target.value)} />
        </Field>
        <Field label="Campus name">
          <TInput value={val('campus_name')} onChange={(e) => set('campus_name')(e.target.value)} />
        </Field>
        <Field label="Legal name" hint="Required when the campus name is empty.">
          <TInput value={val('legal_name')} onChange={(e) => set('legal_name')(e.target.value)} />
        </Field>
        <Field label="Website" required>
          <TInput value={val('website')} onChange={(e) => set('website')(e.target.value)} placeholder="https://…" />
        </Field>
        <Field label="Official email" required hint="Must be an institutional domain.">
          <TInput type="email" value={val('official_email')} onChange={(e) => set('official_email')(e.target.value)} />
        </Field>
        <Field label="Affiliation" required>
          <SearchSelect
            options={COLLEGE_AFFILIATION_TYPES.map((o) => ({ ...o }))}
            value={affiliation}
            onChange={set('affiliation_type')}
            placeholder="Affiliation type…"
          />
        </Field>
        {affiliation === 'affiliated' && (
          <Field label="Awarding university" required>
            <TInput value={val('awarding_university')} onChange={(e) => set('awarding_university')(e.target.value)} />
          </Field>
        )}
        {affiliation === 'other' && (
          <Field label="Awarding body details" required>
            <TInput value={val('affiliation_details')} onChange={(e) => set('affiliation_details')(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label="What do you want to do on AARVETHU?" required>
        <div className="flex flex-wrap gap-2">
          {COLLEGE_PURPOSES.map((p) => (
            <CheckRow key={p.value} label={p.label} checked={purpose.includes(p.value)} onToggle={() => toggle('purpose', p.value)} />
          ))}
        </div>
      </Field>
      {purpose.includes('listing') && (
        <Field label="Listing choice" required>
          <SearchSelect
            options={[
              { value: 'new', label: 'New listing' },
              { value: 'update', label: 'Update existing' },
            ]}
            value={val('listing_choice')}
            onChange={set('listing_choice')}
            placeholder="New or update…"
          />
        </Field>
      )}
      {purpose.includes('admissions') && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Intake year" required>
            <TInput type="number" min={1950} max={2100} value={val('intake_year')} onChange={(e) => set('intake_year')(e.target.value)} />
          </Field>
          <Field label="Programme areas" required hint="Comma separated.">
            <TInput value={val('programme_areas_raw')} onChange={(e) => set('programme_areas_raw')(e.target.value)} />
          </Field>
        </div>
      )}
      {purpose.includes('counselling') && (
        <Field label="Counselling languages" required hint="Comma separated.">
          <TInput value={val('languages_raw')} onChange={(e) => set('languages_raw')(e.target.value)} />
        </Field>
      )}
    </>
  );
}

function LearningFields({ val, list, set, toggle }: Bag) {
  const categories = list('categories');
  const delivery = val('delivery_mode');
  const feeModel = val('fee_model');
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Provider type" required>
          <SearchSelect
            options={opts(LEARNING_PROVIDER_TYPES)}
            value={val('provider_type')}
            onChange={set('provider_type')}
            placeholder="Provider type…"
          />
        </Field>
        {val('provider_type') === 'Other' && (
          <Field label="Provider type details" required>
            <TInput value={val('provider_type_other')} onChange={(e) => set('provider_type_other')(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label="Offering categories" required>
        <div className="flex flex-wrap gap-2">
          {LEARNING_CATEGORIES.map((c) => (
            <CheckRow key={c} label={c} checked={categories.includes(c)} onToggle={() => toggle('categories', c)} />
          ))}
        </div>
      </Field>
      {categories.includes('Other') && (
        <Field label="Category details" required>
          <TInput value={val('category_other')} onChange={(e) => set('category_other')(e.target.value)} />
        </Field>
      )}
      {categories.includes('Certification') && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Certification issuer" required>
            <SearchSelect
              options={LEARNING_ISSUER_TYPES.map((o) => ({ ...o }))}
              value={val('issuer_type')}
              onChange={set('issuer_type')}
              placeholder="Who issues certificates…"
            />
          </Field>
          {val('issuer_type') === 'external' && (
            <Field label="External issuer name" required>
              <TInput value={val('issuer_name')} onChange={(e) => set('issuer_name')(e.target.value)} />
            </Field>
          )}
        </div>
      )}
      <Field label="Subjects" required>
        <div className="flex flex-wrap gap-2">
          {LEARNING_SUBJECTS.map((s) => (
            <CheckRow key={s} label={s} checked={list('subjects').includes(s)} onToggle={() => toggle('subjects', s)} />
          ))}
        </div>
      </Field>
      {list('subjects').includes('Other') && (
        <Field label="Subject details" required>
          <TInput value={val('subject_other')} onChange={(e) => set('subject_other')(e.target.value)} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Delivery mode" required>
          <SearchSelect
            options={LEARNING_DELIVERY_MODES.map((o) => ({ ...o }))}
            value={delivery}
            onChange={set('delivery_mode')}
            placeholder="How courses run…"
          />
        </Field>
        {delivery !== 'online' && delivery !== '' && (
          <>
            <Field label="Training state" required>
              <TInput value={val('training_state')} onChange={(e) => set('training_state')(e.target.value)} />
            </Field>
            <Field label="Training city" required>
              <TInput value={val('training_city')} onChange={(e) => set('training_city')(e.target.value)} />
            </Field>
            <Field label="Venues" hint="Comma separated.">
              <TInput value={val('venues_raw')} onChange={(e) => set('venues_raw')(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Fee model" required>
          <SearchSelect
            options={LEARNING_FEE_MODELS.map((o) => ({ ...o }))}
            value={feeModel}
            onChange={set('fee_model')}
            placeholder="Free, paid or both…"
          />
        </Field>
      </div>
      {(feeModel === 'paid' || feeModel === 'both') && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fee details" required>
            <TInput value={val('fee_details')} onChange={(e) => set('fee_details')(e.target.value)} />
          </Field>
          <Field label="Refund details" required>
            <TInput value={val('refund_details')} onChange={(e) => set('refund_details')(e.target.value)} />
          </Field>
        </div>
      )}
    </>
  );
}

function CareerFields({ val, list, set, toggle }: Bag) {
  const opportunities = list('opportunities');
  const recruiter = val('partner_type') === 'authorised_recruiter';
  const workMode = val('work_mode');
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Partner type" required>
          <SearchSelect
            options={CAREER_PARTNER_TYPES.map((o) => ({ ...o }))}
            value={val('partner_type')}
            onChange={set('partner_type')}
            placeholder="Employer or recruiter…"
          />
        </Field>
        {recruiter && (
          <>
            <Field label="Represented employer" required>
              <TInput value={val('represented_employer')} onChange={(e) => set('represented_employer')(e.target.value)} />
            </Field>
            <Field label="Authority to recruit" required>
              <TInput value={val('authority')} onChange={(e) => set('authority')(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Industry" required>
          <SearchSelect
            options={opts(CAREER_INDUSTRIES)}
            value={val('industry')}
            onChange={set('industry')}
            placeholder="Industry…"
          />
        </Field>
        {val('industry') === 'Other' && (
          <Field label="Industry details" required>
            <TInput value={val('industry_other')} onChange={(e) => set('industry_other')(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label="Opportunity types" required>
        <div className="flex flex-wrap gap-2">
          {CAREER_OPPORTUNITIES.map((o) => (
            <CheckRow key={o.value} label={o.label} checked={opportunities.includes(o.value)} onToggle={() => toggle('opportunities', o.value)} />
          ))}
        </div>
      </Field>
      {opportunities.includes('internship') && (
        <Field label="Internship pay" required>
          <SearchSelect
            options={CAREER_INTERNSHIP_MODES.map((o) => ({ ...o }))}
            value={val('internship_mode')}
            onChange={set('internship_mode')}
            placeholder="Paid, unpaid or both…"
          />
        </Field>
      )}
      {opportunities.includes('job') && (
        <Field label="Job types" required>
          <SearchSelect
            options={CAREER_JOB_TYPES.map((o) => ({ ...o }))}
            value={val('job_type')}
            onChange={set('job_type')}
            placeholder="Full-time, part-time or contract…"
          />
        </Field>
      )}
      {opportunities.includes('campus_hiring') && (
        <Field label="Graduation year" required>
          <TInput type="number" min={1950} max={2100} value={val('graduation_year')} onChange={(e) => set('graduation_year')(e.target.value)} />
        </Field>
      )}
      {opportunities.includes('other') && (
        <Field label="Other opportunity details" required>
          <TInput value={val('other_details')} onChange={(e) => set('other_details')(e.target.value)} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Work mode" required>
          <SearchSelect
            options={CAREER_WORK_MODES.map((o) => ({ ...o }))}
            value={workMode}
            onChange={set('work_mode')}
            placeholder="Remote, on-site or hybrid…"
          />
        </Field>
        {workMode !== 'remote' && workMode !== '' && (
          <>
            <Field label="Work city" required>
              <TInput value={val('city')} onChange={(e) => set('city')(e.target.value)} />
            </Field>
            <Field label="Work state" required>
              <TInput value={val('state')} onChange={(e) => set('state')(e.target.value)} />
            </Field>
            <Field label="Locations" hint="Comma separated.">
              <TInput value={val('locations_raw')} onChange={(e) => set('locations_raw')(e.target.value)} />
            </Field>
          </>
        )}
      </div>
      <Field label="Hiring functions" required>
        <div className="flex flex-wrap gap-2">
          {CAREER_FUNCTIONS.map((fn) => (
            <CheckRow key={fn} label={fn} checked={list('functions').includes(fn)} onToggle={() => toggle('functions', fn)} />
          ))}
        </div>
      </Field>
      {list('functions').includes('Other') && (
        <Field label="Function details" required>
          <TInput value={val('function_other')} onChange={(e) => set('function_other')(e.target.value)} />
        </Field>
      )}
    </>
  );
}
