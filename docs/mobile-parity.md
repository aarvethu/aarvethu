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
(ALIGN vs INTENTIONAL) so an intentional divergence (Google login, native Maps
autofill, local notifications) is never "fixed" back into a bug.

## 1. Shell & navigation

| Web | Mobile | Verdict |
|---|---|---|
| `STUDENT_BOTTOM_TABS` (Home/Search/Compare/Applications/Profile) + drawer (Cutoff/Saved/Guidelines/Logout) | `StudentTabs` (same 5) + `StudentDrawer` (CutoffPredictor/SavedColleges/Guides/Guidelines/Notifications/Chats) + `linking.ts` | **MATCH** — intentional mirror |
| Profile tab default route `target: '/profile?tab=personal'` | `Profile` tab reads `route.params.tab` (default `personal`) | **MATCH** |
| `/verify-mobile` 428 gate | `VerifyMobileStack` on `user.needs_mobile_verification`; mid-session 428 broadcast → gate (request.ts) | **MATCH** |

## 2. Auth

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Student login | Google GIS (Continue with Google, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`) | Email → OTP (login/OTP lifecycle on Vercel, HMAC mint on Go) | **INTENTIONAL** (Option A, user-directed 2026-10-12) — do **not** add GIS to RN. See `client/mobile/src/features/student/auth-screens.tsx` header comment. |
| Guide/College login | Email → OTP (same routes) | n/a — app is student-only | **INTENTIONAL** |
| Session | Cookie `aarvethu_at/rt/csrf` + `POST /auth/refresh` single-flight | Bearer `access_token`/`refresh_token` in native secure store + `gatewayTransport.refreshOnce()` | **INTENTIONAL** (different credential store) |
| Blur-validate email | `lib/email.ts` `isEmailShape/emailError` | Shared `lib/email.ts` (mirrored, same copy) on LoginScreen | **MATCH** |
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
| Facets | `GET /api/colleges/facets` → `{facets:{ownership,course_level,degree,branch,states}}` | `useSearchFacets` same shape; mock serves it | **MATCH** |
| Popular streams | `useCollegeCategories` (category + slug + count) | `useCollegeCategories` same shape; mock serves it | **MATCH** |
| Ownership DB mapping | `ownershipDbValue` (Deemed University→Deemed, Autonomous→Autonomous College) | Same in `lib/admissions-constants.ts` | **MATCH** |
| Sort values | `relevance|rating|fees_low|fees_high|placement|score` | `FilterSheet` chip set same values | **MATCH** |

## 5. Profile

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Completion stat | `profileCompletionPct` (5 checks: dob, address, tenth, twelfth, preferred course · 20% each) | `lib/profile-completion.ts` identical | **MATCH** |
| Sections save | `PATCH /api/student/profile/{personal|academic|preferences}` | `useSaveProfile(section)` same routes | **MATCH** |
| Preferred college course | stored value = derived course name | `college_id` + `course` selects read college detail courses | **MATCH** |

## 6. Post-login core loop (dashboard / applications / apply)

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Dashboard stats | active = !confirmed/rejected; offers = offer\|confirmed; savedCount; completion% | `DashboardScreen` same definitions | **MATCH** |
| Recommended | `{limit:3, sort:'rating'}` | same | **MATCH** |
| Journey checklist | 5-step profile-completion ring with deep links | `GET STARTED` checklist with the 5 same checks + deep links | **MATCH** |
| Application tabs/counts | `APP_TABS` + `STATUS_GROUP`, real counts, `?tab=` deep link | `lib/admissions-constants.ts` + tab counts + `?tab=` | **MATCH** |
| Sorting | `latest|oldest|az` | same | **MATCH** |
| `?focus=` | scroll-into-view + ring highlight | scrollToIndex + highlight | **MATCH** |
| `?pay=1` auto-pay | auto-open application-fee step | auto-run mock-gateway application fee once | **MATCH** (fee step is one action on mobile) |
| Apply fee model | `clamp(application_fee, 0..750) + ₹250 platform` | `ApplyWizardScreen` same model | **MATCH** |
| Apply consent | terms + refund version snapshot | recorded in the create payload (`terms_version`/`refund_version`) | **MATCH** |
| Apply prefill | from `useStudentProfile` (tenth/twelfth) | same | **MATCH** |

## 7. Compare / College profile

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Compare source | per-id `['college', id]` detail fetch (useQueries) | same | **MATCH** |
| Compare rows | 12 rows incl. score bar (≥90 green else blue), NAAC, placement %, packages, hostel | `DISPLAY_ROWS` same 12 | **MATCH** |
| Export | `downloadPDF` | `Share.share` text report (native equivalent — no PDF dep) | **INTENTIONAL** |
| Picker | search-first + Saved / like-first-choice / Popular | search-first + same sections | **MATCH** |
| College profile | many tabs + **Sponsored** label + score factors + UUID media | tabs incl. fees/placements/hostel + Sponsored badge + score bar + Open in Maps | **MATCH + INTENTIONAL** (Maps autofill is a native advantage) |

## 8. Cutoff predictor

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Parsing | `parseThreshold` + `isScoreBased` | Ported verbatim; rank text → `unclear`, never invented | **MATCH** |
| Prefill | from `academic.marks` | same | **MATCH** |
| Labels | every verdict "indicative" | same | **MATCH** |
| `merit_criteria` | shown alongside published text | shown | **MATCH** |

## 9. Guidelines / legal

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Docs | 5 published docs (`/privacy`, `/fees`, `/support-sla`, `/terms`, `/refund-policy`) + versions | GuidelinesScreen renders all 5 + version | **MATCH** |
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

## 11. Engagement

| Contract | Web | Mobile | Verdict |
|---|---|---|---|
| Unread badge | `useUnread` `GET /api/notifications/unread`, poll only when WS down | `useUnread`-equivalent in Header, poll `realtimeHealthy()?false:15000` | **MATCH** |
| Realtime invalidation | `notif:*` → notifications(+unread); `chats:*` → chats | same topics + invalidation; best-effort native notification on `notif:*` | **MATCH + INTENTIONAL** (native notification is a platform capability) |
| Mark read | `POST /api/notifications/read-all` invalidates both keys | same | **MATCH** |

## 12. Intentional divergences (do not "fix")

1. **Google-only web login** — mobile is email+OTP student-only (Option A).
2. **Credential storage** — HTTP-only cookies (web) vs native secure-store bearer.
3. **Compare export** — web PDF (jsPDF) vs RN `Share` (no new dependency per §3.12).
4. **Open in Maps / GeoLocate / local notifications** — native OS capabilities.
5. **Popular-streams labels** — mobile uses the same `/colleges/categories` data;
   ordering/count come from the server on both.
6. **Mobile retains `transport:"mock"` as its default** until the Phase 2 gateway
   cutover (configure.js refusal rules: HTTPS URLs + Android `<pin-set>` + iOS
   `NSPinnedDomains` + bearer grant + attestation).

## 13. Drift ledger (remaining, tracked)

| Item | Where | Status | Action |
|---|---|---|---|
| Mock `student_preferences.placement` write is dropped by Go (no such field) | `ProfileScreen` preferences payload | **KNOWN** — server-side DTO authoritative | Leave; harmless tolerated key |
| Guide auto-acquire not exercised in mock (request stays `requested`) | `mockTransport /student/guide-requests` | **KNOWN** sandbox limit | Acquire is a Go consultant flow |
| Legacy `/auth/otp/*` mock routes | `mockTransport` lines 11–12 | **LEGACY** | Nothing calls them; removable when mock is deleted at cutover |

Every change to either client must re-check the relevant row above and keep the
decision from flipping without a recorded user direction.