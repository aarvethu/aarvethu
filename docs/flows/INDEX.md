# Flow Index

Machine-checked registry of every flow spec. `spine` flows are deep-traced in
full; `leaf` flows are compact `DRAFT` stubs kept discoverable via `glob` and
expanded only when touched or audited. Validate with `node scripts/check-flows.mjs`.

| Flow ID | Domain | Tier | Status | Coverage | Mismatch | Spec |
|---|---|---|---|---|---|---|
| `external-admissions/activation-and-refund` | external-admissions | spine | Active | PARTIAL | MISMATCH_FOUND | [spec](./external-admissions/activation-and-refund.md) |
| `identity/session-and-role-auth` | identity | spine | Active | PARTIAL | none | [spec](./identity/session-and-role-auth.md) |
| `admissions/application-payment-refund` | admissions | spine | Active | PARTIAL | none | [spec](./admissions/application-payment-refund.md) |
| `catalog/college-profile-publish-trust` | catalog | spine | Active | PARTIAL | none | [spec](./catalog/college-profile-publish-trust.md) |
| `billing/credit-ledger-and-refund` | billing | spine | Active | PARTIAL | none | [spec](./billing/credit-ledger-and-refund.md) |
| `governance/audit-retention-and-incident` | governance | spine | Active | PARTIAL | none | [spec](./governance/audit-retention-and-incident.md) |
| `external-admissions/guide-terms-and-agreements` | external-admissions | leaf | Draft | PARTIAL | none | [spec](./external-admissions/guide-terms-and-agreements.md) |
| `external-admissions/second-dashboard-nila-grievance` | external-admissions | leaf | Draft | PARTIAL | none | [spec](./external-admissions/second-dashboard-nila-grievance.md) |
| `identity/student-mobile-and-qa-accounts` | identity | leaf | Draft | PARTIAL | none | [spec](./identity/student-mobile-and-qa-accounts.md) |
| `admissions/guide-act-as-and-crm` | admissions | leaf | Draft | PARTIAL | none | [spec](./admissions/guide-act-as-and-crm.md) |
| `catalog/college-search-and-sponsored-placement` | catalog | leaf | Draft | PARTIAL | none | [spec](./catalog/college-search-and-sponsored-placement.md) |
| `catalog/course-taxonomy-and-definitions` | catalog | leaf | Draft | PARTIAL | none | [spec](./catalog/course-taxonomy-and-definitions.md) |
| `billing/college-invoicing-and-payouts` | billing | leaf | Draft | PARTIAL | none | [spec](./billing/college-invoicing-and-payouts.md) |
| `billing/guide-lead-tiers-and-wallet` | billing | leaf | Draft | PARTIAL | none | [spec](./billing/guide-lead-tiers-and-wallet.md) |
| `governance/incident-console-and-error-codes` | governance | leaf | Draft | PARTIAL | none | [spec](./governance/incident-console-and-error-codes.md) |
| `governance/site-pages-legal-versions` | governance | leaf | Draft | PARTIAL | none | [spec](./governance/site-pages-legal-versions.md) |
| `platform/growth-engine-and-profile-form-builder` | platform | leaf | Draft | PARTIAL | none | [spec](./platform/growth-engine-and-profile-form-builder.md) |
| `student/kyc-and-digital-id` | student | leaf | Draft | PARTIAL | none | [spec](./student/kyc-and-digital-id.md) |
| `guide/guide-profile-kyc-and-offers` | guide | leaf | Draft | PARTIAL | none | [spec](./guide/guide-profile-kyc-and-offers.md) |
| `partners/partner-registration-and-landing-assets` | partners | leaf | Draft | PARTIAL | none | [spec](./partners/partner-registration-and-landing-assets.md) |
| `trustscore/aarvethu-score` | trustscore | leaf | Draft | MISSING_TEST | none | [spec](./trustscore/aarvethu-score.md) |
| `engagement/notifications-and-chats` | engagement | leaf | Draft | MISSING_TEST | none | [spec](./engagement/notifications-and-chats.md) |

## Conventions

- Flow path is `<domain>/<flow-id>.md`; `flow_id` in frontmatter equals the path
  without `.md`.
- Status: `Draft` (stub/untraced), `Active` (current), `Superseded`.
- Coverage: `COVERED`, `PARTIAL`, `MISSING_TEST`; `last_verified` stays `null`
  until a real run on the spec's verify command.
- `mismatch: MISMATCH_FOUND` requires a non-empty `## Mismatches and open gaps`
  section and blocks a "no gaps" claim until a forward fix lands.
