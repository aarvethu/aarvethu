# AARVETHU — Business Workflows & Platform Architecture

> **Document type:** Institutional overview.
> **Audience:** Colleges, partners, regulators, compliance — a non-code-readable
> narrative of what the platform does and how it is governed. Visual-first
> (Mermaid diagrams); engineering-grade references in §10.
> **Basis:** Verified against the product source and operating configuration on
> 2026-11-05 (AGENTS.md, domain code, database migrations, `docs/*`).

---

## 1. Platform overview

**AARVETHU is a college admissions marketplace** connecting three parties —
*colleges* (institutional partners), *students* (applicants), and *consultants*
("guides") — all governed by a staff of *admins* and *support*.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph Parties["Who is on the platform"]
        direction LR
        S["Students<br/>search · compare · apply · ask a guide"]:::gre
        C["Colleges<br/>profiles · courses · applications · billing"]:::blu
        G["Guides (consultants)<br/>lead marketplace · enrolled students"]:::ora
        W["Admin + Support<br/>governance · verification · incidents"]:::navy
    end
    Parties --> HUB["AARVETHU platform<br/>one database · role-scoped access · trust in the middle"]
    classDef gre fill:#D3F1E3,stroke:#0F7A52,color:#0F1B3D;
    classDef blu fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
    classDef ora fill:#FFE2CF,stroke:#FF6600,color:#0F1B3D;
    classDef navy fill:#D3E0EE,stroke:#0B1F4B,color:#0F1B3D;
```

Structural facts:

- **Marketplace, not a closed SaaS** — colleges are partners with public
  profiles and applicant pipelines; the platform orchestrates trust
  (identity, verification, payments-as-credits).
- **One database, seven logical schemas** — platform (accounts/sessions/audit/
  incidents), catalog (colleges/courses/fees), student, admissions,
  engagement (chats/tickets), system (legal docs, configuration, growth tiers)
  and a consultant CRM (leads). **Row-level security** keeps one tenant's
  records invisible to every other.
- **Payments are simulated by design** — the admissions "payment" step is fully
  functional end-to-end but runs on an internal **mock gateway** (`MOCK_TXN`,
  ~0.9 s, no real money; Razorpay disabled). Documented, deliberate.
- **One identity method per role**, all enforced server-side — never by the UI.

| Role | Signs in with | Where | Access |
|---|---|---|---|
| Student | Google (web GIS / mobile native) | Public site / app | Applications, shortlists, guidance, profile |
| Guide | Email + one-time code | Web | Lead marketplace, wallet, enrolled students |
| College | Institutional-email + OTP | `/college/dashboard` | Own profile, courses, applications, billing, sponsorship |
| Admin | Email + OTP **only, no password** | `/superadmin` (noindex) | Everything: colleges, users, legal, growth, incidents |
| Support | Email + OTP **only, no password** | `/supportadmin` (noindex) | Tickets/college data read-mostly; publish is admin-only |

---

## 2. High-level architecture

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart TB
    U1["Students & guides<br/>web browser / mobile app"]:::cli
    U2["Colleges & staff<br/>web browser"]:::cli
    V["Vercel — global edge (web)<br/>public pages · consoles · identity helpers<br/>email OTPs generated/mailed · Google credential checked"]:::ver
    G["Go API — Render, Singapore<br/>the single source of truth<br/>sessions · credits · admissions · guidance · sponsorship ·<br/>legal docs · incidents · rate limits · row-level security"]:::api
    N[("Neon Postgres — Mumbai<br/>scale-to-zero · RLS")]:::dat
    K[("Aiven Valkey — Mumbai<br/>OTP · limits · live state")]:::dat
    R2[("Cloudflare R2 — global<br/>object storage")]:::dat
    FB["Firebase Phone Auth"]:::ext
    GM["Google OAuth / GIS"]:::ext
    GT["Gmail SMTP"]:::ext

    U1 --> V
    U2 --> V
    V -->|"HMAC-signed internal bridge"| G
    G --> N & K & R2
    V --- FB & GM & GT
    classDef cli fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
    classDef ver fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
    classDef api fill:#0B1F4B,stroke:#0B1F4B,color:#FFFFFF;
    classDef dat fill:#D3F1E3,stroke:#0F7A52,color:#0F1B3D;
    classDef ext fill:#FFE2CF,stroke:#FF6600,color:#0F1B3D;
```

- **Regions:** API in **Singapore**; database + fast store in **Mumbai
  (ap-south-1)** — user data stays in-region for India; web edge is global.
- **Realtime:** live chat/notifications ride a WebSocket with a polling
  fallback, so updates arrive instantly when possible and still work on weak
  networks.
- **Security boundary:** the web layer can only *prove* mailbox/Google
  ownership; it can never mint a session, credit or permission on its own.

---

## 3. Role mechanics

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    G1["Google sign-in"] --> G2{"Link exists?"}
    G2 -- No --> G3["Auto-provision<br/>+ 500 credits · welcome wallet"]
    G2 -- Yes --> G4["Welcome back"]
    G3 --> G5{"Mobile proven?<br/>Firebase SMS"}
    G4 --> G5
    G5 -- "No → 428" --> G6["Verify-mobile gate"]
    G6 --> G7["Unlocked"]
    G5 -- Yes --> G7
```

- **Students — Google.** First sign-in creates the platform account (already
  mobile-proven for students who registered on `/register`, where the phone is
  proven by SMS before the account exists). Otherwise the **mobile gate** locks
  gated actions until a Firebase phone-SMS code is verified (HTTP **428**).
- **Guides & colleges — email + OTP.** No passwords. College identities must
  use **institutional email domains** (free-mail providers are refused for
  login/official email; existing colleges grandfathered) so a college account
  can't be claimed from a personal Gmail address.
- **Admins & support — email + OTP on private portals.** No passwords anywhere;
  `/superadmin` + `/supportadmin` are unlinked/noindex and reject cross-portal
  role mismatches.
- **Permissions are enforced by the database.** Row-level security scopes every
  record; identity crosses boundaries only as opaque codes (`ARV-STU-…`), never
  raw database keys.

---

## 4. Admission flow (student journey)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    R1["1 · Register<br/>name + Google email + mobile<br/><i>mobile proven by SMS before account exists</i>"]:::stp
    R2["2 · Sign in with Google<br/><i>account provisioned (if new) + 500 credits</i>"]:::stp
    R3{"3 · Mobile already verified?"}:::dec
    R4["Verify-mobile<br/>phone SMS code (Firebase)"]:::stp
    R5["4 · Search & compare<br/><i>course/degree/branch filters · saved shortlists</i>"]:::stp
    R6{"Sponsored placement?"}:::dec
    R7["Always labelled 'Sponsored'<br/><i>never affects the AARVETHU Score</i>"]:::stp
    R8["5 · Apply<br/><i>profile + documents (optional KYC)</i>"]:::stp
    R9["6 · Pay application fee<br/>internal mock gateway · ~0.9 s · MOCK_TXN<br/><b>no real money · Razorpay disabled</b>"]:::pay
    R10["7 · Track<br/>submitted → under review →<br/>shortlisted · correction required · rejected"]:::stp

    R1 --> R2 --> R3
    R3 -- No → 428 --> R4 --> R5
    R3 -- Yes --> R5
    R5 --> R6 --> R7 --> R8
    R6 -- No --> R8
    R8 --> R9 --> R10
    classDef stp fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
    classDef dec fill:#FFEDB0,stroke:#DFC879,color:#0F1B3D;
    classDef pay fill:#FFE2CF,stroke:#E05500,color:#0F1B3D;
```

Colleges receive every application in their console, request corrections and
shortlist/admit. The **application fee a student pays equals the college's
listed admission fee**, and **100% of it is credited to the college** (₹0
platform take).

---

## 5. Payment & credits model

All money movement is a **sandbox ledger of internal credits** — no real money
is ever collected.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart TB
    subgraph Ledger["AARVETHU Credits — append-only ledger with holds"]
        A["Student<br/>500 free at opening · never tops up"]:::stu
        B["Guide (consultant)<br/>top-up via mock gateway (MOCK_TXN · no money)"]:::gui
        C["College<br/>top-up for sponsorship"]:::col
        D["Application fee<br/>= college listed admission_fee"]:::col
        A -->|"guidance request escrows 100"| HOLD[["escrow hold"]]
        B -->|"acquire 100 · reveal 100"| HOLD
        HOLD -->|"completion"| PAY["payout to guide"]
        HOLD -->|"cancellation"| REF["refund to student"]
        C -->|"1 credit per first click / day<br/>auto-pause at zero balance"| SP["sponsored placement"]
        D -->|"credited 100%"| COL["college earnings<br/>(₹0 platform take)"]
    end
    classDef stu fill:#D3F1E3,stroke:#0F7A52,color:#0F1B3D;
    classDef gui fill:#FFE2CF,stroke:#E05500,color:#0F1B3D;
    classDef col fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
```

- **Credits accounting is single-ledger and append-only.** Holds, refunds and
  captures are atomic entries — escrow is never a loose pile.
- **Invoices:** every college top-up produces a per-top-up invoice
  (`ARV-INV-YYYY-NNNNNN`, sandbox ₹0 tax), plus a credits ledger, earnings and
  a weekly payout line on the college Billing tab.
- **No real gateway exists in the active code** — the mock is the only payment
  path (documented incident-grade note: all Razorpay references are comments or
  disabled code).

---

## 6. Consultant / guidance flow

A **broadcast lead marketplace** with escrowed credits — the student submits
one guide-agnostic request and the first consultant to claim it wins.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    P1["Student posts one guide-agnostic request"]:::stu
    P2["Escrow · hold 100 credits<br/><i>held, not spent</i>"]:::hold
    P3["Lead advertised open · no contact shown"]:::lead
    P4{"First consultant acquires for 100?"}:::dec
    P5["Assigned + enrolment created"]:::gui
    P6["Phone reveal · +100 (once per lead)"]:::gui
    P7{"Completed?"}:::dec
    P8["Held 100 → payout to guide"]:::pay
    P9["Cancelled → held 100 → refund student"]:::ref
    P10["Guide writes a real review (DB row, not mocked)"]:::gui

    P1 --> P2 --> P3 --> P4
    P4 -- "no · stays open" --> P3
    P4 -- "yes · atomic (row lock)" --> P5 --> P6 --> P7
    P7 -- yes --> P8
    P7 -- no / cancel --> P9
    P5 --> P10
    classDef stu fill:#D3F1E3,stroke:#0F7A52,color:#0F1B3D;
    classDef hold fill:#FFEDB0,stroke:#DFC879,color:#0F1B3D;
    classDef lead fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
    classDef dec fill:#FFE2CF,stroke:#E05500,color:#0F1B3D;
    classDef gui fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
    classDef pay fill:#D3F1E3,stroke:#0F7A52,color:#0F1B3D;
    classDef ref fill:#FFD6DC,stroke:#E11D48,color:#0F1B3D;
```

- **Landing-page "Ask a Guide":** a visitor can leave a request before joining —
  it becomes a real open lead (₹0 fee, no wallet yet) and is bound to the
  visitor's account automatically when they register/login with that mobile.
  Acquisition still costs 100 credits; completion pays out only what was held.
- **Escrow economics stay in code:** cancel/complete skip refund/capture when
  nothing was held (fee-0 leads) — the ledger can never move money it doesn't
  hold.

---

## 7. Legal & trust

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph Docs["Six versioned public documents — each URL, each versioned, never edited in place"]
        direction LR
        d1["/terms<br/>Terms"]:::doc
        d2["/refund-policy<br/>Refund"]:::doc
        d3["/privacy<br/>DPDP §5 notice"]:::doc
        d4["/fees<br/>Fee schedule"]:::doc
        d5["/support-sla<br/>Service levels"]:::doc
        d6["/contact<br/>Contact + escalation"]:::doc
    end
    subgraph Trust["Supporting trust machinery"]
        direction LR
        t1["incident_log<br/>ERR-XXXXXXXX · 90-day retention<br/>monthly archive → R2"]:::tr
        t2["Rate limiting<br/>public · strict · internal classes"]:::tr
        t3["Audit log<br/>append-only · nightly 7-day prune"]:::tr
        t4["company.ts single source<br/>address/phones/mailboxes can't drift"]:::tr
    end
    Docs ~~~ Trust
    classDef doc fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D;
    classDef tr fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
```

- **Every section deep-linkable** (`/privacy#your-rights`); admins edit content
  through the Super-Admin "Site Pages" console with sanitize-then-publish;
  republishing creates a new version — a payment consent snapshot records which
  versions were current at consent time.
- **Contact & escalation:** `/contact` names the operator, registered office,
  refund mailbox, the **Grievance Officer** (2-working-day ack / 30-day
  resolution) and the statutory escalation ladder (Internal → DPDP Board →
  National Consumer Helpline → DoCA).
- **Incidents are recorded, not papered over.** Server errors surface a stable
  `ERR-XXXXXXXX` reference to the user, stored append-only with 90-day
  retention and monthly R2 archival; client crashes report once per
  fingerprint.
- **Blast-radius control:** public reads (catalog/legal) get hardened limits,
  other `/api` calls get strict per-user → per-device → per-IP budgets with
  per-IP ceilings, and internal health probes are never limited.

---

## 8. Data residency & security

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    B["Browser / app"] --> V["Vercel — global edge"] --> R["Render — Singapore"]
    R --> N[("Neon Postgres — Mumbai ap-south-1")]:::res
    R --> K[("Aiven Valkey — Mumbai ap-south-1<br/>TLS")]:::res
    R --> Z[("Cloudflare R2 — global<br/>server-signed uploads")]:::res
    V --> E["Gmail SMTP"]:::res
    V --> G["Google · Firebase"]:::res
    classDef res fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
```

| Asset | Where it runs | Note |
|---|---|---|
| PostgreSQL | AWS **ap-south-1** (Mumbai), scale-to-zero | RLS enforced per tenant |
| Valkey (OTP · limits · live state) | AWS **ap-south-1**, Aiven, TLS | Same region as DB |
| Go API | **Singapore** (Render) | Pairs with Mumbai DB for latency |
| Object storage | Cloudflare **R2** (global) | Server-signed upload URLs — browser never sees keys |
| Web | Vercel edge | Route handlers own the OTP/Google credential relay |

Security posture:

- **Row-level security is FORCED** — even a buggy app cannot read across
  tenants. FORCE is lifted only around dev seed files by an offline tool.
- **Secrets never ship to the browser** — browser config is limited to
  `NEXT_PUBLIC_*`; credentials live in infrastructure secrets/gitignored env
  files only. **Any recovered credential must be rotated before production.**
- **Sessions** are JWT cookies (web) or bearer tokens (mobile) minted by the
  Go API.
- **Recorded exception:** the OTP dev-mock `123456` (mobile-number gate) is
  accepted in all environments while `OTP_MOCK_ENABLED` defaults to on — a
  documented, user-directed deviation scoped to that gate only, never to the
  database, cache or storage.

---

## 9. Integration directory for institutions

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph College["What a college consumes"]
        C1["Public profile — browsed, edited in console"]:::co
        C2["Applications — grids + detail dialogs"]:::co
        C3["Courses — pick from platform course definitions<br/>(degree + branch + shortform)"]:::co
        C4["Billing — invoices · ledger · earnings · payouts"]:::co
        C5["Sponsorship — top-up · labelled · auto-pause"]:::co
        C6["Support — mailboxes · Grievance Officer · tickets"]:::co
    end
    subgraph Open["Public machine-readable surfaces"]
        O1["Catalog search + degree/branch filters"]:::op
        O2["Legal documents /terms?type=… · partners · hero · growth tiers · profile schema"]:::op
    end
    classDef co fill:#DDE8FF,stroke:#0052CC,color:#0F1B3D;
    classDef op fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
```

| What | How a college consumes it |
|---|---|
| Public profile | Browser on the college's public page; edit in console |
| Applications | Console grids (3-up ≥1280 px / 4-up ≥1536 px) + per-student detail dialogs |
| Courses | Platform-defined course definitions — colleges **pick**, never free-form |
| Billing | Per-top-up invoices (`ARV-INV-…`), credits ledger, fee earnings, payouts |
| Sponsorship | Top up credits; "Sponsored" label; 1-credit first-click-per-day billing |
| Support | `/contact` mailboxes, Grievance Officer, escalation; Support tab for tickets |
| Identity | Students sign in with Google; college staff use institutional-email OTP. No API-key/SSO flow for colleges today |

---

## 10. Where the details live

| Topic | Reference |
|---|---|
| API behaviour, rate limiting, incidents | `docs/server-architecture.md` |
| Database schema, RLS, audit rules | `docs/db-schema.md` |
| Web client architecture + editorial system | `docs/client-web-architecture.md` |
| Mobile app boundary & parity | `docs/mobile-architecture.md`, `docs/mobile-parity.md` |
| Deploy / run / backup runbook | `docs/DEPLOYMENT.md` |
| Cost & dependency inventory | `TECH_STACK_AND_COST_ANALYSIS.md` |
| Design tokens & component specs | `DESIGN_SYSTEM_SPEC.md` |