// features/admin/help-content.ts — the single registry of Super-Admin inline
// explanations (user-directed 2026-09-30). Every `InfoButton` reads its copy
// from here, so the ~90 explanations can be audited in one place and every
// entry is forced to name the other portal + page a control changes.
//
// Rules:
//   · Keep copy true for BOTH the Super Admin and the Support console whenever
//     the surface is shared (Tickets, Reviews, CollegesTable) — say so.
//   · Match verified behaviour recorded in AGENTS.md / docs/; do not invent.
//   · `note` renders as an amber caveat (sandbox/mock or immutability warnings).
import type { HelpEntry } from '@/components/ui/info-button';

export const ADMIN_HELP: Record<string, HelpEntry> = {
  // ── Console shell ─────────────────────────────────────────────────────────
  'admin.page': {
    title: 'AARVETHU Super Admin console',
    what: 'Full platform oversight. Every tab reads across all portals, and many controls change what another portal can see or do.',
    impacts: [
      { portal: 'Student', page: '/dashboard · /search · /applications', effect: 'Verification, suspension, completion and refund decisions change what students can find and track.' },
      { portal: 'College', page: '/college/dashboard', effect: 'Approvals, trust rules, growth levels, the profile schema and payouts all surface in the college console.' },
      { portal: 'Public', page: '/ · /colleges/:slug', effect: 'Approved reviews, partner rails and completed profiles appear on public pages.' },
    ],
    note: 'Every action here is written to the append-only audit log. The console never bypasses server-side validation.',
  },
  'admin.pending-banner': {
    title: 'Colleges awaiting verification',
    what: 'Colleges that submitted for verification and are not yet approved. Tapping it jumps to the Colleges tab.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'A college must be verified AND at 100% profile completion before it can appear in student search.' },
      { portal: 'College', page: '/college/dashboard', effect: 'Until approval the college sees a pending status and cannot be discovered by students.' },
    ],
  },
  'admin.analytics': {
    title: 'Analytics',
    what: 'Three platform-wide counters: verification rate, reported reviews and open support tickets.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'These are counts, not scores — per-college detail lives in the college Analytics tab.' },
      { portal: 'Support', page: '/support/dashboard', effect: 'Open tickets and reported reviews also appear in the shared support queues.' },
    ],
  },
  'admin.colleges-status': {
    title: 'Partnership status',
    what: 'The college lifecycle: submitted → under verification → verified, with suspended and correction-required branches.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Only verified + 100% complete colleges are searchable; every other status is hidden.' },
      { portal: 'College', page: '/college/dashboard', effect: 'The status drives the console banner and, when suspended, read-only Seats.' },
    ],
  },

  // ── Overview tiles ────────────────────────────────────────────────────────
  'overview.total-colleges': {
    title: 'Total colleges',
    what: 'Every college account on the platform, in any status.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Only verified + 100% complete colleges are shown; the rest exist but are hidden.' },
    ],
  },
  'overview.verified': {
    title: 'Verified colleges',
    what: 'Colleges in verified status — the pool eligible to be searchable.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Verification alone is not enough: the profile must also be 100% complete.' },
    ],
  },
  'overview.applications': {
    title: 'Total applications',
    what: 'All applications across the funnel — the same rows students track and colleges review.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'A student sees their own subset with live status.' },
      { portal: 'College', page: '/college/dashboard?tab=applications', effect: 'A college sees the applications addressed to it.' },
    ],
  },
  'overview.revenue': {
    title: 'Revenue',
    what: 'Application-fee and admission-fee totals in the platform’s internal sandbox ledger, including ₹0 mock-gateway flows.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'Each payment produces a receipt (MOCK_TXN) in the student’s application view.' },
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'Application-fee earnings and admission fees credited 100% to the college appear in Billing.' },
    ],
    note: 'Sandbox ledger — the payment gateway is mocked and no real money moves.',
  },

  // ── Overview cards ────────────────────────────────────────────────────────
  'admin.funnel': {
    title: 'Application funnel',
    what: 'Application counts by stage, from submitted through confirmed. Document verification is a historical-only status retained for old timelines.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'Each stage label maps to the badge the student sees on their application card.' },
      { portal: 'College', page: '/college/dashboard?tab=applications', effect: 'The same stages drive the college pipeline columns.' },
    ],
  },
  'admin.data-quality': {
    title: 'Data quality — missing sections',
    what: 'Verified colleges whose profiles are below 100% completion, with the section names still missing.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Below 100% completion the college is withheld from every public listing.' },
      { portal: 'College', page: '/college/dashboard', effect: 'Shown as the Profile completion bar and the red completeness alert in the editor.' },
    ],
    note: '100% completion is the public visibility gate; the score’s completeness component reads the same number.',
  },
  'admin.recent-apps': {
    title: 'Recent applications',
    what: 'The newest applications across the whole platform.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'The student sees their own rows with live status.' },
      { portal: 'College', page: '/college/dashboard?tab=applications', effect: 'The addressed college sees the same rows.' },
    ],
  },

  // ── Students tab ──────────────────────────────────────────────────────────
  'admin.students': {
    title: 'Students',
    what: 'All student accounts, with per-row Raise question and Suspend/Restore.',
    impacts: [
      { portal: 'Student', page: '/login (Mobile + OTP)', effect: 'A suspended student is refused at OTP entry and is shown the suspension reason.' },
      { portal: 'Support', page: '/support/dashboard?tab=questions', effect: 'A raised question lands in the shared support ticket queue.' },
    ],
    note: 'Suspension and restore are recorded in the audit trail.',
  },
  'students.suspend': {
    title: 'Suspend / Restore student',
    what: 'Blocks or restores the student’s Mobile + OTP login. A reason is required and is shown to the student.',
    impacts: [
      { portal: 'Student', page: '/login', effect: 'OTP entry is refused with the suspension reason until restored.' },
    ],
    note: 'Logged in the audit trail.',
  },
  'students.raise-question': {
    title: 'Raise question',
    what: 'Sends a question that lands in the student’s portal and the shared support queue.',
    impacts: [
      { portal: 'Student', page: 'Questions / notifications', effect: 'The student sees the question in their portal.' },
      { portal: 'Support', page: '/support/dashboard?tab=questions', effect: 'Support can read and resolve the ticket.' },
    ],
  },

  // ── Colleges / Applications / Payments / Audit ────────────────────────────
  'admin.colleges': {
    title: 'Colleges',
    what: 'The verification lifecycle: Approve, Request correction, Suspend and Restore.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Approval + 100% completion makes the college searchable; suspension removes it.' },
      { portal: 'College', page: '/college/dashboard', effect: 'A suspended college sees the banner with the support contact and read-only Seats.' },
      { portal: 'Support', page: '/support/dashboard?tab=colleges', effect: 'The same table and actions are available to the support role.' },
    ],
  },
  'admin.applications': {
    title: 'Applications',
    what: 'A read-only mirror of every application and its current status.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'The student tracker shows the same status per application.' },
      { portal: 'College', page: '/college/dashboard?tab=applications', effect: 'The college pipeline shows the same status per application.' },
    ],
  },
  'admin.payments': {
    title: 'Payments',
    what: 'Transactions produced by the internal mock gateway. Every row carries a MOCK_TXN id and no real money is collected.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'Each payment appears as a receipt in the student’s application view.' },
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'Credited amounts appear in the college Billing earnings and ledger.' },
    ],
    note: 'The real Razorpay plumbing is removed; only the mock gateway remains.',
  },
  'payments.refunds': {
    title: 'Refund / cancellation requests',
    what: 'Student-requested application-fee refunds and admission cancellations awaiting a Super-Admin decision.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'The student sees the refund status and the policy percentage applied.' },
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'Approval adjusts the college’s earnings and payout lines.' },
    ],
  },
  'payments.refund-action': {
    title: 'Approve / Reject refund',
    what: 'Approving releases the refund at the policy percentage; rejecting closes the request. The outcome is visible to the student.',
    impacts: [
      { portal: 'Student', page: '/applications', effect: 'The refund request flips to approved or rejected.' },
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'Earnings and the next payout cycle reflect the decision.' },
    ],
  },
  'admin.auditlogs': {
    title: 'Audit logs',
    what: 'Who/what/when/result records for privileged actions. Rows are never edited; each row can be opened to see every stored field.',
    impacts: [
      { portal: 'All portals', page: '—', effect: 'Immutable accountability surface for every admin action.' },
    ],
    note: 'Trust rule §12 — rows are never UPDATEd. DELETE is allowed only for rows past the 7-day retention window, and only by the nightly 00:00 IST job.',
  },
  'admin.auditlogs.retention': {
    title: 'Audit retention',
    what: 'The audit log keeps a rolling 7-day window. Each night at 00:00 IST, rows older than 7 days are deleted by a single scheduled job.',
    impacts: [
      { portal: 'All portals', page: '—', effect: 'History older than 7 days is no longer visible in any console or report.' },
    ],
    note: 'Rows are never edited. The retention delete is the only path that may remove an audit row, and it runs through system.fn_prune_audit_log.',
  },
  'admin.audit-docs': {
    title: 'Audit Docs',
    what: 'Read-only requirements and impact artefacts (requirements mapping, impact analysis, unresolved business decisions, implementation and test plan) for the external-admission verification and student-benefits module.',
    impacts: [
      { portal: 'Admin', page: '/admin/dashboard?tab=audit-docs', effect: 'Each card opens the static Markdown mirror of a document; nothing here changes platform data.' },
    ],
    note: 'The repository copy in docs/audit/ is the source of truth. The documents describe planned work — no code, migration or test has been implemented from them yet.',
  },
  'admin.suspend-modal': {
    title: 'Confirm action',
    what: 'Applies a suspension or restore. A reason is required and is recorded.',
    impacts: [
      { portal: 'Student', page: '/login', effect: 'Blocked at OTP entry with the reason shown, until restored.' },
      { portal: 'College', page: '/college/dashboard', effect: 'The console shows the suspended banner and read-only Seats.' },
    ],
    note: 'Logged in the audit trail.',
  },

  // ── Trust & Payouts ───────────────────────────────────────────────────────
  'trust.page': {
    title: 'Trust & Payouts',
    what: 'Edits the data-driven AARVETHU Score configuration. Saving re-primes the rule cache and re-scores every college immediately.',
    impacts: [
      { portal: 'College', page: '/college/dashboard', effect: 'ScorePill and the Analytics ScoreGauge/ScoreFactors react to these weights on next load.' },
      { portal: 'Public', page: '/colleges/:slug', effect: 'The public ScoreShield and rating-derived score reflect the new rules.' },
      { portal: 'College', page: 'suspended banner', effect: 'Auto-suspension thresholds can suspend a college and show the support contact.' },
    ],
    note: 'Scores are always derived from rules, never hand-edited; the four reward-base weights must sum to 100.',
  },
  'trust.preview': {
    title: 'Live preview',
    what: 'An example computation using the values currently in this form: a college at the full reward base with one SLA breach and one cancellation.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Real scores recompute only when you save; this card never writes anything.' },
    ],
  },
  'trust.penalty.seat_update_stale': {
    title: 'Stale seat update',
    what: 'Deducts points when a college leaves seat availability stale beyond the configured ladder.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Appears as an active deduction in the ScoreFactors panel.' },
    ],
    note: 'Warn first, then deduct; repeats are bounded by the weekly cap and expiry.',
  },
  'trust.penalty.sla_breach': {
    title: 'SLA breach',
    what: 'Deducts points when a college does not respond to an application within the SLA window.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Shown as an active deduction; fast responses earn the SLA fast-response reward.' },
    ],
  },
  'trust.penalty.paid_application_rejected': {
    title: 'Paid application rejected',
    what: 'Deducts points when a college rejects an application the student paid for.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Shown as an active deduction in ScoreFactors.' },
    ],
  },
  'trust.penalty.admission_cancelled': {
    title: 'Admission cancelled',
    what: 'Deducts points when an admission is cancelled. Reaching the suspend threshold triggers auto-suspension.',
    impacts: [
      { portal: 'College', page: '/college/dashboard', effect: 'At the suspend threshold the console shows the suspended banner and read-only Seats.' },
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Warn/suspend thresholds surface in the factors panel before suspension.' },
    ],
    note: 'The cancellation counter resets on the yearly cycle configured below.',
  },
  'trust.penalty.points': {
    title: 'Points',
    what: 'How many score points this event deducts when active.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Directly reduces the college’s AARVETHU Score.' },
    ],
  },
  'trust.penalty.weekly_cap': {
    title: 'Weekly cap',
    what: 'The maximum points this factor can deduct in one week, so a single bad day cannot sink a score.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Bounds the deduction shown for the week.' },
    ],
  },
  'trust.penalty.expiry': {
    title: 'Expiry (days)',
    what: 'How long an event keeps counting before it falls off the score.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'After this many days the deduction disappears from ScoreFactors.' },
    ],
  },
  'trust.penalty.warn_hours': {
    title: 'Warn after (h)',
    what: 'Hours of staleness before the college is warned — no points deducted yet.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Shows as a risk in the factors panel before any deduction applies.' },
    ],
  },
  'trust.penalty.deduct_hours': {
    title: 'Deduct after (h)',
    what: 'Hours of staleness before points are actually deducted.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'The active deduction appears once this window passes.' },
    ],
  },
  'trust.penalty.repeat_days': {
    title: 'Repeat (days)',
    what: 'The window in which a repeated stale update counts again.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Controls how often the same factor can re-trigger.' },
    ],
  },
  'trust.penalty.sla_hours': {
    title: 'SLA hours',
    what: 'The response window a college has before an application counts as an SLA breach.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Counted against the college’s response times; a breach deducts points.' },
    ],
  },
  'trust.penalty.warn_threshold': {
    title: 'Warn threshold',
    what: 'Cancellations in the cycle that trigger a warning to the college.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Shows as a warning in the factors panel before suspension.' },
    ],
  },
  'trust.penalty.suspend_threshold': {
    title: 'Suspend threshold',
    what: 'Cancellations in the cycle that trigger automatic suspension.',
    impacts: [
      { portal: 'College', page: '/college/dashboard', effect: 'Auto-suspension shows the banner with the support contact and read-only Seats.' },
    ],
  },
  'trust.bonus.weight': {
    title: 'Reward-base weight',
    what: 'How many of the 100 score points this component can earn. The four weights must sum to 100.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Sets the college’s maximum possible score (the breakdown max).' },
      { portal: 'Public', page: '/colleges/:slug', effect: 'The public ScoreShield is computed from the same base.' },
    ],
    note: 'The server rejects a save unless the four weights sum to exactly 100.',
  },
  'trust.bonus.points': {
    title: 'Earn-back points',
    what: 'Points a college can recover by repeating the good behaviour.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Listed as an “Earn-back opportunity” in ScoreFactors.' },
    ],
  },
  'trust.bonus.cap': {
    title: 'Earn-back cap',
    what: 'The most points this earn-back can return within a cycle.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'Bounds the recovered points shown in ScoreFactors.' },
    ],
  },
  'trust.bonus.expiry': {
    title: 'Earn-back expiry (days)',
    what: 'How long an earned-back bonus lasts before it falls off.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'After this many days the recovered points disappear.' },
    ],
  },
  'trust.cycle.month': {
    title: 'Cycle reset month',
    what: 'The month the college’s cancellation counter resets, for ladder fairness.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'The cancellation ladder returns to zero at this point each year.' },
    ],
  },
  'trust.cycle.day': {
    title: 'Cycle reset day',
    what: 'The day of the reset month on which the cancellation counter resets.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=analytics', effect: 'The cancellation ladder returns to zero on this date.' },
    ],
  },
  'trust.payout.days': {
    title: 'Payout cycle length',
    what: 'The length in days of each college payout cycle.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'Defines how cycle windows appear in the college payout history.' },
    ],
    note: 'Payouts are sandbox ledger entries — no bank movement occurs.',
  },
  'trust.support.email': {
    title: 'Support email',
    what: 'The email shown to a suspended college on its console banner.',
    impacts: [
      { portal: 'College', page: '/college/dashboard', effect: 'Rendered verbatim on the suspended banner so the college can appeal.' },
    ],
  },
  'trust.support.phone': {
    title: 'Support phone',
    what: 'The phone number shown to a suspended college on its console banner.',
    impacts: [
      { portal: 'College', page: '/college/dashboard', effect: 'Rendered verbatim on the suspended banner so the college can appeal.' },
    ],
  },
  'trust.payouts': {
    title: 'College payouts',
    what: 'Pending and settled payout cycles for each college. Settling flips a payout from pending to settled.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'The college Billing table shows the same payout and its updated status/date.' },
    ],
    note: 'This is a sandbox ledger; settling records the state change but moves no money.',
  },

  // ── Growth engine ─────────────────────────────────────────────────────────
  'growth.levels': {
    title: 'Growth levels',
    what: 'The admissions-gated tier ladder. Two to six levels with strictly ascending thresholds; reaching one auto-grants its credits.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Renders as the horizontal tier matrix; the current tier is highlighted.' },
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'The credits grant lands in the college wallet ledger as a growth bonus.' },
    ],
    note: 'Server-side rules: 2–6 active levels, thresholds must ascend.',
  },
  'growth.level.name': {
    title: 'Level name',
    what: 'The tier label shown to colleges.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Appears on the tier card in the growth matrix.' },
    ],
  },
  'growth.level.key': {
    title: 'Level key',
    what: 'A stable identifier for the level. Renaming it orphans existing unlock rows that reference the old key.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Used internally to match a college to its tier and unlocks.' },
    ],
    note: 'Treat this as immutable once colleges have reached the tier.',
  },
  'growth.level.min_threshold': {
    title: 'Min admissions',
    what: 'The confirmed-admission count a college must reach to attain this level.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'The gate that moves a college up the tier matrix.' },
    ],
  },
  'growth.level.credits': {
    title: 'Credits grant',
    what: 'A one-time AARVETHU Credits grant on reaching the level.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=billing', effect: 'Recorded in the credits ledger as a growth bonus; spendable only on sponsored leads.' },
    ],
    note: 'Credits are a sandbox ledger — no money is involved.',
  },
  'growth.level.price_inr': {
    title: 'Skip price (₹)',
    what: 'What a college pays to “Pay for the next level” instead of waiting to reach the threshold.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Enables the pay-to-advance CTA, charged through the internal mock gateway.' },
    ],
    note: 'Mock gateway — no real payment is taken.',
  },
  'growth.level.benefits': {
    title: 'Level benefits',
    what: 'A short list of benefit chips (up to 8, 160 characters each) authored for this tier.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: "Shown on the Growth tab's Level benefits card and in the next-level 'Includes' row." },
    ],
  },
  'growth.metrics': {
    title: 'Metrics',
    what: 'Free-form rows wired to a code data source. Admin composes; code computes. The code owns the eight allowed sources.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Each metric renders as a progress row with its per-level band.' },
    ],
    note: 'Allowed sources: confirmed_admissions, total_leads, aarvethu_score, profile_completion, admission_conversion, rating, reviews_count, courses_count.',
  },
  'growth.metric.label': {
    title: 'Metric label',
    what: 'The metric name shown to colleges.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Appears as the progress-row label.' },
    ],
  },
  'growth.metric.source_key': {
    title: 'Data source',
    what: 'The code-computed value this row displays. Only the registered sources are selectable.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Determines what number the row measures and how it is computed.' },
    ],
    note: '“Admin composes, code computes” — the registry is the honest limit of the builder.',
  },
  'growth.metric.hint': {
    title: 'Metric hint',
    what: 'Optional helper copy shown beside the metric for the college.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Displayed under the metric label as guidance.' },
    ],
  },
  'growth.metric.gate': {
    title: 'Gate',
    what: 'Marks the metric as a gate: the college must pass it, not just track it.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'A gated metric blocks tier advancement until its threshold is met.' },
    ],
  },
  'growth.metric.threshold': {
    title: 'Level threshold',
    what: 'The value this metric must reach for the college to qualify for that level.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'Sets the band marker on the metric row for that tier.' },
    ],
  },
  'growth.save': {
    title: 'Save growth engine',
    what: 'Writes the levels and active metrics, then re-derives every college’s growth payload.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=growth', effect: 'The tier matrix and metric rows update from the saved definition.' },
    ],
    note: 'Saved definitions are audited.',
  },

  // ── Profile Form Builder ──────────────────────────────────────────────────
  'schema.intro': {
    title: 'Profile Form Builder',
    what: 'The single source for the college editor, the read tiles and the public profile. Admin owns labels, types, required/completion flags and limits; validation regexes stay in code.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Edit mode renders these labels/required/type/bounds without a client release.' },
      { portal: 'Public', page: '/colleges/:slug', effect: 'The public profile renders from the same definition.' },
      { portal: 'Student', page: '/search', effect: 'Changing completion flags changes completion % and therefore search visibility.' },
    ],
  },
  'schema.section.title': {
    title: 'Section title',
    what: 'The card heading shown for this section everywhere it renders.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Updates the card title in the college editor.' },
      { portal: 'Public', page: '/colleges/:slug', effect: 'Updates the read tab heading on the public profile.' },
    ],
  },
  'schema.section.subtitle': {
    title: 'Section subtitle',
    what: 'Optional supporting line under the section title.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Rendered under the card title in the editor.' },
    ],
  },
  'schema.section.completion_kind': {
    title: 'Completion rule',
    what: 'How the section decides it is complete: all_required, any_required, custom, or none.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Feeds completion %, which gates public visibility at 100%.' },
      { portal: 'College', page: '/college/dashboard', effect: 'Drives the Profile completion bar and the missing-section list.' },
    ],
  },
  'schema.section.include_in_completion': {
    title: 'Included in completion %',
    what: 'Whether this section counts toward the college’s completion percentage.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'The 100% visibility gate reacts immediately to this flag.' },
      { portal: 'College', page: '/college/dashboard', effect: 'The completion bar and red alert adjust accordingly.' },
    ],
    note: 'This flag and the per-field completion flag together determine the gate.',
  },
  'schema.section.active': {
    title: 'Section active',
    what: 'Whether the section is shown at all. Disabling hides it without deleting its definition.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'An inactive section disappears from the editor and read tiles.' },
    ],
  },
  'schema.section.kind': {
    title: 'Section kind',
    what: 'Whether the section’s widget is code-owned (custom) or fully schema-driven. For custom sections the builder only controls title, order and visibility.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Custom sections keep their bespoke panel; the builder orders and titles it.' },
    ],
  },
  'schema.addField': {
    title: 'Add field',
    what: 'Adds a new custom field, persisted as JSONB on the owning section — never a database DDL change.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'The new field appears in the editor on next load.' },
    ],
    note: 'Custom fields are stored as data, so the schema can grow without migrations.',
  },
  'schema.disableSection': {
    title: 'Disable section',
    what: 'Hides the section without destroying its definition or data.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'The section is removed from the editor and read tiles.' },
    ],
  },
  'schema.field.label': {
    title: 'Field label',
    what: 'The label rendered for this field in the editor, read tiles and public profile.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Updates live in the college console, no client release needed.' },
      { portal: 'Public', page: '/colleges/:slug', effect: 'Updates the public read tile label.' },
    ],
  },
  'schema.field.input_type': {
    title: 'Input type',
    what: 'The editor control used for this field (text, number, select, date, checkbox, …).',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Changes the control type in the editor.' },
    ],
  },
  'schema.field.max_length': {
    title: 'Max length',
    what: 'The maximum number of characters accepted for a text field.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Longer input is rejected by the save gate.' },
    ],
  },
  'schema.field.required': {
    title: 'Required (save gate)',
    what: 'Blocks saving the section until the field is filled. This is separate from the completion score.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'The one Save changes button stays disabled and the blank field shows Required.' },
    ],
    note: 'Required = save gate; the completion flag below drives the score and visibility instead.',
  },
  'schema.field.completion': {
    title: 'Counts toward completion',
    what: 'Whether a filled field adds to the completion percentage. This is separate from the save gate.',
    impacts: [
      { portal: 'Student', page: '/search', effect: 'Feeds the 100% completion gate for public visibility.' },
      { portal: 'College', page: '/college/dashboard', effect: 'Moves the Profile completion bar.' },
    ],
    note: 'The single most confusing distinction: required ≠ completion.',
  },
  'schema.field.has_min': {
    title: 'Has minimum limit',
    what: 'Enables a minimum numeric bound for this field.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Values below the minimum are rejected on save; admission-fee bounds feed the offer payment.' },
    ],
  },
  'schema.field.min_value': {
    title: 'Minimum value',
    what: 'The lower numeric bound, mirrored by server-side validation.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'The server rejects a value below this bound.' },
    ],
  },
  'schema.field.has_max': {
    title: 'Has maximum limit',
    what: 'Enables a maximum numeric bound for this field.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Values above the maximum are rejected on save.' },
    ],
  },
  'schema.field.max_value': {
    title: 'Maximum value',
    what: 'The upper numeric bound, mirrored by server-side validation.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'The server rejects a value above this bound.' },
    ],
  },
  'schema.field.source': {
    title: 'Field source',
    what: 'Whether the value is stored in a real column or as custom JSONB. Custom fields never require a DDL change.',
    impacts: [
      { portal: 'College', page: '/college/dashboard?tab=profile', effect: 'Column fields write to their table; custom fields merge into the section’s JSONB.' },
    ],
    note: 'No schema edit here ever runs DDL on the database.',
  },

  // ── Landing Partners ──────────────────────────────────────────────────────
  'partners.rails': {
    title: 'Landing partner rails',
    what: 'The two DB-managed rails on the home page. Each partner tiles links out to its website.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The public rails read GET /api/partners and revalidate every 60 seconds.' },
    ],
    note: 'Changes appear on the public site after the 60-second ISR window.',
  },
  'partners.row.reorder': {
    title: 'Reorder partner',
    what: 'Moves a partner up or down within its rail.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The new order appears on the public rail after revalidation.' },
    ],
  },
  'partners.row.logo': {
    title: 'Replace logo',
    what: 'Uploads a WEBP logo (max 5 MB, at least 640×400px, ratio 1.50–1.85 — 16:10 to 16:9). The tile cover-crops any accepted ratio, so 16:9 is fine. Until one is uploaded, a placeholder renders.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The uploaded logo replaces the placeholder tile image.' },
    ],
    note: 'The dialog shows the decoded dimensions, ratio and a per-rule pass/fail panel before upload.',
  },
  'partners.row.edit': {
    title: 'Edit partner',
    what: 'Changes the partner title and destination website URL.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The tile label and outbound link update after revalidation.' },
    ],
  },
  'partners.row.delete': {
    title: 'Delete partner',
    what: 'Removes the partner from its rail and deletes its uploaded logo.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The tile disappears from the public rail after revalidation.' },
    ],
  },
  'partners.placeholder': {
    title: 'Placeholder',
    what: 'No WEBP logo has been uploaded for this partner yet, so a placeholder image renders.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The public rail shows the placeholder until a logo is uploaded.' },
    ],
  },

  // ── Partner requests (inbound intake, migration 080) ──────────────────────
  'admin.partner-requests': {
    title: 'Partner Requests',
    what: 'Inbound interest submitted through the public /partner hub by the guide, learning and career lightweight forms. This is the intake queue — the Landing Page tab manages the rails that are published to the public home page.',
    impacts: [
      { portal: 'Public', page: '/partner', effect: 'Submitting a lightweight track form writes one request here; the college track uses real registration instead.' },
      { portal: 'Public', page: '/ (landing)', effect: 'Approving a request does NOT publish anything — partner rails are managed in the Landing Page tab.' },
    ],
    note: 'A new request is untrusted until reviewed. Status changes are written to the append-only audit log.',
  },
  'requests.filters': {
    title: 'Filter requests',
    what: 'Narrows the intake queue by partner track and triage status. Filters run server-side; the counts and list reflect the selected combination.',
    impacts: [
      { portal: 'Public', page: '/partner', effect: 'No public effect — filters only change what this admin list shows.' },
    ],
  },

  // ── Landing hero image ─────────────────────────────────────────────────────
  'landing.hero': {
    title: 'Landing hero image',
    what: 'The background image at the top of the public home page. One slot, Super-Admin managed (system.landing_assets).',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The hero reads GET /api/landing/hero and revalidates every 60 seconds.' },
    ],
    note: 'The image is cover-cropped to the hero band, so any aspect ratio works. Changes appear after the 60-second ISR window.',
  },
  'landing.hero.upload': {
    title: 'Upload hero image',
    what: 'Uploads a WEBP image (max 10 MB). Any dimensions are accepted, including portrait 9:16.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The uploaded image replaces the hero background after revalidation.' },
    ],
  },
  'landing.hero.remove': {
    title: 'Remove hero image',
    what: 'Deletes the uploaded hero image and its stored object.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The page reverts to the static default hero after revalidation.' },
    ],
  },
  'landing.hero.default': {
    title: 'Using default',
    what: 'No custom hero has been uploaded, so the static default image renders.',
    impacts: [
      { portal: 'Public', page: '/ (landing)', effect: 'The default campus image is shown until a WEBP is uploaded.' },
    ],
  },

  // ── Shared support surfaces ───────────────────────────────────────────────
  'shared.tickets': {
    title: 'Support tickets',
    what: 'Questions raised by colleges, students or the Super Admin. This queue is shared by the Support and Super Admin consoles.',
    impacts: [
      { portal: 'Support', page: '/support/dashboard?tab=questions', effect: 'The same open tickets appear here for resolution.' },
      { portal: 'College', page: 'Questions', effect: 'The raising college sees its own ticket thread.' },
    ],
  },
  'shared.tickets.resolve': {
    title: 'Mark resolved',
    what: 'Closes the ticket. Both consoles read the same queue, so resolving here closes it for everyone.',
    impacts: [
      { portal: 'Support', page: '/support/dashboard?tab=questions', effect: 'The ticket leaves the open queue in the support console.' },
      { portal: 'Student / College', page: 'Questions', effect: 'The raiser sees the ticket marked resolved.' },
    ],
  },
  'shared.reviews': {
    title: 'Review moderation',
    what: 'College reviews awaiting moderation. This queue is shared by the Support and Super Admin consoles.',
    impacts: [
      { portal: 'Public', page: '/colleges/:slug', effect: 'Approved reviews appear on the public college profile.' },
      { portal: 'College', page: '/college/dashboard?tab=reviews', effect: 'Approved reviews appear in the college Reviews tab.' },
    ],
  },
  'shared.reviews.actions': {
    title: 'Approve / Hide / Report',
    what: 'Approve publishes the review; Hide removes it; Report flags it for support follow-up.',
    impacts: [
      { portal: 'Public', page: '/colleges/:slug', effect: 'Only approved reviews are shown publicly.' },
      { portal: 'Support', page: '/support/dashboard?tab=reviews', effect: 'A reported review is flagged in the shared support queue.' },
    ],
  },

  // ── Incident console (server-architecture.md §5.18) ───────────────────────
  'admin.incidents': {
    title: 'Incidents',
    what: 'Unexpected server or client failures captured automatically (panics, 5xx, deduplicated browser crashes). This is NOT the audit log — it is a mutable investigation queue that is pruned by retention.',
    impacts: [
      { portal: 'All portals', page: '—', effect: 'Captured failures come from every portal. Users are shown a short public code (ERR-XXXXXXXX) they can quote; searching that code here finds the exact incident.' },
      { portal: 'Support', page: '/support/dashboard', effect: 'Support resolves incidents from the same queue; status changes are recorded in the append-only audit log.' },
    ],
    note: 'Email, request bodies and card data are never stored. IPs are stored for abuse triage but masked in the console by default.',
  },
  'incidents.total': {
    title: 'Total incidents',
    what: 'Every stored incident in the retention window, resolved or not.',
    impacts: [
      { portal: 'All portals', page: '—', effect: 'A rising total with a flat critical count is usually noise; watch the critical and unresolved tiles instead.' },
    ],
  },
  'incidents.unresolved': {
    title: 'Unresolved',
    what: 'Incidents still awaiting a decision. Only Super Admin status changes are audited; support can read and resolve.',
    impacts: [
      { portal: 'Support', page: '/support/dashboard', effect: 'The same unresolved incidents are visible to support for resolution.' },
    ],
  },
  'incidents.last24': {
    title: 'Last 24 hours',
    what: 'Incidents recorded in the last day — the health signal for a fresh deploy.',
    impacts: [
      { portal: 'All portals', page: '—', effect: 'A spike after a release usually points at the new revision (see the release on each detail row).' },
    ],
  },
  'incidents.critical': {
    title: 'Critical (24h)',
    what: 'Panics and other critical failures in the last day. These are always captured (never sampled) and always warrant investigation.',
    impacts: [
      { portal: 'All portals', page: '—', effect: 'A non-zero critical count should be treated as a page-worthy regression.' },
    ],
  },

  // ── Site Pages (migrations 083/084) ───────────────────────────────────────
  'site.contact': {
    title: 'Contact & Grievances',
    what: 'The DB-managed body of /contact. Publishing writes a new version; the previous text is kept in History and never edited in place.',
        impacts: [
      { portal: 'Public', page: '/contact', effect: 'The edited body renders under the structured contact cards, with its version and effective date.' },
    ],
    note: 'The structured address/mailbox facts are edited in the Company profile card above; the body here is the prose (escalation ladder, commitments).',
  },
  'site.terms': {
    title: 'Terms & Conditions',
    what: 'The governing agreement. Publishing writes a new version; the payment consent snapshot keeps recording the version in force at payment.',
    impacts: [
      { portal: 'Public', page: '/terms', effect: 'The public page renders the new version and its effective date.' },
      { portal: 'Student', page: 'payment consent', effect: 'New admissions record the new terms version; in-flight admissions are unaffected.' },
    ],
    note: 'Versioning is append-only: a published version is never edited in place.',
  },
  'site.privacy': {
    title: 'Privacy Notice',
    what: 'The DPDP Act 2023 §5 notice. Editing and republishing changes what a Data Principal is told.',
    impacts: [
      { portal: 'Public', page: '/privacy', effect: 'The public notice renders the new version.' },
      { portal: 'Student', page: '/guidelines', effect: 'The Authoritative rules card shows the new published version.' },
    ],
    note: 'A change to a name, address or grievance contact must be a new version, not an in-place edit.',
  },
  'site.refund': {
    title: 'Refund Policy',
    what: 'The refund windows. Publishing writes a new version; the payment consent snapshot keeps recording the version in force at payment.',
    impacts: [
      { portal: 'Public', page: '/refund-policy', effect: 'The public page renders the new version.' },
      { portal: 'Student', page: '/applications', effect: 'Refund requests are decided against the policy shown; the recorded snapshot is the version at payment.' },
    ],
  },
  'site.fees': {
    title: 'Fee & Charges',
    what: 'What a student pays and to whom, published before any payment step.',
    impacts: [
      { portal: 'Public', page: '/fees', effect: 'The public schedule renders the new version.' },
      { portal: 'Student', page: 'payment step', effect: 'The payment screen links to this page for the fee breakdown.' },
    ],
    note: 'In this build every payment runs through the sandbox gateway; no real money moves.',
  },
  'site.sla': {
    title: 'Service Levels',
    what: 'The timelines AARVETHU commits to for review, support, refunds and appeals.',
    impacts: [
      { portal: 'Public', page: '/support-sla', effect: 'The public page renders the new version.' },
    ],
  },
  'site.company-profile': {
    title: 'Company profile',
    what: 'The structured operator facts on /contact: legal/trading name, registered office, support and grievance mailboxes, phone, hours and targets.',
    impacts: [
      { portal: 'Public', page: '/contact', effect: 'The contact cards render these values; a blank field falls back to the built-in default.' },
    ],
    note: 'A changed address or grievance contact should also be reflected in the Contact body as a new version.',
  },
};
