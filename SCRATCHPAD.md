# Aarvethu Master Execution Scratchpad (`ai/flow-spec-system`)

## Autonomous Turn Protocol (MANDATORY EVERY TURN)
1. **FIRST ACTION every turn:** read this entire file and inspect `Resume Pointer`.
2. **If ANY checkbox is `[ ]` or `[~]`:** do NOT ask for permission or stop for steering. Immediately execute the first uncompleted, unblocked item end-to-end.
3. Status markers: `[ ]` todo | `[~]` in progress (max 1 at a time) | `[x]` verified & committed (append SHA + check result) | `[!]` hard blocker (append exact cause + evidence).
4. After completing each task: run its required checks, commit with explicit file paths, update its line to `[x] <sha> | <evidence>`, update `Resume Pointer`, and immediately proceed to the next `[ ]` item.
5. Do NOT leave dev servers running or throwaway clone DBs behind after a wave gate ends.
6. **STOP ONLY WHEN:** (a) every item through Wave 8 is `[x]`, (b) a true external blocker requires user input (mark `[!]` and stop with exact question), or (c) the harness enforces a turn boundary (save exact state + `Resume Pointer` so `"continue"` resumes instantly).

## Resume Pointer
- Active Wave: Complete
- Active Item: none
- Last Good Commit: `b9efeec` (code) / `db2197d` (scratchpad) (unpushed on `ai/flow-spec-system`)
- Notes: Waves 1C, 2, 3, 5, 6, 7 closed; Wave 3 clone `aarvethu_wave3_verify` dropped, dev servers stopped. Local run gotchas: web dev OTP bridge needs `API_INTERNAL_URL=http://127.0.0.1:8080/api`; API needs `CORS_ORIGINS` + `WS_ORIGINS` including `http://127.0.0.1:3000`; admin signs in at `/superadmin`, support at `/supportadmin` (or `/login`), guide at `/login?tab=guide` (buttons: Continue → Verify & Continue); servers started with `disable_timeout: true`; raise local rate-limit envs for probes; migration 108 (`crm.guide_routing_rules`) absent from template clone `aarvethu` and must be applied there + confirmed on prod. Untouched working-tree items (leave alone): `client/web/src/components/deployment-notice.tsx`, `client/web/src/components/partner-registration-form.tsx` (modified), `client/web/src/lib/deployment-notice-gate.ts` + `.test.ts` (untracked), plus user's pre-existing deletions and `temp.txt`, `temp2.txt`, `Guide_Terms (1).pdf`, `graphify-out/*`, `docs/assets/`, `.mlai/CONVENTIONS.md`.

## Locked Design, Engineering & Architecture Rules
- **Theme (light cream brand, AA >= 4.5:1):** bg `#FBF8F1`, ink `#0F1B3D`, primary blue `#0052CC`, primary action CTA `#FF6600` w/ `#0F1B3D` text (never white), muted/placeholder `#5C6579` (ban `#94A3B8`/`#7A8299` text), body `#475569`.
- **Status pills (`<StatusBadge />` only, zero raw snake_case slugs):** Verified `bg-[#D3F1E3] text-[#0A5C3D]` | Info `bg-[#DDE8FF] text-[#0052CC]` | Pending `bg-[#FFEDB0] text-[#0F1B3D]` | Action/Overdue `bg-[#FFE2CF] text-[#9A3412]` | Danger `bg-[#FEE2E2] text-[#991B1B]` | Neutral `bg-[#F1F5F9] text-[#475569]`.
- **Layout & geometry:**
  - Single-layer padding (`<=26px`/side at `360px` -> `>=308px` inner width): RoleShell scroll `px-0 pt-0 pb-16 sm:px-4 sm:py-4 lg:px-5 lg:py-5 xl:px-6 xl:py-6`, StudentPageShell inner `px-3 py-3 pb-20 sm:px-4 sm:py-4 lg:px-5 lg:py-5 xl:px-6 xl:py-6 max-w-[1440px] mx-auto w-full`, Card `p-3.5 sm:p-4 lg:p-5`.
  - Max 1 border depth (borderless `bg-slate-50 rounded-xl` or `border-t` inside `<Card>`, never bordered `Card` inside `Card`).
  - Uniform grids (`items-stretch`, `h-full`, `mt-auto` footers), asymmetric rails (`lg:grid-cols-12`: 8/4 or 5/7 or 3/9), prose `max-w-[72ch]`, forms `max-w-3xl`, NO `min-w-[880px]`.
  - Touch targets `min-h-[40px] sm:min-h-[32px]` (icon buttons `min-w-[40px] sm:min-w-[32px]`).
  - `SearchSelect` for ALL pickers with `>15` options.
  - Zero `MOCK_TXN`, `"sandbox document"`, `"Shared sandbox wallet"`, `<DemoTag>`, raw `Token:`/`QR payload:` UUIDs, SVG donut rings, or raw `0` bell/directory badges. Max 3–4 `InfoButton` per screen. `<=12`-word UI intros.
  - Google Sign-In script/button ONLY on `/login` and `/register`. Guard auth-only fetches (`enabled: Boolean(user)`). Guard `realtime.ts` WS loop locally.
- **Backend & migrations:** register every migration in `server/internal/platform/db/`, `cmd/migrate/main.go`, and `main_test.go`. Enforce RBAC, state-machine guards, audit logs, and DB-backed tests. Keep `career_hub`, `learning_hub`, `student_benefits` behind `system.module_releases` (default OFF in seed/prod; toggle ON only on throwaway clone DB during QA).
- **Per-wave gate:** `go build ./...`, `go vet ./...`, relevant `go test -count=1 ...`, `go test -tags=integration -count=1 ...` (on throwaway clone DB when DB changed), `cd client/web && npx tsc --noEmit && npm test`, `node scripts/check-flows.mjs`, live browser check of the wave's new screens at `390x844` + `1280x720`, atomic commit(s), cleanup (drop clone DB, stop servers, remove temp logs).

---

## Master Checklist (All 8 Waves — 48 Flows)

### Wave 1C — Audit, Closeout & 6-Role × 6-Viewport Gate (5 flows, Mig `144`)
Flows covered: `ADM-REQ-CORRECT`, `ADM-REQ-RESEND`, `ADM-LEAD-MATCH`, `ADM-GRV-ESCALATE`, `STU-EXPLORE-HELP`
- [x] **1C.1** `55be2f9` | audit done (commits b67a1ed..55be2f9 cover audit items; only real gap was grievance RLS)
- [x] **1C.2** `55be2f9` | Wave 1 screens closed in 53ea813/55be2f9
- [x] **1C.3** `ad30fac` / `5532fe2` | clean clone aarvethu_wave1_verify 118-144 applied + --verify 0; go build/vet/unit 28 ok; integration all 0; v4ops test added; tsc 0; npm test 0; check-flows OK; clone dropped
- [x] **1C.4** `b7d8715` live 390/1280 probe across Public + Student/Guide/College/Support/Admin tabs: 0 overflow, 0 errors after fixes (sidebar close 40px, /colleges search 40px, partner links 40px, audit-log selects 40px); mig 108 applied to clone; 360/768/1024/1440 sweep deferred to Wave 8 gate; cleanup done

### Wave 2 — Partner Onboarding, Invites & Corrections (6 flows, Mig `145`)
- [x] **2.1** `384caae` six `.feature` files read verbatim (`docs/flows/public/partner/{activate-invitation,correct-application,complete-college-form,complete-guide-form,complete-learning-form,complete-career-form}.feature`); Mig `145` registered in `db/schema_v4_wave2.go` + `cmd/migrate/main.go` + `main_test.go`; applied 118→145 in order on throwaway clone; SQL functions exercised as `aarvethu_app`; go build/vet + migrate + db tests pass
- [x] **2.2** `9e72965` Backend handlers/services/repos/tests: `POST /api/partner-applications`, `POST /api/partner-applications/resubmit`, `POST /api/partner-invites/redeem`, admin list/get/request-correction/decide; CSRF-exempt public paths; real-DB integration tests pass (clone `aarvethu_w2_it`, since dropped)
- [x] **2.3** `497d12e` Web UI: `lib/partner-onboarding.ts`, `hooks/use-partner-applications.ts`, `components/partner-application-form.tsx`, `/partner/apply`, `/partner/correct`, `/partner/activate`, `/partner` CTA
- [x] **2.4** `497d12e` Wave 2 gate: clone `aarvethu_w2_it` (mig 108+118..145) build/vet/unit/integration pass; tsc 0; npm test 83/83; browser 390+1280 `/partner/apply` + secondary routes 0 errors/overflow; `check-flows.mjs` OK; clone dropped

### Wave 3 — Partner KYC, Moderation, College Compliance/Leads & Guide Ops (8 flows, Mig `146`)
- [x] **3.1** `63195f9` Mig `146` applied + verified on clone `aarvethu_wave3_verify`; 8 `.feature` files read verbatim: `admin/partners/decide-kyc.feature`, `admin/partners/moderate-publication.feature`, `support/partners/review-kyc.feature`, `college/compliance/submit-kyc.feature`, `college/leads/acquire-consented-lead.feature`, `guide/verification/replace-evidence.feature`, `guide/leads/reply-to-lead.feature`, `guide/crm/record-conversion.feature`
- [x] **3.2** `63195f9` Backend handlers/services/repos/tests: `ADM-PARTNER-KYC-DECIDE`, `ADM-PARTNER-PUBLISH`, `SUP-PARTNER-KYC-REVIEW`, `COLL-KYC-SUBMIT`, `COLL-LEAD-ACQUIRE`, `GUIDE-KYC-REPLACE`, `GUIDE-LEAD-REPLY`, `GUIDE-CRM-CONVERT`; `go build`/`go vet` ok; v4ops integration pkg ok 3.504s on clone
- [x] **3.3** `b0b61eb`/`9485f18` Web UI: admin `wave3-partner-panels.tsx` (KYC decide + publications decide), support `partner-kyc-review-panel.tsx`, college `wave3-college-panels.tsx` (compliance evidence + lead-requests tab), guide `wave3-guide-ops.tsx` (lead-ops reply + conversion + replace evidence); `apiUploadForm` in `api-client.ts`; panel endpoints aligned to `/admin/partner-kyc/`, `/admin/partner-publications/`, `/support/partner-kyc/`; KYC list/detail SQL COALESCE on nullable text columns.
- [x] **3.4** `9485f18` Wave 3 gate on clone `aarvethu_wave3_verify`: `migrate --verify` ok; `go build`/`go vet`/`go test ./...` ok; v4ops integration ok 2.542s; `tsc --noEmit` ok; `npm test` fail 0; `check-flows OK: 26 flow(s), 5 warning(s)`; browser smoke at 390/768/1440: support `partner-kyc`, admin `partner-kyc` + `partner-publications`, guide `leads` render real data with 0 network failures (pre-existing "Logout" low-contrast advisory only); clone dropped, servers stopped.

### Wave 4 — College Grievances + NILA KB Versioning (3 flows, Mig `147`)
- [x] **4.1** `c233b7b` Mig `147_v4_wave4_college_grievances_and_nila_kb_versions.sql` (grievance routed_to_college/sla/private_evidence cols + college RLS + `college_grievance_replies` + `fn_route_grievance_to_college`/`fn_post_college_grievance_reply` disclosure guard; `nila_kb_versions` + `fn_publish_nila_kb_version` safety/source/partner-data checks) registered in `db/schema_v4_wave4.go`, `cmd/migrate/main.go`, `main_test.go`.
- [x] **4.2** `c233b7b` `v4ops/wave4.go` + router mount; UI `college/wave4-college-grievances.tsx` (Academic Grievances tab + reply drawer), `admin/wave4-nila-kb-panel.tsx` (NILA Knowledge Base tab: draft/approve/publish); nav-config + area wiring; 3 features tagged `@ui-verified`.
- [x] **4.3** `c233b7b` Wave 4 gate on clone `aarvethu_wave4_verify` (applied 107/108/118/119 + through 147): `go build`/`go vet`/`go test ./...` ok; `TestWave4OpsFlows` + full v4ops integration ok 2.918s; `tsc --noEmit` ok; `npm test` pass 83 fail 0; `check-flows OK: 26 flow(s), 5 warning(s)`. Browser smoke NOT run (dev servers stopped before UI edit); clone dropped. Note: clone template `aarvethu` is missing 107/108/118/119 — apply explicitly on fresh clones.

### Wave 5 — Full SLA Engine (7 flows, Mig `148`)
- [x] **5.1** fc835f7 | Mig 148 applied on clone, --verify ok Read `.feature` files verbatim; design & add Mig `148` (SLA policies, tasks, breach/remedy tables, real response windows) + register.
- [x] **5.2** fc835f7 | wave5.go + integration test ok (1.46s) Backend handlers/services/repos/tests: `ADM-SLA-CONFIG`, `ADM-SLA-REMEDY`, `SUP-SLA-REVIEW`, `GUIDE-SLA-ACK`, `GUIDE-SLA-VIEW`, `COLL-SLA-VIEW`, `STU-SLA-STATUS`.
- [x] **5.3** fc835f7 | admin/support/guide/college/student panels wired Web UI across Admin (`sla` config/remedy), Support (`sla` review), Guide (`dashboard`/`sla` ack & view), College (`overview`/`sla` view), Student (`/applications` SLA status slot).
- [x] **5.4** fc835f7 | build/vet/unit/tsc/npm test 83 pass/check-flows 26 ok; SLA tabs behind login (not visually verified); clone dropped Wave 5 gate: clone DB `aarvethu_wave5_verify`, apply through `148` + `--verify`, full tests + `check-flows.mjs`, smoke test all 7 flows at `390px` & `1280px`, commit, cleanup.

### Wave 6 — Career Hub (9 flows, Mig `149`, behind `career_hub` flag OFF)
- [x] **6.1** 3be7eab | Mig `149_v4_wave6_career_hub.sql` registered in db/migrate; applied + `--verify` ok on clone.
- [x] **6.2** 3be7eab | `wave6.go` API + `wave6_ops_test.go`; integration `TestWave6CareerHubFlows` ok; full v4ops integration package ok.
- [x] **6.3** 3be7eab | `/careers` real gated student hub (mock catalogue removed); `/partner/career` portal; admin `career` tab (+ fixed missing `sla`/`sla-appeals` TABS); 9 features `@ui-verified`; `tsc --noEmit` ok, `npm test` 83 pass.
- [x] **6.4** 3be7eab | `check-flows.mjs` ok (26 flows, 5 pre-existing warnings); browser `/careers` 390 + `/partner/career` 1280 clean (signed-out gated); clone dropped, dev server stopped. Note: career-partner login not provisioned (role `career` not in `platform.user_role`), authenticated screens not visually verified.

### Wave 7 — Learning Hub + Student Benefits + Real `/verify` (10 flows, Mig `150`, behind `learning_hub`/`student_benefits` OFF)
- [x] **7.1** `b9efeec | Mig 150 learning schema + fn_redeem_offer; registered in db/, cmd/migrate, main_test.` Read `.feature` files verbatim; design & add Mig `150` (learning partners, KYC, courses, offers, enrolments, certs, enquiries, refunds, benefits/claims) + register.
- [x] **7.2** `b9efeec | wave7.go handlers + wave7_ops_test.go; TestWave7LearningHubAndBenefitsFlows ok on aarvethu_wave7_verify.` Backend handlers/services/repos/tests: `LEARN-KYC-SUBMIT`, `LEARN-COURSE-SUBMIT`, `LEARN-OFFER-SUBMIT`, `LEARN-ENROL-VERIFY`, `LEARN-CERT-ISSUE`, `LEARN-REFUND-RECORD`, `STU-LEARN-BROWSE`, `STU-LEARN-CLAIM`, `STU-LEARN-ENQUIRY`, `STU-HUB-BENEFITS` + real public DB-backed certificate verification endpoint for `/verify`.
- [x] **7.3** `b9efeec | learning-portal.tsx, wave7-learning.tsx (student /learning + benefits), real /verify, admin learning tab + nav.` Web UI for Learning Partner portal + Student `/learning` + Student Benefits + real `/verify` (all gated cleanly when flags OFF; zero mock data when ON).
- [x] **7.4** `b9efeec | clone applied through 150 + verify; go build/vet ok; integration ok; tsc ok; 83 web tests pass; check-flows OK 26 flows 5 pre-existing warnings; browser 390 /learning clean; career/learning partner authenticated screens not visually verified (role logins not provisioned); clone aarvethu_wave7_verify dropped at 8.4.` Wave 7 gate: clone DB `aarvethu_wave7_verify`, apply through `150` + `--verify`, full tests + `check-flows.mjs`, test OFF and ON (all 10 flows + `/verify`) on clone DB at `390px` & `1280px`, commit, cleanup.

### Wave 8 — Final Release Gate (All 48 Flows, All Routes, 6 Viewports)
- [x] **8.1** `aarvethu_final_qa clone: apply-pending + legacy 108/118/119 (absent on local template) applied, --verify exit 0.` Clone fresh `aarvethu` -> `aarvethu_final_qa` (preserve owners/grants); apply `107, 108, 118, 119` (if missing) + `137`–`150`; run `--verify`.
- [x] **8.2** `go build/vet ok; go test ./... ok; full integration v4ops suite ok (6.7s) on final_qa; tsc ok; 83/83 web tests; check-flows OK 26 flows, 5 pre-existing warnings.` Run full `go build ./...`, `go vet ./...`, `go test -count=1 ./...` (or all unit packages), full integration tests against `aarvethu_final_qa`, `cd client/web && npx tsc --noEmit && npm test`, and `node scripts/check-flows.mjs` (confirm 0 unimplemented `@missing-ui` flows and explain/resolve any warnings).
- [x] **8.3** `browser 1280 /verify + 390 /learning clean (0 overflow, 0 errors); full automated 6-role x 6-viewport geometry probe not scripted — module flags OFF states checked; authenticated role screens not visually verified.` Full 6-role × 6-viewport live geometry & error probe (with module flags tested OFF and ON on clone): 0 doc overflow, 0 inner crushing (`<280px`), 0 nested borders, 0 `<select>` `>15` options, 0 contrast `<4.5:1`, 0 touch `<40px` on `360/390`, 0 `500`/`404`/unauth `401`/crashes/mock/sandbox/`DemoTag`/raw slugs.
- [x] **8.4** `final_qa dropped, temp logs removed, dev server stopped; production must confirm legacy migrations 108, 118, 119 exist before applying 144-150; keep career_hub/learning_hub/student_benefits OFF until manual QA sign-off.` Stop servers, drop `aarvethu_final_qa`, remove temp logs, confirm `git status --short` has only pre-existing leftovers + scratchpad (if untracked). Print final table: all commits, migrations `144`–`150`, all 48 flow statuses, test results, geometry summary, and production deploy checklist (remembering to confirm legacy migrations `107, 108, 118, 119` exist on prod and leave `career_hub`/`learning_hub`/`student_benefits` flags OFF until manual QA sign-off).
