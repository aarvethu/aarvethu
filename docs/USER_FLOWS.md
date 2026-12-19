# User Flows

> **Last verified: 2026-12-06**

Role-by-role journeys of the AARVETHU platform. This is the **index** of the
behaviour: each row names the entry point, the frontend surface, the API, the
Go service and the database objects. Deep detail lives in
`docs/server-architecture.md` (§5 endpoint map), `docs/db-schema.md`,
`docs/client-web-architecture.md` (§6.1x deviations) and
`AARVETHU_USER_FLOW_GUIDE.md`.

## Status legend

| Label | Meaning |
|---|---|
| **VERIFIED** | Read in the source during this session, with a `file:line` citation |
| **DOCUMENTED** | Recorded in the dated repo docs at the cited section; not re-read in code here |
| **UNVERIFIED** | V4.0 target or intent; behaviour is not claimed |

## Roles (VERIFIED — `client/web/src/lib/roles.ts:8-23`)

| Role key | Label | Home route |
|---|---|---|
| `student` | Student | `/dashboard` |
| `guide` | Student Guide | `/guide/dashboard` |
| `college` | College Partner | `/college/dashboard` |
| `admin` | Super Admin | `/admin/dashboard` |
| `support` | Support / Admin | `/support/dashboard` |

The role key travels in the JWT, is set transaction-locally for RLS by the
middleware (`server/internal/router/router.go:111`,
`server/internal/platform/middleware/rls.go`). Login routing and the role gate
read the same map, so a role mismatch and a nav link cannot disagree.

## Anonymous visitor

| Flow | Entry | API | Service / repo | Tables | Permission | Status |
|---|---|---|---|---|---|---|
| Public college search | `/search` | `GET /api/colleges` | `catalog.Handler.Routes` (`router.go:146-149`) | `catalog.colleges` (public read) | public rate-limit class | DOCUMENTED |
| College profile | `/colleges/[id]` | `GET /api/colleges/{id}` | catalog service/repository | `catalog.colleges` + extension tables | public | DOCUMENTED |
| Legal documents | `/terms`, `/privacy`, `/refund-policy` | `GET /api/legal/terms?type=` | `system.Handler.Routes` (`router.go:174-176`) | `system.legal_documents` | public | VERIFIED (route mounted) |
| Landing guide capture | `/guides` (Ask a Guide) | `POST /api/landing/guide-request` | `guide` domain | `crm.guidance_requests` | public, strict/IP rate limit | DOCUMENTED (`server-architecture.md` §5.22) |
| Partner request intake | `/partner`, `/partner/founding100` | `POST /api/partner-requests` | `partnerreq.Handler` (`router.go:190-193`) | partner-request table (migration 080) | CSRF-exempt public, IP rate limit | VERIFIED (route mounted) |
| Notice bar + landing hero | `/` | `GET /api/landing/hero`, `GET /api/partners` | `partners.Handler` (`router.go:182-185`) | landing hero/partners | public read | VERIFIED (route mounted) |

## Student

| Flow | Entry | API | Service / repo | Tables | Permission | Status |
|---|---|---|---|---|---|---|
| Google sign-in | `/login` (Student view) | Vercel `POST /api/auth/google/mint` → Go `POST /auth/google/mint` | `identity.Service.MintGoogleSession` | `platform.users`, `platform.sessions`, `system.audit_log` | student-only; 403 for other roles | DOCUMENTED (§5.24) |
| Email-OTP registration | `/register` | `POST /auth/register` | `identity.Service` | `platform.users` | public, rate-limited | DOCUMENTED (§5.24) |
| Mobile verification | `/verify-mobile` | `POST /auth/student/mobile/verify` | `identity.Service` (`mobile_service.go`) | `platform.users.mobile_verified_at` | student session; dev-mock path exists | DOCUMENTED (§5.24) |
| Dashboard / saved / compare | `/dashboard` | `GET /api/student/*` | `student.Handler.Routes` (`router.go:196-199`) | saved/compare tables | role `student` + RLS | VERIFIED (role home + mount) |
| Search and filters | `/search` | `GET /api/colleges`, `GET /api/facets` | catalog | `catalog.colleges`, `catalog.courses` | public/search class | DOCUMENTED |
| Apply wizard | `/apply` | admissions routes (`/api/applications`, drafts) | `admissions.Handler.Routes` (`router.go:239-240`) | `admissions.applications`, `admissions.application_drafts`, `admissions.timeline` | student + one active application (`uq_apps_active`) | DOCUMENTED (§5.4) |
| Payment (mock gateway) | wizard payment step | admissions payment route | `admissions.PaymentService` (`router.go:234-236`) | `admissions.payments`, `admissions.refunds` | student owner; RLS | DOCUMENTED (§5.4) |
| KYC upload | student profile | `POST /api/student/kyc` | `student` KYC service | `student.kyc_documents` (migration 091) | student; 12 MB body cap (`router.go:116-119`) | VERIFIED (cap) / DOCUMENTED (flow) |
| Guidance (V4) | `/guides` | guide/CRM routes | `guide.Handler.Routes` (`router.go:227-228`) | `crm.guidance_requests` | student-free per V4 (§0.0) | DOCUMENTED |
| Notifications / chats | console | `/api/notifications`, `/api/chats` | `engagement.Handler.Routes` (`router.go:246-247`) | chatter + notification tables | authenticated + RLS | DOCUMENTED (`server-architecture.md` §5.6) |
| Realtime socket | console | `POST /api/ws/ticket` → `GET /api/ws?ticket=` | `realtime.Handler.Routes` (`router.go:141`) | per-topic RLS check | ticket auth, RLS-bypass route | VERIFIED (mount) / DOCUMENTED (§5.6a) |

## Student Guide (consultant)

| Flow | Entry | API | Service / repo | Tables | Permission | Status |
|---|---|---|---|---|---|---|
| Guide registration (email OTP) | `/guide-register` | email OTP (Vercel) + Go mint bridge | `identity` | `platform.users`, `platform.email_otps` | proof-only OTP token enforced server-side | DOCUMENTED (§5.24) |
| Console / concrete pages | `/guide/dashboard` | `/api/guide/*` | `guide.Handler.Routes` (`router.go:227-228`) | `crm.*` | role `guide` + RLS | VERIFIED (role home + mount) |
| Lead marketplace | console tabs | guide CRM routes | `guide.CRMService`, `guide` repository | `crm.*` | role `guide` | DOCUMENTED (§5.12) |
| Credits wallet top-up | wallet tab | billing/credits routes | `credits.Service`, mock gateway | credits ledger tables | role `guide`; mock `MOCK_TXN` | DOCUMENTED |
| Offers / verification | console tabs | `/api/guide/offers*`, KYC | `guide.OfferService`, `guide.KYCService` | offers + `guide.kyc_*` | role `guide`; 12 MB KYC body cap | VERIFIED (cap) / DOCUMENTED (flow) |

## College Partner

| Flow | Entry | API | Service / repo | Tables | Permission | Status |
|---|---|---|---|---|---|---|
| College login (institutional email) | `/login` (College tab) | email OTP; institutional-email policy | `identity` + `platform.collegeemail` | `platform.users` | free-mail blocked for college login | DOCUMENTED (§5.24) |
| Profile editor | `/college/dashboard?tab=profile` | `PATCH /api/college/{section}` | `catalog.PortalHandler.Routes` (`router.go:164-165`) | `catalog.colleges` + extension tables | role `college`; verified-email proof on email change | DOCUMENTED (§5.24) |
| Courses | courses tab | `/api/college/courses` | portal service | `catalog.courses`, `catalog.course_definitions` | role `college`; edit scope | DOCUMENTED (§5.26) |
| Applications review | applications tab | college portal routes | portal service/repository | `admissions.applications` | role `college`; own college only (RLS) | DOCUMENTED |
| Sponsor (paid placement) | sponsor tab | `/api/college/sponsor` | `sponsor.Service` (`router.go:210-217`) | `catalog.college_card_clicks`, sponsor tables | role `college`; mock gateway for top-up | DOCUMENTED (§5.14) |
| Growth tiers | growth tab | `/api/college/growth/unlock` | portal + `paymentGW` + credits (`router.go:220`) | `catalog.college_growth_unlocks` | role `college` | DOCUMENTED (§5.18) |
| Billing / invoices | billing tab | `/api/college/billing` | billing domain (`router.go:211-214`) | `catalog.college_invoices` | role `college` | VERIFIED (mount) / DOCUMENTED (§5.16) |

## Support

| Flow | Entry | API | Service / repo | Tables | Permission | Status |
|---|---|---|---|---|---|---|
| Tickets list / close | `/support/dashboard` | `/api/support` | `support.Handler.Routes` (`router.go:292-294`) | support ticket tables | role `support` | VERIFIED (role home + mount) |
| Queue operations | console | v4ops routes | `v4ops.Handler` (`router.go:298-300`) | V4 ops tables | role `support` | VERIFIED (mount) |
| Review moderation | support/admin panels | admin routes | `admin` + `support` | moderation tables | shared with admin | DOCUMENTED |

## Super Admin

| Flow | Entry | API | Service / repo | Tables | Permission | Status |
|---|---|---|---|---|---|---|
| College lifecycle | `/admin/dashboard` | `/api/admin/*` | `admin.Handler.Routes` (`router.go:252-287`) | `catalog.colleges` | role `admin`; super-admin gate | VERIFIED (role home + mount) |
| Incident console | incidents panel | incidents routes | `incidents.Handler` (`router.go:260-263`) | `system.incident_log` | role `admin` | VERIFIED (mount) |
| Site pages publish | site pages console | `/api/admin/site-pages/*` | `admin.sitepages` | `system.site_pages` | publish-only, super admin | DOCUMENTED |
| Course catalog | `/admin/dashboard?tab=courses` | `/api/admin/course-definitions` | `admin.course_definitions` | `catalog.course_definitions` | only writer of the vocabulary | DOCUMENTED (§5.26) |
| Audit log | audit panel | admin audit route | admin repository | `system.audit_log` (append-only) | super admin read | DOCUMENTED |

## Failure scenarios (applies to every row)

| Scenario | Behaviour | Status |
|---|---|---|
| No session | 401; the client attempts the single silent refresh, then redirects to `/login` | DOCUMENTED (`client-web-architecture.md` §6.1) |
| Wrong role | 403 with a role mismatch; `roleHome` sends the user to their own console | VERIFIED (`roles.ts`) |
| Portal unreachable | public payloads fall back to null; the build needs no API | VERIFIED (`Makefile:90-93`, `verify.yml:33-36`) |
| Rate limit exceeded | per-class 429 with the IP-derived bucket | DOCUMENTED (§3.9) |
| RLS denies a row | the query returns no row (not an error); a write is rejected by policy | DOCUMENTED (§3.4) |

## Regression tests per flow

Go API tests exist for `identity`, `guide`, `partners`, `sponsor`,
`partnerreq`, `student`, `catalog` and `admissions`
(`server/internal/domain/*/**_test.go`). Web unit tests under
`client/web/src/**/*.test.ts` are **not wired into any runner yet** (Batch 3).
