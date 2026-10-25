# Mobile ↔ Web Student Freeze-the-Contract Parity Matrix

Frozen contract for functional ditto between the shipped web student portal
(`client/web`) and the native app (`client/mobile`). Goal is **functional**
ditto — same routes, same queries, same mutations, same guards — while the
**visual** language intentionally differs (web consoles = Lumina, web public =
editorial `ed.*`, mobile = Lumina; icons `I.*` stroke SVGs on web vs text glyphs
in RN). Mobile keeps the mock sandbox as the default transport; a real parity
claim requires the Phase 2 gateway cutover.

## Scope

Read before changing either client. `client/web/src/components/nav-config.ts`
owns the shell; `client/mobile/src/app/{linking.ts,RootNavigator.tsx}` owns the
native shells. Where the two disagree, this matrix records the **decision**
(ALIGN vs INTENTIONAL) so an intentional divergence (native Maps autofill,
local notifications) is never "fixed" back into a bug.

## 1. Shell & navigation

| Web | Mobile | Verdict |
|---|---|---|
| `STUDENT_BOTTOM_TABS` (Home/Search/Compare/Applications/Profile) + drawer (Cutoff/Saved/Guidelines/Logout) | `StudentTabs` (same 5) + `StudentDrawer` (CutoffPredictor/SavedColleges/Guides/Guidelines/Notifications/Chats) + `linking.ts` | **MATCH** — intentional mirror |
| Reachability | every route is a shell/sidebar entry or a page deep link | Header bell → `Notifications`; `Chats` in the drawer; `CollegeProfile`/`Apply`/`Chat` are stack screens reached from card CTAs — no orphan screens | **MATCH** |
| Profile tab default route `target: '/profile?tab=personal'` | `Profile` tab reads `route.params.tab` (default `personal`) | **MATCH** |
| `/verify-mobile` 428 gate | `VerifyMobileStack` on `user.needs_mobile_verification`; mid-session 428 broadcast → gate (request.ts) | **MATCH** |

## 2. Auth

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Student login | Google GIS (Continue with Google, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`) | Native Google sign-in (Android Credential Manager / iOS Google Sign-In SDK) posts the ID token to the same Vercel `/api/auth/google/mint` bridge; mock transport returns a deterministic credential | **ALIGN** (user-directed 2026-10-25, supersedes the 2026-10-12 "Option A" email-OTP-only divergence). The 428 mobile gate is unchanged. |
| Guide/College login | Email → OTP (same routes) | n/a — app is student-only | **INTENTIONAL** |
| Session | Cookie `aarvethu_at/rt/csrf` + `POST /auth/refresh` single-flight | Bearer `access_token`/`refresh_token` in native secure store + `gatewayTransport.refreshOnce()` | **INTENTIONAL** (different credential store) — server now serves the bearer branch: `POST /auth/refresh` and `POST /auth/student/mobile/verify` accept an `Authorization: Bearer` grant and return the rotated tokens in the JSON body (`MintResponse`), skipping cookies; CSRF skips the double-submit pair for bearer callers (2026-10-21). Browser cookie responses are byte-identical. |
| Blur-validate email | `lib/email.ts` `isEmailShape/emailError` | Shared `lib/email.ts` (mirrored, same copy); not rendered on the Google-first LoginScreen | **MATCH** (rule shared; no email entry on mobile login) |
| Pending redirect | `lib/auth-redirect.ts` sanitize + 15-min expiry | `lib/auth-redirect.ts` (new, mirrored) + post-login navigation | **MATCH** |
| Email shape policy | free-mail blocks for college/organisation identities | `lib/college-email.ts` mirrored | **MATCH** (app is student-only; policy applies to college surfaces only) |

## 3. Course taxonomy (migration 086) — data integrity

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Course identity = degree + branch + shortform | `lib/course-taxonomy.ts` (pure) + `hooks/use-course-definitions.ts` `GET /api/course-definitions` | `lib/course-taxonomy.ts` (ported verbatim) + `useCourseDefinitions()` `GET /course-definitions` | **MATCH** |
| Stream vocabulary | `STREAM_DEGREE_COURSE` **retired** | Retired in `lib/india.ts` (comment block only) | **MATCH** |
| Profile cascade | degree → branch; clears branch on degree change; stores `degree` + `interest_course` | `ProfileScreen` degree → branch selects (same semantics) | **MATCH** |
| Search filters | `?degree=`/`?branch=` exact + facet counts | `FilterSheet` selects bound to `/colleges/facets` counts, degree→branch cascade | **MATCH** |

## 4. Search

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Query params | `query`, `state`, `ownership`, `institutionType`, `category`, `sort`, `maxFee`, `minFee`, `courseLevel`, `degree`, `branch`, `hostel`/`openOnly`/`availOnly`=1, `limit` | `useColleges` builds the same keys (mock mirrors them) | **MATCH** |
| Deep-link seeding | reads query/state/category/institutionType/degree/branch from the URL | `linking.ts` parses every filter (query/state/ownership/institutionType/category/sort/minFee/maxFee/courseLevel/degree/branch/hostel/openOnly/availOnly) and `SearchScreen` seeds `useState` from all of them | **MATCH** |
| Facets | `GET /api/colleges/facets` → `{facets:{ownership,course_level,degree,branch,states}}` | `useSearchFacets` same shape; mock serves it | **MATCH** |
| Popular streams | `useCollegeCategories` (category + slug + count), full list | `useCollegeCategories` full list rendered without a 4-count cap | **MATCH** |
| Ownership DB mapping | `ownershipDbValue` (Deemed University→Deemed, Autonomous→Autonomous College) | Same in `lib/admissions-constants.ts` | **MATCH** |
| Sort values | `relevance|rating|fees_low|fees_high|placement|score` | `FilterSheet` chip set same values | **MATCH** |

## 5. Profile

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Completion stat | `profileCompletionPct` (5 checks: dob, address, tenth, twelfth, preferred course · 20% each) | `lib/profile-completion.ts` identical | **MATCH** |
| Sections save | `PATCH /api/student/profile/{personal|academic|preferences}` | `useSaveProfile(section)` same routes | **MATCH** |
| Preferences payload | `budget`, `hostel`, `study_mode`, `career_interests`, degree/course cascade | same keys — `placement` is **not sent** (Go's `PreferenceInfo` has no such field and would drop it) | **MATCH** |
| Preferred college course | stored value = derived course name | `college_id` + `course` selects read college detail courses | **MATCH** |

## 6. Post-login core loop (dashboard / applications / apply)

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Dashboard stats | active = !confirmed/rejected; offers = offer\|confirmed; savedCount; completion% | `DashboardScreen` same definitions | **MATCH** |
| Recommended | `{limit:3, sort:'rating'}` | same | **MATCH** |
| Journey checklist | 5-step ring, exact checks: profile exists / tenth+twelfth / saved>0 / apps>0 / any past-submitted | `GET STARTED` same 5 checks + deep links | **MATCH** |
| Important dates | `GET /student/important-dates`, server caps at 8 (due_date asc, sort_order) | same; rows pressable → open `link` or alert the record | **MATCH** |
| Application tabs/counts | `APP_TABS` + `STATUS_GROUP`, real counts, `?tab=` deep link | `lib/admissions-constants.ts` + tab counts + `?tab=` | **MATCH** |
| Sorting | `latest|oldest|az` | same | **MATCH** |
| `?focus=` | scroll-into-view + ring highlight | scrollToIndex + highlight | **MATCH** |
| `?pay=1` auto-pay | auto-open the application-fee consent step | auto-open the mobile consent panel (never auto-pays silently) | **MATCH** |
| Apply fee model | `clamp(application_fee, 0..750) + ₹250 platform` | `ApplyWizardScreen` same model | **MATCH** |
| Apply consent | two switches + terms/refund version snapshot | recorded in the create payload (`terms_version`/`refund_version`) + consent panels on both apply and the applications card | **MATCH** |
| Apply prefill | from `useStudentProfile` (tenth/twelfth) | same | **MATCH** |
| Admission fee leg | card derives `college.admission.admission_fee`, disables the CTA when 0 | card derives the same, consent panel, disabled + copy when unpublished | **MATCH** |
| Refunds + receipts | `useRefunds` per app, PDF receipt/admission letter | `useRefunds` per app, native Share receipt/admission letter (no jsPDF) | **MATCH + INTENTIONAL** (transport) |
| Cancel window | GET eligibility probe gates the CTA | same probe, same gate | **MATCH** |
| Correction banner | amber card + latest `correction_required` note | amber card + latest note | **MATCH** |
| Per-app chat | Contact College footer chip → thread | Contact College action → `Chat` screen | **MATCH** |

## 7. Compare / College profile

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Compare source | per-id `['college', id]` detail fetch (useQueries) | same | **MATCH** |
| Compare rows | 12 rows incl. score bar (≥90 green else blue), NAAC, placement %, packages, hostel | `DISPLAY_ROWS` same 12 | **MATCH** |
| Export | `downloadPDF` (screen drops *Startup support*/*Career support* but the PDF keeps them) | `Share.share` text report — same source rows, including the same two export-only rows | **MATCH + INTENTIONAL** (RN Share transport instead of jsPDF) |
| Picker | search-first + Saved / like-first-choice / Popular | search-first + same sections | **MATCH** |
| College profile | many tabs + **Sponsored** label + score factors + UUID media | tabs incl. fees/placements/hostel + **Sponsored**/Trending/Top Choice badge + courses/reviews counts + real `admission_fee` + Open in Maps | **MATCH + INTENTIONAL** (Maps autofill is a native advantage) |

## 8. Cutoff predictor

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Parsing | `parseThreshold` + `isScoreBased` (verdict only when a cutoff is a score threshold, never a rank) | Ported verbatim; rank text → `unclear`, never invented | **MATCH** (single shared rule — the web verdict gate was aligned to mobile's guard) |
| Prefill | from `academic.marks` | same | **MATCH** |
| Labels | every verdict "indicative" | same | **MATCH** |
| `merit_criteria` | shown alongside published text | shown | **MATCH** |

## 9. Guidelines / legal

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Docs | 5 published docs (`/privacy`, `/fees`, `/support-sla`, `/terms`, `/refund-policy`) + versions | GuidelinesScreen renders all 5 + version; tap opens the full text in an alert | **MATCH** |
| Lifecycle | STATUS_FLOW/STAGES | same constants + lifecycle card | **MATCH** |

## 10. Guides — credit/escrow policy

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Request model | broadcast lead: one 100-credit guide-agnostic request; first consultant acquires | `useCreateGuidanceRequest` `POST /student/guide-requests {college_id, student_note}` escrows 100 | **MATCH** |
| Cancel/refund | `POST /student/guide/requests/{id}/cancel` only when `requested` | same | **MATCH** |
| Wallet | 500 free at opening; **no top-up** for students | same copy; top-up UI removed | **MATCH** |
| Reviewer | star-rating + comment when completed | same | **MATCH** |
| Guide pricing | `guidance_fee_default` **not shown** (broadcast price is fixed) | removed from UI | **MATCH** |
| College picker | `?collegeId=` preselect via `useCollegeDetail` | same deep-link param → preselect | **MATCH** |
| Sponsored placement billing (§3.8c) | `CollegePhotoCard.goView` fires `useFireLead` → `POST /guide/leads/events`; the server bills the college's first daily view in the same tx (never affects the AARVETHU Score) | `CollegePhotoCard.go()` fires the same announce on card opens; `CollegeProfileScreen` fires it once per direct open (`source=profile_view`); card always renders the **Sponsored** label | **MATCH** |

## 11. Engagement

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Unread badge | `useUnread` `GET /api/notifications/unread`, poll only when WS down | `useUnread`-equivalent in Header, poll `realtimeHealthy()?false:15000` | **MATCH** |
| Realtime invalidation | `notif:*` → notifications(+unread); `chats:*` → chats | same topics + invalidation; best-effort native notification on `notif:*` | **MATCH + INTENTIONAL** (native notification is a platform capability) |
| Mark read | `POST /api/notifications/read-all` invalidates both keys | same | **MATCH** |

## 12. Intentional divergences (do not "fix")

1. **Credential storage** — HTTP-only cookies (web) vs native secure-store bearer.
2. **Compare export** — web PDF (jsPDF) vs RN `Share` (no new dependency per §3.12);
   the two export-only data rows (Startup/Career support) are present in both.
3. **Receipts / admission letter** — web jspdf view/download vs RN `Share` with the
   same text lines (no new dependency per §3.12).
4. **Open in Maps / GeoLocate / local notifications** — native OS capabilities.
5. **Popular-streams labels** — mobile uses the same `/colleges/categories` data;
   ordering/count come from the server on both.
6. **Mobile retains `transport:"mock"` as its default** until the Phase 2 gateway
   cutover (configure.js refusal rules: HTTPS URLs + Android `<pin-set>` + iOS
   `NSPinnedDomains` + bearer grant + attestation).
7. **Applies the same workflow to the guidelines "tap full text"** — a native alert
   replaces the web route navigation for in-app convenience (content identical).

## 13. Drift ledger (remaining, tracked)

| Item | Where | Status | Action |
|---|---|---|---|
| Guide auto-acquire not exercised in mock (request stays `requested`) | `mockTransport /student/guide-requests` | **KNOWN** sandbox limit | Acquire is a Go consultant flow |
| Legacy `/auth/otp/*` mock routes | `mockTransport` | **LEGACY** | Nothing calls them; removable when mock is deleted at cutover |
| `POST /student/guide/wallet/topup` mock route + the retired student hook | `mockTransport`, `features/student/hooks.ts` | **LEGACY** | Students can never top up (500 free only); the dead `useTopUpWallet` export was removed; the mock route remains until mock deletion at cutover |
| Mobile logout clears the device store but does not revoke the Go session row | `client/mobile/src/lib/auth.tsx` logout, `server/internal/domain/identity/handler.go` Logout | **KNOWN** follow-up (2026-10-21) | The app does not send the refresh token on logout; the orphaned session expires with the 30-day rolling TTL. Revoking on logout = app sends `refresh_token` to `POST /auth/logout` (add a bearer branch to the handler, same pattern as refresh) at a later cutover change |

Every change to either client must re-check the relevant row above and keep the
decision from flipping without a recorded user direction.