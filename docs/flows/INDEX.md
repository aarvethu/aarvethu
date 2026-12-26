# Flow Index

Single machine-checked registry for `docs/flows/`. Close changes update the
canonical spec directly in place; Git history replaces versioned folders and
delta archives. Validate with `node scripts/check-flows.mjs`.

`index` flows below are behaviour specs (`spine` deep-traced in full, `leaf`
compact stubs expanded when touched or audited). `entities` are real
`schema.table` names from `server/migrations`; `statuses_events` are exact
literals that exist in code or migrations.

## Flow Specs

| Flow ID | Domain | Tier | Status | Coverage | Mismatch | Entities | Statuses/events | Spec |
|---|---|---|---|---|---|---|---|---|
| `external-admissions/activation-and-refund` | external-admissions | spine | Active | PARTIAL | none | `crm.external_admission_memberships`, `crm.external_admission_events`, `crm.external_admission_reservations`, `crm.guide_external_admissions`, `engagement.notifications`, `system.audit_log` | `external_claim.submitted`, `external_claim.needs_proof`, `external_claim.support_verified`, `external_claim.proof_uploaded`, `external_claim.approved`, `external_claim.rejected`, `external_claim.auto_rejected`, `external_claim.disputed`, `external_claim.dispute_upheld`, `external_claim.dispute_dismissed`, `external_claim.link_confirmed`, `external_claim.consent_reminder`, `external_claim.needs_proof_reminder` | [spec](./external-admissions/activation-and-refund.md) |
| `identity/session-and-role-auth` | identity | spine | Active | PARTIAL | none | `platform.users`, `platform.sessions`, `platform.email_otps`, `platform.login_attempts` | `student`, `guide`, `college`, `admin`, `support`, `OTP_MOCK_ENABLED`, `QA_TEST_ACCOUNTS_ENABLED` | [spec](./identity/session-and-role-auth.md) |
| `admissions/application-payment-refund` | admissions | spine | Active | PARTIAL | none | `admissions.applications`, `admissions.application_timeline`, `admissions.payments`, `admissions.refund_requests`, `admissions.application_documents`, `admissions.application_drafts`, `crm.guidance_requests` | `submitted`, `under_review`, `approved`, `rejected`, `paid`, `withdrawn`, `confirmed` | [spec](./admissions/application-payment-refund.md) |
| `catalog/college-profile-publish-trust` | catalog | spine | Active | PARTIAL | none | `catalog.colleges`, `catalog.college_photos`, `catalog.courses`, `catalog.course_fees`, `catalog.college_admission`, `catalog.college_legal`, `catalog.college_representative`, `catalog.college_bank_details`, `catalog.college_food`, `catalog.college_hostel`, `catalog.college_infra`, `catalog.college_placement`, `catalog.college_compliance_items`, `catalog.college_compliance_status`, `catalog.reviews` | `draft`, `published`, `verified`, `rejected`, `pending` | [spec](./catalog/college-profile-publish-trust.md) |
| `billing/credit-ledger-and-refund` | billing | spine | Active | PARTIAL | none | `crm.wallet_txns`, `crm.wallets`, `crm.credit_lots`, `crm.credit_holds`, `admissions.refund_requests`, `admissions.credit_disputes`, `catalog.contact_reveals`, `crm.contact_unlocks` | `MOCK_TXN`, `external_claim.auto_rejected`, `pending`, `approved` | [spec](./billing/credit-ledger-and-refund.md) |
| `governance/audit-retention-and-incident` | governance | spine | Active | PARTIAL | none | `system.audit_log`, `system.incident_log`, `system.incident_log_default`, `platform.login_attempts` | `unresolved`, `resolved`, `ignored` | [spec](./governance/audit-retention-and-incident.md) |
| `admin/superadmin-console` | admin | leaf | Draft | PARTIAL | none | `system.app_config`, `platform.users`, `platform.login_attempts`, `system.audit_log`, `system.college_categories`, `catalog.colleges`, `system.module_releases` | `approved`, `suspended`, `published` | [spec](./admin/superadmin-console.md) |
| `admissions/guide-act-as-and-crm` | admissions | leaf | Draft | PARTIAL | none | `crm.leads`, `crm.crm_students`, `crm.crm_notes`, `crm.crm_stage_log`, `crm.lead_events`, `crm.guidance_requests`, `crm.access_grants` | `new`, `contacted`, `profile`, `forms`, `submitted`, `payment_pending`, `locked`, `won`, `lost` | [spec](./admissions/guide-act-as-and-crm.md) |
| `billing/college-invoicing-and-payouts` | billing | leaf | Draft | PARTIAL | none | `catalog.college_invoices`, `catalog.college_earnings`, `catalog.college_payouts`, `crm.wallet_txns`, `crm.wallets` | `paid`, `pending` | [spec](./billing/college-invoicing-and-payouts.md) |
| `billing/guide-lead-tiers-and-wallet` | billing | leaf | Draft | PARTIAL | none | `crm.lead_acquisitions`, `crm.lead_events`, `crm.wallets`, `crm.wallet_txns`, `crm.credit_lots`, `system.app_config` | `standard`, `high_intent`, `exclusive`, `college_authorised` | [spec](./billing/guide-lead-tiers-and-wallet.md) |
| `catalog/college-search-and-sponsored-placement` | catalog | leaf | Draft | PARTIAL | none | `catalog.colleges`, `catalog.sponsor_campaigns`, `catalog.sponsor_campaign_clicks`, `catalog.college_card_clicks`, `catalog.college_profile_views`, `student.saved_colleges`, `student.compare_list` | `Sponsored`, `published` | [spec](./catalog/college-search-and-sponsored-placement.md) |
| `catalog/course-taxonomy-and-definitions` | catalog | leaf | Draft | PARTIAL | none | `catalog.course_definitions`, `catalog.courses`, `catalog.course_fees` | `published` | [spec](./catalog/course-taxonomy-and-definitions.md) |
| `catalog/learning-partner-catalogue` | catalog | leaf | Draft | PARTIAL | MISMATCH_FOUND | `system.module_releases` | (none) | [spec](./catalog/learning-partner-catalogue.md) |
| `engagement/notifications-and-chats` | engagement | leaf | Draft | PARTIAL | none | `engagement.notifications`, `engagement.chats`, `engagement.chat_messages`, `engagement.questions`, `engagement.question_responses`, `engagement.support_tickets`, `engagement.academic_grievances` | `open`, `closed`, `resolved`, `external_claim.needs_proof`, `student.kyc_verified`, `student.kyc_rejected`, `admin.question`, `guide.contact_shared`, `guide.payment_requested`, `admissions.application_confirmed`, `admissions.status_changed`, `admissions.refund_decided`, `trustscore.college_warning`, `trustscore.college_auto_suspended` | [spec](./engagement/notifications-and-chats.md) |
| `external-admissions/guide-terms-and-agreements` | external-admissions | leaf | Draft | PARTIAL | none | `crm.guide_agreements`, `crm.guide_profiles`, `system.terms_documents`, `system.legal_acceptances`, `catalog.college_contract_terms` | `approved`, `published` | [spec](./external-admissions/guide-terms-and-agreements.md) |
| `external-admissions/second-dashboard-nila-grievance` | external-admissions | leaf | Draft | PARTIAL | none | `engagement.nila_kb`, `engagement.nila_unanswered_queries`, `engagement.academic_grievances`, `engagement.government_connect_links`, `engagement.student_id_tokens`, `crm.external_admission_memberships`, `system.module_releases` | `open`, `under_review`, `escalated`, `resolved`, `closed` | [spec](./external-admissions/second-dashboard-nila-grievance.md) |
| `governance/incident-console-and-error-codes` | governance | leaf | Draft | PARTIAL | none | `system.incident_log`, `system.incident_log_default` | `unresolved`, `resolved`, `ignored` | [spec](./governance/incident-console-and-error-codes.md) |
| `governance/site-pages-legal-versions` | governance | leaf | Draft | PARTIAL | none | `system.terms_documents`, `system.app_config`, `system.creative_assets` | `is_current`, `published` | [spec](./governance/site-pages-legal-versions.md) |
| `guide/guide-profile-kyc-and-offers` | guide | leaf | Draft | PARTIAL | none | `crm.guide_profiles`, `crm.guide_kyc_documents`, `crm.guide_agreements`, `crm.guide_reviews`, `crm.guide_review_verdicts`, `crm.guide_fee_offers`, `crm.guide_offer_decisions`, `crm.guide_college_mappings`, `crm.guide_routing_rules` | `pending`, `approved`, `rejected`, `verified` | [spec](./guide/guide-profile-kyc-and-offers.md) |
| `identity/student-mobile-and-qa-accounts` | identity | leaf | Draft | PARTIAL | none | `platform.users`, `platform.sessions`, `platform.email_otps` | `OTP_MOCK_ENABLED`, `QA_TEST_ACCOUNTS_ENABLED`, `student` | [spec](./identity/student-mobile-and-qa-accounts.md) |
| `mobile/student-app` | mobile | leaf | Draft | PARTIAL | none | `platform.users`, `platform.sessions`, `catalog.colleges`, `admissions.applications` | (none) | [spec](./mobile/student-app.md) |
| `partners/partner-registration-and-landing-assets` | partners | leaf | Draft | PARTIAL | none | `system.landing_partners`, `system.landing_assets`, `system.partner_requests`, `system.creative_assets` | `pending`, `contacted`, `approved`, `rejected` | [spec](./partners/partner-registration-and-landing-assets.md) |
| `platform/growth-engine-and-profile-form-builder` | platform | leaf | Draft | PARTIAL | none | `system.growth_levels`, `system.growth_metrics`, `system.profile_sections`, `system.profile_fields`, `catalog.college_growth_unlocks` | `confirmed_admissions`, `total_leads`, `aarvethu_score`, `profile_completion`, `admission_conversion` | [spec](./platform/growth-engine-and-profile-form-builder.md) |
| `student/kyc-and-digital-id` | student | leaf | Draft | PARTIAL | none | `student.student_kyc_documents`, `student.student_profiles`, `student.student_personal`, `student.student_academic`, `student.student_preferences`, `student.saved_colleges`, `student.compare_list`, `engagement.student_id_tokens`, `engagement.government_connect_links`, `crm.external_admission_memberships` | `pending`, `verified`, `rejected`, `approved`, `active`, `not_member` | [spec](./student/kyc-and-digital-id.md) |
| `support/support-console` | support | leaf | Draft | MISSING_TEST | none | `engagement.support_tickets`, `crm.guide_profiles`, `catalog.colleges`, `platform.users` | `open`, `closed`, `approved` | [spec](./support/support-console.md) |
| `trustscore/aarvethu-score` | trustscore | leaf | Draft | MISSING_TEST | none | `catalog.colleges`, `catalog.college_score_events`, `catalog.college_admission`, `catalog.courses`, `catalog.reviews` | `seat_update_stale`, `sla_breach`, `paid_application_rejected`, `admission_cancelled`, `seat_update_streak`, `sla_fast_response`, `admission_secured`, `protected`, `stable`, `needs_attention`, `at_risk` | [spec](./trustscore/aarvethu-score.md) |

## Action Inventory (.feature)

One user action = one `.feature` file under `<role>/<area>/<single-action>.feature`.
Status tag: `@ui-verified` (screen and copy exist in `client/web/src`),
`@missing-ui` (backend ability with no screen yet). Paths, endpoints, tables and
tests live in `TRACEABILITY.md`. Every file on disk is listed here.

| Feature | Flow ID | Role | Status | Summary |
|---|---|---|---|---|
| `admin/analytics/view-analytics.feature` | ADM-ANALYTICS-VIEW | admin | @ui-verified | View admin analytics |
| `admin/applications/view-applications.feature` | ADM-APPS-VIEW | admin | @ui-verified | View all applications |
| `admin/audit-log/view-audit-log.feature` | ADM-AUDIT-VIEW | admin | @ui-verified | Filter and view the audit log |
| `admin/catalog/add-category.feature` | ADM-CATEGORY-ADD | admin | @ui-verified | Add a college category |
| `admin/catalog/add-course.feature` | ADM-COURSE-CREATE | admin | @ui-verified | Add a course to the catalog |
| `admin/catalog/add-profile-field.feature` | ADM-SCHEMA-FIELD-ADD | admin | @ui-verified | Add a profile form field |
| `admin/catalog/change-course-state.feature` | ADM-COURSE-STATE | admin | @ui-verified | Publish or retire a catalog course |
| `admin/catalog/delete-category.feature` | ADM-CATEGORY-DELETE | admin | @ui-verified | Delete a college category |
| `admin/catalog/disable-profile-field.feature` | ADM-SCHEMA-FIELD-DISABLE | admin | @ui-verified | Disable a profile form field |
| `admin/catalog/disable-profile-section.feature` | ADM-SCHEMA-SECTION-DISABLE | admin | @ui-verified | Disable a profile section |
| `admin/catalog/edit-category.feature` | ADM-CATEGORY-EDIT | admin | @ui-verified | Edit a college category |
| `admin/catalog/edit-course.feature` | ADM-COURSE-EDIT | admin | @ui-verified | Edit a catalog course |
| `admin/catalog/save-profile-field.feature` | ADM-SCHEMA-FIELD-SAVE | admin | @ui-verified | Save a profile form field |
| `admin/catalog/save-profile-section.feature` | ADM-SCHEMA-SECTION-SAVE | admin | @ui-verified | Save a profile section |
| `admin/colleges/add-college.feature` | ADM-COLLEGE-CREATE | admin | @ui-verified | Create a college with the full form |
| `admin/colleges/approve-college.feature` | ADM-COLLEGE-APPROVE | admin | @ui-verified | Approve a college |
| `admin/colleges/approve-partner-request.feature` | ADM-PARTNER-REQ-APPROVE | admin | @ui-verified | Approve a college request |
| `admin/colleges/classify-college.feature` | ADM-COLLEGE-CLASSIFY | admin | @ui-verified | Classify a college's ownership and category |
| `admin/colleges/delete-college.feature` | ADM-COLLEGE-DELETE | admin | @ui-verified | Delete a college |
| `admin/colleges/edit-college.feature` | ADM-COLLEGE-EDIT | admin | @ui-verified | Edit a college's full profile |
| `admin/colleges/mark-partner-request-contacted.feature` | ADM-PARTNER-REQ-CONTACT | admin | @ui-verified | Mark a college request contacted |
| `admin/colleges/publish-college.feature` | ADM-COLLEGE-PUBLISH | admin | @ui-verified | Publish or unpublish a college profile |
| `admin/colleges/reject-partner-request.feature` | ADM-PARTNER-REQ-REJECT | admin | @ui-verified | Reject a college request |
| `admin/colleges/request-correction.feature` | ADM-COLLEGE-CORRECTION | admin | @ui-verified | Request a correction from a college |
| `admin/colleges/request-partner-correction.feature` | ADM-REQ-CORRECT | admin | @ui-verified | Request partner corrections |
| `admin/colleges/resend-partner-invite.feature` | ADM-REQ-RESEND | admin | @ui-verified | Resend an invitation |
| `admin/colleges/reset-college-password.feature` | ADM-COLLEGE-RESET-PW | admin | @ui-verified | Reset a college account password |
| `admin/colleges/restore-college.feature` | ADM-COLLEGE-RESTORE | admin | @ui-verified | Restore a suspended college |
| `admin/colleges/search-colleges.feature` | ADM-COLLEGE-VIEW | admin | @ui-verified | Search and view colleges |
| `admin/colleges/suspend-college.feature` | ADM-COLLEGE-SUSPEND | admin | @ui-verified | Suspend a college |
| `admin/colleges/view-partner-requests.feature` | ADM-PARTNER-REQ-VIEW | admin | @ui-verified | View college requests |
| `admin/contracts/clear-contract.feature` | ADM-CONTRACT-CLEAR | admin | @ui-verified | Clear a partner contract |
| `admin/contracts/edit-contract.feature` | ADM-CONTRACT-EDIT | admin | @ui-verified | Edit a partner contract |
| `admin/external-admissions/approve-claim.feature` | ADM-EXTERNAL-APPROVE | admin | @ui-verified | Approve an external admission |
| `admin/external-admissions/reject-claim.feature` | ADM-EXTERNAL-REJECT | admin | @ui-verified | Reject an external admission |
| `admin/external-admissions/run-sweep.feature` | ADM-EXTERNAL-SWEEP | admin | @ui-verified | Automatic external admission sweep |
| `admin/external-disputes/resolve-dispute.feature` | ADM-EXTDISPUTE-RESOLVE | admin | @ui-verified | Decide an external admission dispute |
| `admin/grievances/escalate.feature` | ADM-GRV-ESCALATE | admin | @ui-verified | Review escalation |
| `admin/growth/save-growth-levels.feature` | ADM-GROWTH-LEVELS | admin | @ui-verified | Save growth level definitions |
| `admin/growth/save-growth-metrics.feature` | ADM-GROWTH-METRICS | admin | @ui-verified | Save growth metric definitions |
| `admin/guide-routing/add-rule.feature` | ADM-GUIDE-ROUTING-ADD | admin | @ui-verified | Add a guide routing rule |
| `admin/guide-routing/deactivate-rule.feature` | ADM-GUIDE-ROUTING-OFF | admin | @ui-verified | Deactivate a guide routing rule |
| `admin/guide-routing/match-consented-lead.feature` | ADM-LEAD-MATCH | admin | @ui-verified | Match a consented lead |
| `admin/guide-verification/approve-guide.feature` | ADM-GUIDEVERIFY-APPROVE | admin | @ui-verified | Approve a guide verification |
| `admin/guide-verification/reject-guide.feature` | ADM-GUIDEVERIFY-REJECT | admin | @ui-verified | Reject a guide verification |
| `admin/guide-verification/request-correction.feature` | ADM-GUIDEVERIFY-CORRECTION | admin | @ui-verified | Request a correction from a guide |
| `admin/guide-verification/view-queue.feature` | ADM-GUIDEVERIFY-VIEW | admin | @ui-verified | View the guide verification queue |
| `admin/incidents/ignore-incident.feature` | ADM-INCIDENT-IGNORE | admin | @ui-verified | Ignore an incident |
| `admin/incidents/mark-resolved.feature` | ADM-INCIDENT-RESOLVE | admin | @ui-verified | Mark an incident resolved |
| `admin/incidents/reopen-incident.feature` | ADM-INCIDENT-REOPEN | admin | @ui-verified | Reopen an incident |
| `admin/incidents/view-incident.feature` | ADM-INCIDENT-VIEW | admin | @ui-verified | View incidents and open an incident detail |
| `admin/login-attempts/view-login-attempts.feature` | ADM-LOGINATTEMPTS-VIEW | admin | @ui-verified | View unregistered login attempts |
| `admin/nila/approve-unanswered.feature` | ADM-NILA-APPROVE | admin | @ui-verified | Approve an unanswered NILA question |
| `admin/nila/publish-kb-entry.feature` | ADM-NILA-KB-PUBLISH | admin | @missing-ui | Publish a reviewed NILA answer |
| `admin/nila/reject-unanswered.feature` | ADM-NILA-REJECT | admin | @ui-verified | Reject an unanswered NILA question |
| `admin/overview/view-admin-home.feature` | ADM-OVERVIEW-VIEW | admin | @ui-verified | View admin overview metrics |
| `admin/partners/add-partner.feature` | ADM-PARTNER-ADD | admin | @ui-verified | Add a landing partner |
| `admin/partners/decide-kyc.feature` | ADM-PARTNER-KYC-DECIDE | admin | @missing-ui | Decide final partner verification |
| `admin/partners/delete-partner.feature` | ADM-PARTNER-DELETE | admin | @ui-verified | Delete a landing partner |
| `admin/partners/edit-partner.feature` | ADM-PARTNER-EDIT | admin | @ui-verified | Edit a landing partner |
| `admin/partners/moderate-publication.feature` | ADM-PARTNER-PUBLISH | admin | @missing-ui | Approve a partner listing |
| `admin/partners/remove-hero-image.feature` | ADM-HERO-REMOVE | admin | @ui-verified | Remove the landing hero image |
| `admin/partners/reorder-partners.feature` | ADM-PARTNER-ORDER | admin | @ui-verified | Reorder a landing partner |
| `admin/partners/upload-hero-image.feature` | ADM-HERO-UPLOAD | admin | @ui-verified | Upload the landing hero image |
| `admin/partners/upload-logo.feature` | ADM-PARTNER-LOGO | admin | @ui-verified | Upload a partner logo |
| `admin/partners/view-partners.feature` | ADM-PARTNER-VIEW | admin | @ui-verified | View landing partners and the hero image |
| `admin/payments/approve-refund.feature` | ADM-REFUND-APPROVE | admin | @ui-verified | Approve a refund request |
| `admin/payments/reject-refund.feature` | ADM-REFUND-REJECT | admin | @ui-verified | Reject a refund request |
| `admin/payments/view-payments.feature` | ADM-PAYMENTS-VIEW | admin | @ui-verified | View payments |
| `admin/pricing/save-pricing.feature` | ADM-PRICING-SAVE | admin | @ui-verified | Save pricing settings |
| `admin/questions/resolve-ticket.feature` | ADM-QUESTIONS-RESOLVE | admin | @ui-verified | Mark a support ticket resolved |
| `admin/questions/view-sent-questions.feature` | ADM-QUESTIONS-SENT | admin | @ui-verified | View sent questions |
| `admin/questions/view-tickets.feature` | ADM-QUESTIONS-VIEW | admin | @ui-verified | View support tickets |
| `admin/releases/toggle-module.feature` | ADM-RELEASE-FLAG | admin | @ui-verified | Enable a tested module |
| `admin/reviews/moderate-review.feature` | ADM-REVIEWS-MODERATE | admin | @ui-verified | Moderate a college review |
| `admin/site-pages/discard-page-edits.feature` | ADM-SITE-DISCARD | admin | @ui-verified | Discard site page edits |
| `admin/site-pages/edit-page.feature` | ADM-SITE-EDIT | admin | @ui-verified | Edit a site page |
| `admin/site-pages/preview-page.feature` | ADM-SITE-PREVIEW | admin | @ui-verified | Preview a site page |
| `admin/site-pages/publish-page.feature` | ADM-SITE-PUBLISH | admin | @ui-verified | Publish a site page version |
| `admin/sla/configure-policy.feature` | ADM-SLA-CONFIG | admin | @missing-ui | Activate service-level policy |
| `admin/sla/decide-remedy.feature` | ADM-SLA-REMEDY | admin | @missing-ui | Decide approved SLA remedy |
| `admin/sponsor-campaigns/approve-campaign.feature` | ADM-SPONSOR-APPROVE | admin | @ui-verified | Approve a sponsorship campaign |
| `admin/sponsor-campaigns/reject-campaign.feature` | ADM-SPONSOR-REJECT | admin | @ui-verified | Reject a sponsorship campaign |
| `admin/sponsor-campaigns/view-campaigns.feature` | ADM-SPONSOR-VIEW | admin | @ui-verified | Review sponsorship campaigns |
| `admin/students/raise-question.feature` | ADM-STUDENT-QUESTION | admin | @ui-verified | Raise a question for a student |
| `admin/students/restore-student.feature` | ADM-STUDENT-RESTORE | admin | @ui-verified | Restore a suspended student |
| `admin/students/search-students.feature` | ADM-STUDENT-VIEW | admin | @ui-verified | Search and view students |
| `admin/students/suspend-student.feature` | ADM-STUDENT-SUSPEND | admin | @ui-verified | Suspend a student account |
| `admin/trust/approve-payout.feature` | ADM-TRUST-PAYOUT-APPROVE | admin | @ui-verified | Approve a payout |
| `admin/trust/save-trust-rules.feature` | ADM-TRUST-SAVE | admin | @ui-verified | Save trust rule weights |
| `admin/trust/settle-payout.feature` | ADM-TRUST-PAYOUT-SETTLE | admin | @ui-verified | Settle a payout |
| `admin/trust/view-trust.feature` | ADM-TRUST-VIEW | admin | @ui-verified | View trust and payout settings |
| `admin/users/create-account.feature` | ADM-USER-CREATE | admin | @ui-verified | Create a staff account |
| `admin/users/delete-account.feature` | ADM-USER-DELETE | admin | @ui-verified | Delete a staff account |
| `admin/users/edit-account.feature` | ADM-USER-EDIT | admin | @ui-verified | Suspend or restore a staff account |
| `career/applications/shortlist.feature` | CAREER-APP-SHORTLIST | career | @missing-ui | Shortlist an applicant |
| `career/interviews/schedule.feature` | CAREER-INTERVIEW-SCHEDULE | career | @missing-ui | Schedule an interview |
| `career/joining/verify-joining.feature` | CAREER-JOIN-VERIFY | career | @missing-ui | Verify candidate joining |
| `career/offers/send-offer.feature` | CAREER-OFFER-SEND | career | @missing-ui | Send an employment or internship offer |
| `career/opportunities/submit-opportunity.feature` | CAREER-OPP-SUBMIT | career | @missing-ui | Submit an opportunity |
| `career/profile/submit-kyc.feature` | CAREER-KYC-SUBMIT | career | @missing-ui | Submit employer evidence |
| `college/admissions/reveal-student-details.feature` | COLL-ADMISSIONS-REVEAL | college | @ui-verified | Reveal a confirmed student's details |
| `college/admissions/view-admissions.feature` | COLL-ADMISSIONS-VIEW | college | @ui-verified | View confirmed admissions |
| `college/analytics/view-analytics.feature` | COLL-ANALYTICS-VIEW | college | @ui-verified | View dashboard analytics |
| `college/applications/send-offer.feature` | COLL-APPS-OFFER | college | @ui-verified | Send an offer to an applicant |
| `college/applications/view-applicant-details.feature` | COLL-APPS-DETAILS | college | @ui-verified | Open an applicant's details |
| `college/applications/view-applications.feature` | COLL-APPS-VIEW | college | @ui-verified | View incoming applications |
| `college/billing/top-up-credits.feature` | COLL-BILLING-TOPUP | college | @ui-verified | Buy college credits |
| `college/billing/view-invoice.feature` | COLL-BILLING-INVOICE | college | @ui-verified | View a billing invoice |
| `college/certificate-returns/record-certificate-return.feature` | COLL-CERT-RETURNS | college | @ui-verified | Record a certificate return |
| `college/compliance/submit-kyc.feature` | COLL-KYC-SUBMIT | college | @missing-ui | Submit institutional evidence |
| `college/compliance/view-compliance.feature` | COLL-COMPLIANCE-VIEW | college | @ui-verified | View compliance status |
| `college/external-admissions/submit-external-admission.feature` | COLL-EXTERNAL-SUBMIT | college | @ui-verified | Submit an external admission |
| `college/grievances/reply.feature` | COLL-GRV-REPLY | college | @missing-ui | Reply to assigned grievance |
| `college/grievances/view-assigned.feature` | COLL-GRV-VIEW | college | @missing-ui | View routed college grievance |
| `college/growth/unlock-growth-benefit.feature` | COLL-GROWTH-UNLOCK | college | @ui-verified | Unlock a growth benefit |
| `college/growth/view-growth.feature` | COLL-GROWTH-VIEW | college | @ui-verified | View growth level and benefits |
| `college/guide-offers/approve-guide-offer.feature` | COLL-GUIDE-OFFER-APPROVE | college | @ui-verified | Approve a guide offer |
| `college/guide-offers/reject-guide-offer.feature` | COLL-GUIDE-OFFER-REJECT | college | @ui-verified | Reject a guide offer |
| `college/guide-requests/approve-guide-request.feature` | COLL-GUIDE-REQUEST-APPROVE | college | @ui-verified | Approve a guide request |
| `college/guide-requests/reject-guide-request.feature` | COLL-GUIDE-REQUEST-REJECT | college | @ui-verified | Reject a guide request |
| `college/leads/acquire-consented-lead.feature` | COLL-LEAD-ACQUIRE | college | @missing-ui | Acquire a college enquiry |
| `college/overview/view-college-summary.feature` | COLL-OVERVIEW-VIEW | college | @ui-verified | View the college overview summary |
| `college/profile/discard-profile-edits.feature` | COLL-PROFILE-CANCEL | college | @ui-verified | Discard profile edits |
| `college/profile/save-profile-section.feature` | COLL-PROFILE-EDIT | college | @ui-verified | Edit and save a profile section |
| `college/profile/submit-for-verification.feature` | COLL-PROFILE-SUBMIT-VERIFY | college | @ui-verified | Submit the profile for verification |
| `college/questions/reply-to-question.feature` | COLL-QUESTIONS-REPLY | college | @ui-verified | Answer a student question |
| `college/questions/view-questions.feature` | COLL-QUESTIONS-VIEW | college | @ui-verified | View student questions |
| `college/refund-centre/view-refunds.feature` | COLL-REFUND-CENTRE | college | @ui-verified | View and act on refund requests |
| `college/reviews/respond-to-review.feature` | COLL-REVIEWS-RESPOND | college | @ui-verified | Respond to a review |
| `college/reviews/view-reviews.feature` | COLL-REVIEWS-VIEW | college | @ui-verified | View college reviews |
| `college/seats/update-seats.feature` | COLL-SEATS-SAVE | college | @ui-verified | Update seat counts |
| `college/seats/view-seats.feature` | COLL-SEATS-VIEW | college | @ui-verified | View the seat matrix |
| `college/sla/view-tasks.feature` | COLL-SLA-VIEW | college | @missing-ui | View decision and confirmation clocks |
| `college/sponsor/cancel-campaign.feature` | COLL-SPONSOR-CANCEL | college | @ui-verified | Cancel a sponsorship campaign |
| `college/sponsor/create-campaign.feature` | COLL-SPONSOR-CAMPAIGN | college | @ui-verified | Create a sponsorship campaign |
| `college/sponsor/pause-campaign.feature` | COLL-SPONSOR-PAUSE | college | @ui-verified | Pause a sponsorship campaign |
| `college/sponsor/resume-campaign.feature` | COLL-SPONSOR-RESUME | college | @ui-verified | Resume a sponsorship campaign |
| `college/waiting-list/view-waiting-list.feature` | COLL-WAITING-LIST | college | @ui-verified | View the waiting list |
| `guide/assist/send-note.feature` | GUIDE-ASSIST-NOTE | guide | @ui-verified | Send an assist note to a student |
| `guide/crm/add-note.feature` | GUIDE-CRM-NOTE | guide | @ui-verified | Add a note to a student |
| `guide/crm/complete-guidance.feature` | GUIDE-CRM-COMPLETE | guide | @ui-verified | Mark guidance as complete |
| `guide/crm/log-call.feature` | GUIDE-CRM-CALL | guide | @ui-verified | Log a call with a student |
| `guide/crm/move-stage.feature` | GUIDE-CRM-STAGE | guide | @ui-verified | Move a student to another stage |
| `guide/crm/notify-student.feature` | GUIDE-CRM-NOTIFY | guide | @ui-verified | Notify a student |
| `guide/crm/record-conversion.feature` | GUIDE-CRM-CONVERT | guide | @missing-ui | View verified conversion |
| `guide/crm/save-student-profile.feature` | GUIDE-CRM-PROFILE | guide | @ui-verified | Save a student's profile details |
| `guide/crm/view-students.feature` | GUIDE-CRM-VIEW | guide | @ui-verified | View guided students |
| `guide/dashboard/view-guide-home.feature` | GUIDE-DASH-VIEW | guide | @ui-verified | View the guide dashboard |
| `guide/external-admissions/submit-claim.feature` | GUIDE-EXTERNAL-SUBMIT | guide | @ui-verified | Submit an external admission claim |
| `guide/invoices/view-invoices.feature` | GUIDE-INVOICES-VIEW | guide | @ui-verified | View guide invoices |
| `guide/leads/reply-to-lead.feature` | GUIDE-LEAD-REPLY | guide | @missing-ui | Record a meaningful lead reply |
| `guide/leads/share-contact.feature` | GUIDE-LEADS-SHARE | guide | @ui-verified | Share contact details for a lead |
| `guide/leads/view-leads.feature` | GUIDE-LEADS-VIEW | guide | @ui-verified | Browse available leads |
| `guide/my-colleges/request-add-college.feature` | GUIDE-MYCOLLEGES-ADD | guide | @ui-verified | Request to add a college |
| `guide/my-colleges/view-my-colleges.feature` | GUIDE-MYCOLLEGES-VIEW | guide | @ui-verified | View colleges linked to the guide |
| `guide/offers/send-offer.feature` | GUIDE-OFFERS-CREATE | guide | @ui-verified | Send an offer to a student |
| `guide/offers/view-offers.feature` | GUIDE-OFFERS-VIEW | guide | @ui-verified | View offers |
| `guide/offers/withdraw-offer.feature` | GUIDE-OFFERS-WITHDRAW | guide | @ui-verified | Withdraw an offer |
| `guide/profile/save-profile.feature` | GUIDE-PROFILE-SAVE | guide | @ui-verified | Save the guide profile |
| `guide/referrals/create-referral-code.feature` | GUIDE-REFERRAL-CREATE | guide | @ui-verified | Create a referral code |
| `guide/sla/acknowledge-task.feature` | GUIDE-SLA-ACK | guide | @missing-ui | Acknowledge assigned assistance |
| `guide/sla/view-tasks.feature` | GUIDE-SLA-VIEW | guide | @missing-ui | View counselling deadlines |
| `guide/verification/accept-agreements.feature` | GUIDE-VERIFY-AGREEMENT | guide | @ui-verified | Accept the guide agreements |
| `guide/verification/replace-evidence.feature` | GUIDE-KYC-REPLACE | guide | @missing-ui | Replace verification evidence |
| `guide/verification/submit-verification.feature` | GUIDE-VERIFY-SUBMIT | guide | @ui-verified | Submit guide verification documents |
| `guide/wallet/buy-credits.feature` | GUIDE-WALLET-BUY | guide | @ui-verified | Buy guide credits |
| `guide/wallet/view-wallet.feature` | GUIDE-WALLET-VIEW | guide | @ui-verified | View wallet balance and ledger |
| `learning/certificates/issue-certificate.feature` | LEARN-CERT-ISSUE | learning | @missing-ui | Issue eligible course certificate |
| `learning/courses/submit-course.feature` | LEARN-COURSE-SUBMIT | learning | @missing-ui | Submit course for publication |
| `learning/enrolments/verify-enrolment.feature` | LEARN-ENROL-VERIFY | learning | @missing-ui | Verify course enrolment |
| `learning/offers/submit-offer.feature` | LEARN-OFFER-SUBMIT | learning | @missing-ui | Submit a course offer |
| `learning/profile/submit-kyc.feature` | LEARN-KYC-SUBMIT | learning | @missing-ui | Submit learning provider evidence |
| `learning/refunds/record-refund.feature` | LEARN-REFUND-RECORD | learning | @missing-ui | Record course refund |
| `public/auth/continue-student-email.feature` | AUTH-LOGIN-STUDENT-EMAIL | public | @ui-verified | Sign in as a student with an email code |
| `public/auth/log-out.feature` | AUTH-LOGOUT | public | @ui-verified | Log out of the student account |
| `public/auth/register-student.feature` | AUTH-REGISTER-STUDENT | public | @ui-verified | Create a student account |
| `public/auth/sign-in-partner.feature` | AUTH-LOGIN-PARTNER | public | @ui-verified | Sign in as a guide or college partner |
| `public/auth/sign-in-student-google.feature` | AUTH-LOGIN-GOOGLE | public | @ui-verified | Sign in as a student with Google |
| `public/auth/sign-in-super-admin.feature` | AUTH-STAFF-SUPERADMIN | public | @ui-verified | Sign in to the Super Admin area |
| `public/auth/sign-in-support.feature` | AUTH-STAFF-SUPPORT | public | @ui-verified | Sign in to the Support console |
| `public/auth/verify-mobile.feature` | AUTH-VERIFY-MOBILE | public | @ui-verified | Verify a student mobile number |
| `public/college-profile/add-to-compare.feature` | PUB-COL-PROFILE-COMPARE | public | @ui-verified | Add a college to the comparison |
| `public/college-profile/browse-gallery.feature` | PUB-COL-PROFILE-GALLERY | public | @ui-verified | Browse the campus photo gallery |
| `public/college-profile/open-campus-tour.feature` | PUB-COL-PROFILE-360 | public | @ui-verified | Open the campus 360° tour |
| `public/college-profile/open-profile-tab.feature` | PUB-COL-PROFILE-TAB | public | @ui-verified | Open a profile tab |
| `public/college-profile/request-guidance.feature` | PUB-COL-PROFILE-GUIDANCE | public | @ui-verified | Ask for free guidance about a college |
| `public/college-profile/save-college.feature` | PUB-COL-PROFILE-SAVE | public | @ui-verified | Save a college to a shortlist |
| `public/college-profile/share-profile.feature` | PUB-COL-PROFILE-SHARE | public | @ui-verified | Share a college profile |
| `public/college-profile/start-application.feature` | PUB-COL-PROFILE-APPLY | public | @ui-verified | Start an application from a college profile |
| `public/college-profile/view-profile.feature` | PUB-COL-PROFILE-VIEW | public | @ui-verified | View a college profile |
| `public/compare/add-college.feature` | PUB-COMPARE-ADD | public | @ui-verified | Add a college to the comparison |
| `public/compare/download-report.feature` | PUB-COMPARE-DOWNLOAD | public | @ui-verified | Download the comparison report |
| `public/compare/open-college-profile.feature` | PUB-COMPARE-PROFILE | public | @ui-verified | Open a compared college's profile |
| `public/compare/remove-college.feature` | PUB-COMPARE-REMOVE | public | @ui-verified | Remove a college from the comparison |
| `public/compare/view-comparison.feature` | PUB-COMPARE-VIEW | public | @ui-verified | View the side-by-side comparison |
| `public/content/view-about.feature` | PUB-PAGE-ABOUT | public | @ui-verified | Read the About page |
| `public/content/view-careers.feature` | PUB-PAGE-CAREERS | public | @ui-verified | Read the Careers page |
| `public/content/view-contact.feature` | PUB-PAGE-CONTACT | public | @ui-verified | Read the Contact page |
| `public/content/view-faqs.feature` | PUB-PAGE-FAQS | public | @ui-verified | Read the FAQs |
| `public/content/view-fees.feature` | PUB-PAGE-FEES | public | @ui-verified | Read the published fee schedule |
| `public/content/view-guide-agreement.feature` | PUB-PAGE-GUIDE-AGREEMENT | public | @ui-verified | Read the Guide Partner Agreement |
| `public/content/view-how-it-works.feature` | PUB-PAGE-HOW | public | @ui-verified | Read How It Works |
| `public/content/view-learning.feature` | PUB-PAGE-LEARNING | public | @ui-verified | Read the Learning page |
| `public/content/view-membership.feature` | PUB-PAGE-MEMBERSHIP | public | @ui-verified | Read the Membership page |
| `public/content/view-nila.feature` | PUB-PAGE-NILA | public | @ui-verified | Read the NILA page |
| `public/content/view-privacy.feature` | PUB-PAGE-PRIVACY | public | @ui-verified | Read the Privacy policy |
| `public/content/view-refund-policy.feature` | PUB-PAGE-REFUND | public | @ui-verified | Read the Refund Policy |
| `public/content/view-support-sla.feature` | PUB-PAGE-SLA | public | @ui-verified | Read the Service Level Agreement |
| `public/content/view-support.feature` | PUB-PAGE-SUPPORT | public | @ui-verified | Read Support options |
| `public/content/view-terms.feature` | PUB-PAGE-TERMS | public | @ui-verified | Read the Terms of Use |
| `public/cutoff-predictor/check-cutoffs.feature` | PUB-CUTOFF-PREDICT | public | @ui-verified | Predict matching colleges from a score |
| `public/guides/browse-guides.feature` | PUB-GUIDES-BROWSE | public | @ui-verified | Browse guides |
| `public/guides/request-guide.feature` | PUB-GUIDES-ASK | public | @ui-verified | Send a guidance request to a chosen guide |
| `public/home/ask-a-guide.feature` | PUB-HOME-ASK-GUIDE | public | @ui-verified | Ask a guide for guidance without an account |
| `public/home/browse-by-category.feature` | PUB-HOME-CATEGORY | public | @ui-verified | Browse colleges by category |
| `public/home/open-founding-cta.feature` | PUB-HOME-FOUNDING-CTA | public | @ui-verified | Open the Founding 100+ page |
| `public/home/open-partner-rail.feature` | PUB-HOME-RAIL-CLICK | public | @ui-verified | Open a partner's website from the rail |
| `public/home/search-colleges.feature` | PUB-HOME-SEARCH | public | @ui-verified | Search colleges from the landing page |
| `public/home/view-landing.feature` | PUB-HOME-VIEW | public | @ui-verified | View the landing page |
| `public/partner/activate-invitation.feature` | PUB-REQ-ACTIVATE | public | @missing-ui | Activate an approved partner invitation |
| `public/partner/complete-career-form.feature` | PUB-APPLY-CAREER | public | @missing-ui | Complete the Career Partner form |
| `public/partner/complete-college-form.feature` | PUB-APPLY-COLLEGE | public | @missing-ui | Complete the College Partner form |
| `public/partner/complete-guide-form.feature` | PUB-APPLY-GUIDE | public | @missing-ui | Complete the Student Guide form |
| `public/partner/complete-learning-form.feature` | PUB-APPLY-LEARNING | public | @missing-ui | Complete the Learning Partner form |
| `public/partner/correct-application.feature` | PUB-REQ-CORRECT | public | @missing-ui | Correct a partner application |
| `public/partner/register-founding100.feature` | PUB-FOUNDING100-REGISTER | public | @ui-verified | Submit a Founding 100+ registration |
| `public/partner/register-partner.feature` | PUB-PARTNER-REGISTER | public | @ui-verified | Submit a partner application |
| `public/saved/remove-saved-college.feature` | PUB-SAVED-REMOVE | public | @ui-verified | Remove a college from saved |
| `public/saved/view-saved-colleges.feature` | PUB-SAVED-VIEW | public | @ui-verified | View saved colleges |
| `public/search/clear-filters.feature` | PUB-SEARCH-CLEAR | public | @ui-verified | Clear all filters |
| `public/search/filter-results.feature` | PUB-SEARCH-FILTER | public | @ui-verified | Filter search results |
| `public/search/paginate-results.feature` | PUB-SEARCH-PAGE | public | @ui-verified | Move between result pages |
| `public/search/search-by-keyword.feature` | PUB-SEARCH-QUERY | public | @ui-verified | Search by keyword |
| `public/search/switch-view.feature` | PUB-SEARCH-VIEWMODE | public | @ui-verified | Switch between grid and list view |
| `public/search/view-results.feature` | PUB-SEARCH-VIEW | public | @ui-verified | View college search results |
| `public/verify/verify-certificate.feature` | PUB-CERT-VERIFY | public | @ui-verified | Verify an AARVETHU certificate code |
| `student/applications/accept-offer.feature` | STU-APPS-ACCEPT-OFFER | student | @ui-verified | Accept a college offer |
| `student/applications/request-admission-cancellation.feature` | STU-APPS-CANCEL | student | @ui-verified | Request admission cancellation |
| `student/applications/upload-kyc-from-application.feature` | STU-APPS-UPLOAD-KYC | student | @ui-verified | Upload KYC from the application flow |
| `student/applications/view-applications.feature` | STU-APPS-VIEW | student | @ui-verified | View the application tracker |
| `student/applications/view-details.feature` | STU-APPS-DETAILS | student | @ui-verified | View application details and talk to the college |
| `student/applications/view-payment-receipt.feature` | STU-APPS-RECEIPT | student | @ui-verified | View a payment receipt |
| `student/applications/view-sla-status.feature` | STU-SLA-STATUS | student | @missing-ui | View application progress |
| `student/applications/withdraw-and-refund.feature` | STU-APPS-WITHDRAW | student | @ui-verified | Withdraw an application and request a refund |
| `student/apply/back-to-college-profile.feature` | STU-APPLY-BACK-PROFILE | student | @ui-verified | Return to the college profile |
| `student/apply/open-guidance.feature` | STU-APPLY-GUIDANCE | student | @ui-verified | Open free guidance from the wizard |
| `student/apply/open-submitted-application.feature` | STU-APPLY-VIEW-APP | student | @ui-verified | Open the submitted application |
| `student/apply/step-through-wizard.feature` | STU-APPLY-NEXT | student | @ui-verified | Move through application steps |
| `student/apply/submit-application.feature` | STU-APPLY-SUBMIT | student | @ui-verified | Submit an application and pay the application fee |
| `student/apply/view-wizard.feature` | STU-APPLY-VIEW | student | @ui-verified | View the application wizard |
| `student/career/apply-opportunity.feature` | STU-CAREER-APPLY | student | @missing-ui | Apply to an employer |
| `student/career/browse-opportunities.feature` | STU-CAREER-BROWSE | student | @missing-ui | Explore published opportunities |
| `student/career/respond-offer.feature` | STU-CAREER-OFFER | student | @missing-ui | Respond to a career offer |
| `student/dashboard/continue-draft-application.feature` | STU-DASH-CONTINUE-DRAFT | student | @ui-verified | Continue an unfinished application |
| `student/dashboard/open-college-search.feature` | STU-DASH-EXPLORE | student | @ui-verified | Open college search from the dashboard |
| `student/dashboard/open-my-campus.feature` | STU-DASH-MY-CAMPUS | student | @ui-verified | Open the My Campus card |
| `student/dashboard/request-explore-help.feature` | STU-EXPLORE-HELP | student | @ui-verified | Request course assistance |
| `student/dashboard/view-student-home.feature` | STU-DASH-VIEW | student | @ui-verified | View the student dashboard |
| `student/government-connect/view-schemes.feature` | STU-GOVCONNECT-VIEW | student | @ui-verified | View government schemes and services |
| `student/grievance/escalate.feature` | STU-GRV-ESCALATE | student | @ui-verified | Request grievance escalation |
| `student/grievance/reopen.feature` | STU-GRV-REOPEN | student | @ui-verified | Request follow-up |
| `student/grievance/submit-grievance.feature` | STU-GRIEVANCE-SUBMIT | student | @ui-verified | Submit an academic grievance |
| `student/grievance/view-grievance.feature` | STU-GRIEVANCE-VIEW | student | @ui-verified | View a grievance and its attachment |
| `student/guidelines/view-guidelines.feature` | STU-GUIDELINES-VIEW | student | @ui-verified | Read student guidelines |
| `student/guides/cancel-guidance-request.feature` | STU-GUIDES-CANCEL | student | @ui-verified | Cancel a guidance request |
| `student/guides/request-guidance.feature` | STU-GUIDES-REQUEST | student | @ui-verified | Request guidance from a guide |
| `student/guides/switch-guide.feature` | STU-GUIDES-SWITCH | student | @ui-verified | Switch to another guide |
| `student/kyc/upload-kyc-document.feature` | STU-KYC-UPLOAD | student | @ui-verified | Upload a KYC document |
| `student/kyc/use-digilocker.feature` | STU-KYC-DIGILOCKER | student | @ui-verified | Import a document through DigiLocker |
| `student/learning/browse-programmes.feature` | STU-LEARN-BROWSE | student | @missing-ui | Explore approved courses |
| `student/learning/claim-offer.feature` | STU-LEARN-CLAIM | student | @missing-ui | Claim eligible learning offer |
| `student/learning/request-details.feature` | STU-LEARN-ENQUIRY | student | @missing-ui | Request course details |
| `student/my-campus/track-external-admission.feature` | STU-EXTERNAL-TRACK | student | @ui-verified | Track an external admission or certificate return |
| `student/my-campus/view-benefits.feature` | STU-HUB-BENEFITS | student | @missing-ui | View eligible current benefits |
| `student/my-campus/view-certificates.feature` | STU-HUB-CERTS | student | @ui-verified | View earned certificates |
| `student/nila/ask-question.feature` | STU-NILA-ASK | student | @ui-verified | Ask NILA a question |
| `student/nila/choose-language.feature` | STU-NILA-LANG | student | @ui-verified | Choose NILA response language |
| `student/nila/request-human.feature` | STU-NILA-HUMAN | student | @ui-verified | Send an unanswered question for review |
| `student/passport/edit-from-passport.feature` | STU-PASSPORT-EDIT | student | @ui-verified | Edit profile from the passport |
| `student/passport/fix-missing-item.feature` | STU-PASSPORT-FIX | student | @ui-verified | Fix a missing passport item |
| `student/passport/open-application-timeline.feature` | STU-PASSPORT-TRACKER | student | @ui-verified | Open an application timeline from the passport |
| `student/passport/print-passport.feature` | STU-PASSPORT-PRINT | student | @ui-verified | Print the passport |
| `student/passport/view-passport.feature` | STU-PASSPORT-VIEW | student | @ui-verified | View the admission passport |
| `student/profile/discard-profile-edits.feature` | STU-PROFILE-CANCEL | student | @ui-verified | Discard unsaved profile edits |
| `student/profile/grant-lead-consent.feature` | STU-CONSENT-GRANT | student | @ui-verified | Authorise specific assistance |
| `student/profile/open-support-link.feature` | STU-PROFILE-SUPPORT | student | @ui-verified | Open support from the profile |
| `student/profile/revoke-lead-consent.feature` | STU-CONSENT-REVOKE | student | @ui-verified | Revoke future sharing |
| `student/profile/save-profile.feature` | STU-PROFILE-SAVE | student | @ui-verified | Save profile changes |
| `student/profile/view-profile.feature` | STU-PROFILE-VIEW | student | @ui-verified | View profile sections |
| `student/student-id/view-student-id.feature` | STU-ID-VIEW | student | @ui-verified | View the digital student ID |
| `student/support/create-ticket.feature` | STU-TICKET-CREATE | student | @ui-verified | Create a support ticket |
| `student/support/view-tickets.feature` | STU-TICKET-VIEW | student | @ui-verified | View support tickets and replies |
| `support/colleges/approve-college.feature` | SUP-COL-APPROVE | support | @ui-verified | Approve a college |
| `support/colleges/edit-college-profile.feature` | SUP-COL-EDIT | support | @ui-verified | Edit a college profile on its behalf |
| `support/colleges/request-correction.feature` | SUP-COL-CORRECTION | support | @ui-verified | Request a correction from a college |
| `support/colleges/search-colleges.feature` | SUP-COL-VIEW | support | @ui-verified | Search and view colleges |
| `support/creatives/approve-creative.feature` | SUP-CREATIVE-APPROVE | support | @ui-verified | Approve a sponsor creative |
| `support/creatives/reject-creative.feature` | SUP-CREATIVE-REJECT | support | @ui-verified | Reject a sponsor creative |
| `support/disputes/recommend-resolution.feature` | SUP-DISPUTE-RECOMMEND | support | @ui-verified | Recommend a decision on a credit dispute |
| `support/external-admissions/review-claim.feature` | SUP-EXTERNAL-REVIEW | support | @ui-verified | Review an external admission |
| `support/external-disputes/view-disputes.feature` | SUP-EXTDISPUTE-VIEW | support | @ui-verified | View external admission disputes |
| `support/grievances/resolve-grievance.feature` | SUP-GRIEVANCE-RESOLVE | support | @ui-verified | Resolve an academic grievance |
| `support/grievances/triage-sensitive.feature` | SUP-GRV-TRIAGE | support | @ui-verified | Triage a sensitive report |
| `support/guides/approve-verification.feature` | SUP-GUIDE-APPROVE | support | @ui-verified | Approve a guide verification |
| `support/guides/create-guide.feature` | SUP-GUIDE-CREATE | support | @ui-verified | Create a guide account |
| `support/guides/delete-guide.feature` | SUP-GUIDE-DELETE | support | @ui-verified | Delete a guide |
| `support/guides/edit-guide.feature` | SUP-GUIDE-EDIT | support | @ui-verified | Edit a guide |
| `support/guides/view-guides.feature` | SUP-GUIDE-VIEW | support | @ui-verified | Search and view guides |
| `support/kyc/reject-document.feature` | SUP-KYC-REJECT | support | @ui-verified | Reject a KYC document |
| `support/kyc/verify-document.feature` | SUP-KYC-VERIFY | support | @ui-verified | Verify a KYC document |
| `support/nila/approve-nila-answer.feature` | SUP-NILA-APPROVE | support | @ui-verified | Approve and publish a NILA answer |
| `support/nila/reject-nila-answer.feature` | SUP-NILA-REJECT | support | @ui-verified | Reject a NILA knowledge answer |
| `support/nila/save-knowledge-entry.feature` | SUP-NILA-KB-SAVE | support | @ui-verified | Add or update a NILA knowledge entry |
| `support/partners/review-kyc.feature` | SUP-PARTNER-KYC-REVIEW | support | @missing-ui | Review partner evidence |
| `support/questions/resolve-ticket.feature` | SUP-QUESTIONS-RESOLVE | support | @ui-verified | Mark a support ticket resolved |
| `support/questions/view-tickets.feature` | SUP-QUESTIONS-VIEW | support | @ui-verified | View support tickets |
| `support/refunds/record-recommendation.feature` | SUP-REFUND-RECOMMEND | support | @ui-verified | Record a refund recommendation |
| `support/reviews/moderate-review.feature` | SUP-REVIEWS-MODERATE | support | @ui-verified | Moderate a review |
| `support/sla/reject-sla-claim.feature` | SUP-SLA-REJECT | support | @ui-verified | Reject a service-level claim |
| `support/sla/review-breach.feature` | SUP-SLA-REVIEW | support | @missing-ui | Review a breach |
| `support/sla/verify-sla-claim.feature` | SUP-SLA-VERIFY | support | @ui-verified | Verify a service-level claim |
| `support/sponsor-campaigns/approve-campaign.feature` | SUP-SPONSOR-APPROVE | support | @ui-verified | Approve a sponsorship campaign |
| `support/sponsor-campaigns/reject-campaign.feature` | SUP-SPONSOR-REJECT | support | @ui-verified | Reject a sponsorship campaign |
| `support/sponsor-campaigns/view-campaigns.feature` | SUP-SPONSOR-VIEW | support | @ui-verified | Review sponsorship campaigns |
