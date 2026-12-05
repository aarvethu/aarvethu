# AARVETHU — Tech Stack & 1-Year Cost Analysis

> **Document type:** Engineering / finance reference report.
> **Audience:** Engineering lead, finance / procurement, CTO.
> **Scope:** Complete inventory of dependencies, third-party services and cloud
> platforms, plus a 1-year baseline cost estimate (Oct 2026 – Oct 2027) for a
> **~10-institution profile catalog with no active transaction volume**.
> **Headline:** **$0/yr committed baseline** — every tier used at rest is a free
> tier; nothing used, nothing costs.
> **Basis:** Verified against the repo source on 2026-11-05 (lockfiles,
> `render.yaml`, `docker-compose.yml`, `docs/DEPLOYMENT.md`, `AGENTS.md`).
> Monetary figures are **list-price estimates, not quotes** — re-validate on the
> live dashboards before committing to budget (§10).

---

## 1. Executive summary

Four surfaces, one monorepo:

| Surface | Tech | Host | Role | Runs on |
|---|---|---|---|---|
| `server/` | Go 1.22 + chi + pgx/v5 + valkey-go | Render (Docker) | The single API — auth, catalog, admissions, credits, guidance, sponsorship, billing, incidents, legal | **Free tier** (or Starter $7/mo) |
| `client/web/` | Next.js 14 App Router (React 18) + TanStack Query v5 + Tailwind 3.4 | Vercel | Shipped web client — public pages + all consoles | **Hobby (free)** |
| `client/mobile/` | React Native **0.76.9** (Kotlin + Swift native modules) | App stores, CI-only builds | Student mobile app | Not hosted |
| `client/updatedwebui/` | TanStack Start + Vite + Lovable | — *(reference only)* | Editorial prototype; never shipped | **No runtime cost** |

### The $0 baseline at a glance

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    Z["AARVETHU — idle baseline<br/><b>~10 college profiles, zero transactions</b>"] --> A["Render Web Service<br/><b>Free tier</b> · $0"]
    Z --> B["Aiven Valkey 8<br/><b>free-1-1</b> · $0"]
    Z --> C["Neon Postgres 16<br/><b>Free, scale-to-zero</b> · $0"]
    Z --> D["Vercel<br/><b>Hobby</b> · $0"]
    Z --> E["Cloudflare R2<br/><b>free 10 GB</b> · $0"]
    Z --> F["Firebase + Google + Gmail<br/><b>free tiers</b> · $0 at zero usage"]
    Z -.->|"only when traffic grows"| P("Paid upgrades<br/>≈ $84–$912/yr · see §9")
```

**Cost headline (~10 institutions, no transactions):** the committed baseline is
**$0/yr** — every component sits on a free tier and "nothing used, nothing
costs". The paid tiers only appear when you need 24/7 *always-on* apps (no cold
start), higher storage/compute, or team collaboration:

| Remove "free-tier assumptions" → | Annual |
|---|---|
| Render **Starter** (always-on, replaces free) | $84 |
| Aiven Valkey **free-1-1** stays → or **Business** if more memory | $0 → $360 |
| Neon **Free** stays → or **Launch** if >0.5 GB / always-awake | $0 → $228 |
| Vercel **Hobby** stays → or **Pro** for team seats | $0 → $240 |
| Firebase Phone Auth (Blaze) — $0 while no students verify | $0* |
| Domain/DNS — not yet provisioned | +$10–20 one-time |

So the honest planning band is **$0/yr (free tiers) → ≤ ~$444/yr** keeping the
two most likely paid upgrades (Render Starter + Aiven Business), or
**~$912/yr worst case** with Vercel Pro + Neon Launch on top — all excluding
usage-based items (§9).

**Two cross-cutting facts every stakeholder should know:**
1. **All payments are mocked.** The Razorpay gateway is disabled by design; the
   internal mock gateway (`MOCK_TXN`, 900 ms) is the only payment path. No real
   money is ever collected. Documented, deliberate.
2. **The recovered `.env` files contain real production-looking credentials**
   (Neon DSN, Valkey password, R2 keys, SMTP password, JWT secret). They are
   gitignored and never committed, but they must be **rotated and re-sealed**
   before any production use (§10).

---

## 2. System architecture (cloud topology)

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#DDE8FF','primaryTextColor':'#0A2A6B','primaryBorderColor':'#0052CC','lineColor':'#94A3B8','secondaryColor':'#FBF8F1','tertiaryColor':'#D3F1E3','fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart TB
    Browser(["Browser / Mobile app"]) --> web

    subgraph Web["Vercel · Hobby (free) · global edge"]
        web["client/web — Next.js 14 App Router<br/>ISR public pages · consoles<br/>login / verify-mobile / register / superadmin / supportadmin"]
        edge["Auth route handlers (Vercel-owned)<br/>OTP generate·mail·verify · Google ID-token check<br/>Gmail SMTP · lib/otp → Valkey · Firebase JS"]
    end

    subgraph API["Render · Singapore · FREE tier (spins down when idle)"]
        go["Go 1.22 · chi — the single source of truth<br/>sessions · credits · catalog · admissions · guidance<br/>sponsor · billing · incidents · legal · partner intake"]
        ws["/api/ws WebSocket + polling fallback"]
    end

    subgraph Data["Data layer · Mumbai (AWS ap-south-1)"]
        pg[("Neon Postgres 16 · scale-to-zero<br/>7 schemas · RLS FORCE")]
        kv[("Aiven Valkey 8 · free-1-1<br/>OTP · rate limits · CSRF · realtime pub/sub")]
        r2[("Cloudflare R2 · free 10 GB<br/>college media · incident archive")]
    end

    Web -->|"/api/* rewrite"| API
    edge -->|"HMAC-signed bridge"| go
    API --> pg & kv & r2
    ws --> kv
    Google["Google OAuth / GIS"] --- edge
    Firebase["Firebase Phone Auth"] --- edge
    Gmail["Gmail SMTP (Nodemailer)"] --- edge
```

- The Vercel layer only *proves* email/Google ownership; **every session, credit,
  entitlement and decision is made in Go** and enforced by Postgres RLS.
- **Realtime:** `/api/ws` (WebSocket over Valkey pub/sub) with a polling
  fallback on the client.
- **Migrations are manual only** — no `preDeployCommand`; the Docker image
  ships only `/bin/server` (no migrate binary). Run `go run ./cmd/migrate/`
  from a developer machine (AGENTS §3.10).
- **Local dev mirrors this** exactly via Docker Compose (`aarvethu-dev`):
  `postgres:16-alpine` · `valkey/valkey:8-alpine` (appendonly) ·
  `minio/minio:latest` + one-shot `minio-init` bucket creator
  (`aarvethu-documents`).

### 2.1 End-to-end request flows

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
sequenceDiagram
    autonumber
    participant B as Browser
    participant V as Vercel (route handler)
    participant G as Go API (Singapore)
    participant D as Neon / Valkey

    Note over B,G: Guide / College — email OTP login
    B->>V: POST /api/auth/email/otp/request {email, role}
    V->>D: rate-limit (hashed email) + store OTP (Valkey)
    V-->>B: 200 "sent"
    V->>B: email sent — 6-digit code (Gmail SMTP)
    B->>V: POST /api/auth/email/otp/verify {email, role, code}
    V->>V: prove mailbox → build HMAC proof
    V->>G: POST /auth/email/otp/mint (HMAC-signed body)
    G->>D: session + audit + cookie set
    G-->>B: aarvethu_at / rt / csrf + user

    Note over B,G: Student — Google GIS login
    B->>V: POST /api/auth/google/mint (ID token)
    V->>V: verify RS256 vs Google JWKS + aud
    V->>G: POST /auth/google/mint (HMAC)
    G->>G: student-only check, auto-provision + 500 credits
    G-->>B: session + 428 gate (mobile_verified_at?) ...

    Note over B,G: Public reads (never hard-rate-limited)
    B->>G: GET /colleges/*  (ISR-served, revalidate 60)
    G->>D: SELECT under RLS
    G-->>B: JSON
```

> The 428 gate: until `mobile_verified_at` is set (Firebase Phone Auth on
> `/verify-mobile`), gated student routes return **428** and the client routes
> the student to mobile verification. Staff (admin/support) never use the
> public login — only the unlinked `/superadmin` + `/supportadmin` OTP portals.

---

## 3. Frontend stack

### 3.1 Shipped web client (`client/web/`)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph Core["Core"]
        next["Next.js 14.2.35<br/>App Router + React 18.3.1"]
        q["TanStack Query v5.102.8<br/>single mutation path"]
        tw["Tailwind 3.4.19<br/>ed.\* · lumina · growthTier"]
    end
    subgraph Identity["Identity on Vercel"]
        gis["Google GIS<br/>components/google-student-auth"]
        jose["jose 6.2.12<br/>JWKS verify"]
        mail["Nodemailer 8.0.11<br/>Gmail SMTP OTP"]
        valkey["ioredis 5.11.1 → Valkey<br/>lib/otp/valkey-store (atomic Lua)"]
        fb["firebase 13.1.0<br/>Phone Auth reCAPTCHA"]
        pg["pg 8.23.1<br/>OTP-store DB fallback"]
    end
    subgraph Assets["Media & documents"]
        sharp["sharp 0.35.4 · Resize"]
        xlsx["xlsx 0.18.5 · Export"]
        pdf["jspdf 2.5.2 · PDF"]
        mot["framer-motion 11.18.2"]
    end
    Core --- Identity --- Assets
```

- Icons: in-repo flat glyphs (`components/ui/icons.tsx`, 24×24, stroke 2) +
  `react-icons` 5.7.0 (FA5) category marks.
- Lint/typecheck: `eslint` 8 + `eslint-config-next` 14.2.15 (exact) +
  `typescript` 5.9.3. **Clerk fully removed** (no `@clerk/nextjs`, no
  `middleware.ts`).

### 3.2 Mobile app (`client/mobile/`)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    rn["React Native 0.76.9<br/>New Architecture on"] --> nav["@react-navigation 7<br/>native-stack · tabs · drawer"]
    rn --> fbauth["@react-native-firebase/auth 22.4.0<br/>Phone Auth"]
    rn --> q2["TanStack Query v5"]
    rn --> native["Native modules (in-repo)<br/>GoogleAuth · Location · Notifications<br/>Network · SecureStore · Device ·<br/>Integrity · Permissions · Picker"]
    native --> kotlin["Kotlin ×13 (Android)"]
    native --> swift["Swift ×9 (iOS)"]
```

- Built **CI-only** (`.github/workflows/mobile-ci.yml`): debug APK, release APK
  + AAB. No axios/async-storage — native Keystore/Keychain + `fetch`.

### 3.3 Editorial reference prototype (`client/updatedwebui/`)

TanStack Start + Vite 8 + React 19 + Tailwind **v4** + Radix (~27 pkgs) +
Lovable. **Reference only, never shipped, excluded from all cost.** Its
`src/views/**` + `@/compat/next-*` structure never appears in the shipped client.

---

## 4. Backend stack (`server/`)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart TD
    R["Go 1.22 · single binary"] --> ch["chi v5.0.12 — router + middleware"]
    ch --> mx["10-layer middleware chain (in order)"]
    mx --> rec[1 Recover] --> req[2 RequestID] --> log[3 Logger] --> cors[4 CORS] --> csrf[5 CSRF] --> auth[6 Auth] --> rl[7 RateLimit] --> rls[8 RLS] --> sh[9 SecurityHeaders] --> bl[10 BodyLimit 10 MiB]
    ch --> dom[15 domain packages]
    dom --> d1[admissions] & d2[billing] & d3[catalog] & d4[credits] & d5[guide] & d6[identity] & d7[trustscore] & d8[sponsor] & d9[student] & d10[system] & d11[incidents] & d12[partnerreq] & d13[engagement] & d14[configschema] & d15[partners]
    ch --> infra[integration]
    infra --> pay["integration/payment · mock gateway<br/>900 ms · MOCK_TXN · Razorpay disabled"]
    infra --> r2i["integration/r2 · Cloudflare R2"]
    ch --> plat[platform ×12 · config · db · middleware · incident · realtime · emailverify · htmlsanitize · collegeemail]
```

Key dependencies (all verified in `go.mod`):

| Module | Version | Role |
|---|---|---|
| `go-chi/chi/v5` | v5.0.12 | HTTP router + middleware |
| `jackc/pgx/v5` | v5.7.1 | Postgres driver + pool |
| `valkey-io/valkey-go` | v1.0.48 | Valkey client (limits, CSRF, OTP, pub/sub) |
| `coder/websocket` | v1.8.12 | `/api/ws` realtime |
| `golang-jwt/jwt/v5` | v5.2.1 | JWT sessions + Firebase verify |
| `google/uuid` | v1.6.0 | UUIDs / request IDs |
| `x/crypto` (argon2id) / `x/net` (sanitiser) | v0.27.0 | Password hashing / HTML tokenizer |

Tooling: `cmd/migrate` (manual migrations, Neon-safe `rls_unforce.go`),
`cmd/cleanup` (audit/incident prune + R2 archive), `cmd/dbfetch`,
`cmd/diag`, `cmd/rls_test`, `db/data_repairs.go` tracked repairs.

---

## 5. Database & cache

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart TB
    subgraph neon["Neon Postgres 16 · ap-south-1 · FREE scale-to-zero"]
        direction LR
        s1["platform<br/>users · sessions · audit · incidents"] -->|"RLS FORCE"| wall1("forbidden")
        s2["catalog<br/>colleges · courses · fees"] -->|"RLS FORCE"| wall2("forbidden")
        s3a["student · admissions<br/>applications · payments"] -->|"RLS FORCE"| wall3("forbidden")
        s4["engagement · system<br/>legal · growth config"] --> wall4("forbidden")
        s5["crm<br/>guidance leads · unlocks"] -->|"RLS FORCE"| wall5("forbidden")
    end
    subgraph valkey["Aiven Valkey 8 · ap-south-1 · free-1-1"]
        v1[OTP store · atomic Lua · 10-min TTL]
        v2[Rate-limit counters · u:/c:/ip:]
        v3[CSRF tokens]
        v4[Realtime pub/sub]
        v5[Cache]
    end
```

- **Migrations:** **92 files spanning `001`–`093`** (one numbering gap: no `024`;
  highest `093_student_kyc_documents_expanded.sql`). Manual apply only; schema
  registry in `db/schema.go`; `--verify` is the release preflight (adds a
  dark-catalog `verified>0 && public==0` gate).
- **Seven schemas:** `platform`, `catalog`, `student`, `admissions`,
  `engagement`, `system` (+ `crm` from migration 041).
- **RLS:** enabled broadly (109 stmts) with **FORCE RLS** (98 true FORCE across
  33 files). Deliberate exceptions: `platform.users`/`sessions`
  (ENABLE-not-FORCE, auth trust boundary) and `system.incident_log`
  (prune-owner DELETE). FORCE lifted only around dev seed files offline.
- **Keys:** UUID PKs + human business codes (`ARV-STU-…`, `ARV-INV-YYYY-NNNNNN`,
  `c1/CRS-XXXXXXXX`) that never cross tenant boundaries.

---

## 6. Storage & object storage

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    Client["Browser"] -->|"presigned GET (short-lived)"| R2[("Cloudflare R2<br/>free 10 GB · aarvethu-documents")]
    Go["Go API"] -->|"signs / proxies"| R2
    Admin["College admin"] -->|"presigned PUT upload dialog"| R2
    localdev["Local dev"] -->|"same bucket semantics"| MINIO[("MinIO<br/>ports 9000/9001")]
    R2 --> Archive["Incident archive · incidents/YYYY/MM/ (gzip JSONL)"]
```

- **Production:** Cloudflare R2 (S3-compatible, global) via
  `R2_ACCOUNT_ID/_ACCESS_KEY/_SECRET_KEY/_BUCKET/_ENDPOINT`; the browser never
  holds R2 keys. Stable UUID folder layout `logo/`, `cover/`, `gallery/`.
- **Local:** MinIO mirror with the same `aarvethu-documents` bucket.
- **Image sources:** DB-managed hero (WEBP ≤10 MB, `system.landing_assets`) with
  Unsplash + `/images/hero-campus.webp` fallback; `next/image` whitelists
  Unsplash, `localhost:9000`, `**.r2.cloudflarestorage.com`, `**.r2.dev`.

---

## 7. Third-party services & integrations

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    A[Render · API] --- B[Neon · Postgres]
    A --- C[Aiven · Valkey]
    A --- D[Cloudflare R2]
    E[Vercel · web + auth relay] --- B & C & F[Gmail SMTP]
    G[Google OAuth / GIS] --- E
    H[Firebase Phone Auth] --- E
    I[Browser / Mobile] --- E & A
```

| Service | Purpose | Plan / tier (baseline) | Region | Key env vars | Baseline cost |
|---|---|---|---|---|---|
| **Render** | Go API host (`aarvethu-api`, docker, web) | **Free tier** (spins down after ~15 min idle; Starter $7/mo = always-on) | `singapore` | `PORT`, rate-limit knobs, `INCIDENT_*`, `TRUSTED_PROXY_HOPS=4` | **$0** ($84 paid opt) |
| **Neon** | Managed Postgres 16 | **Free**, scale-to-zero | AWS `ap-south-1` | `DB_DSN` (pooled), `DB_MAINT_DSN` (direct) | **$0** ($228 paid opt) |
| **Aiven Valkey** | KV: OTP, rate limits, CSRF, pub/sub | **free-1-1** (single node) | AWS `ap-south-1` | `VALKEY_ADDR/PASSWORD/TLS`, `OTP_VALKEY_URL` | **$0** ($180–360 paid opt) |
| **Cloudflare R2** | Object storage + incident archive | Free tier (10 GB, 1M/10M req) | Global | `R2_*` | **$0** |
| **Vercel** | Web + route handlers | **Hobby** (Pro $20/mo opt) | Global edge | `NEXT_PUBLIC_*`, `SMTP_*`, `OTP_EMAIL_SECRET`, `OTP_STORE_*`, `API_INTERNAL_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_IDS` | **$0** ($240 opt) |
| **Firebase** | Phone Auth (mobile gate + registration SMS) | **Spark config; Phone Auth itself requires Blaze** | Global | `FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_*`, `AARVETHU_FIREBASE_*` | **$0*** |
| **Gmail SMTP** | Email OTP (Nodemailer) | Free consumer / Workspace | Global | `SMTP_HOST/PORT/USERNAME/PASSWORD/SENDER` | **$0** |
| **Google OAuth / GIS** | Student sign-in (web + mobile client IDs) | Free | Global | `NEXT_PUBLIC_GOOGLE_CLIENT_IDS`, `AARVETHU_GOOGLE_*` | **$0** |
| **Domain / DNS** | Public hostname | — **(not provisioned)** | — | — | $0 now; +$10–20 later |

> **Note (vs Spark-only earlier reading):** the student mobile gate and web
> registration use **Firebase Phone Auth, a Blaze (pay-as-you-go) feature** —
> not available on Spark alone. At zero verifications the Blaze bill is still
> $0 (per-verification billing); it appears only with real student signups.

---

## 8. Dependency inventory

Declared-spec → lockfile-resolved. `(*)` = native module.

### 8.1 `client/web` (dependencies)

| Package | Spec | Resolved | Role |
|---|---|---|---|
| `next` | `^14.2.15` | 14.2.35 | App Router framework |
| `react` / `react-dom` | `^18.3.1` | 18.3.1 | UI runtime |
| `@tanstack/react-query` | `^5.59.0` | 5.102.8 | Server state / single mutation path |
| `firebase` | `^13.1.0` | 13.1.0 | Phone Auth (web reCAPTCHA) |
| `framer-motion` | `^11.18.2` | 11.18.2 | Motion |
| `ioredis` | `^5.11.1` | 5.11.1 | Valkey client (OTP store) |
| `jose` | `^6.2.12` | 6.2.12 | Google ID-token JWKS verification |
| `jspdf` | `^2.5.1` | 2.5.2 | Invoice/PDF |
| `nodemailer` | `^8.0.11` | 8.0.11 | Gmail SMTP (email OTP) |
| `pg` | `^8.23.1` | 8.23.1 | Direct DB access from route handlers |
| `react-icons` | `^5.7.0` | 5.7.0 | FA5 category glyphs |
| `sharp` | `^0.35.4` | 0.35.4 | Image resize/optimise |
| `xlsx` | `^0.18.5` | 0.18.5 | Spreadsheet export |

**Dev:** `@types/node` 22.20.2, `@types/nodemailer` 8.0.2, `@types/pg` 8.23.1,
`@types/react` 18.3.31, `@types/react-dom` 18.3.7, `autoprefixer` 10.5.5,
`eslint` 8.57.0, `eslint-config-next` 14.2.15, `postcss` 8.5.28,
`tailwindcss` 3.4.19, `typescript` 5.9.3.
*Notably absent:* `@tanstack/react-query-devtools`, `lucide-react`,
`@clerk/nextjs`, `middleware.ts`.

### 8.2 `client/mobile` (dependencies)

| Package | Version | Role |
|---|---|---|
| `react-native` | **0.76.9** | Core (New Architecture on) |
| `react` | 18.3.1 | UI runtime |
| `@react-native-firebase/app` `(*)` | 22.4.0 | Firebase bootstrap |
| `@react-native-firebase/auth` `(*)` | 22.4.0 | Phone Auth (native) |
| `@react-navigation/native` | 7.0.14 | Navigation shell |
| `@react-navigation/native-stack` | 7.2.0 | Stack navigator |
| `@react-navigation/bottom-tabs` | 7.2.0 | Student tabs |
| `@react-navigation/drawer` | 7.1.1 | Drawer navigator |
| `@tanstack/react-query` | ^5.59.0 | Server state |
| `react-native-gesture-handler` `(*)` | 2.20.2 | Gestures |
| `react-native-reanimated` `(*)` | 3.16.7 | Animation |
| `react-native-safe-area-context` `(*)` | 4.14.0 | Safe area |
| `react-native-screens` `(*)` | 4.1.0 | Screen optimization |

**Dev:** RN CLI 15.0.1, `@react-native/*` pinned 0.76.9, jest 29, eslint 8,
prettier 2.8.8, typescript 5.0.4.

### 8.3 `client/updatedwebui` (reference prototype — not shipped)

TanStack Start 1.168.60, Vite 8.1.5, React 19.2, Tailwind 4.2.1, Radix (27),
`@tanstack/react-query` 5.101.1, framer-motion 11.18.2, recharts, sonner, vaul,
embla, lucide-react, zod, react-hook-form, jose, jspdf, xlsx,
`@lovable.dev/vite-tanstack-config`, vitest. **No runtime cost.**

### 8.4 `server` (Go modules)

| Module | Version | Role |
|---|---|---|
| `github.com/go-chi/chi/v5` | v5.0.12 | HTTP router + middleware |
| `github.com/jackc/pgx/v5` | v5.7.1 | Postgres driver + pool |
| `github.com/valkey-io/valkey-go` | v1.0.48 | Valkey client |
| `github.com/coder/websocket` | v1.8.12 | WebSocket realtime |
| `github.com/golang-jwt/jwt/v5` | v5.2.1 | JWT sessions + Firebase verify |
| `github.com/google/uuid` | v1.6.0 | UUIDs / request IDs |
| `golang.org/x/crypto` | v0.27.0 | argon2id password hashing |
| `golang.org/x/net` | v0.27.0 | HTML sanitiser tokenizer |

(Indirect: `jackc/pgpassfile`, `jackc/pgservicefile`, `jackc/puddle/v2`,
`golang.org/x/sync`, `x/sys`, `x/text`.)

---

## 9. 1-Year idle/baseline cost estimate (Oct 2026 – Oct 2027)

**Scenario:** ~10 institution profiles, web + API + storage running, **no
active transaction volume**. *"Nothing used, nothing costs"* — the whole stack
runs on free tiers.

### 9.1 Free-tier baseline — **$0/yr**

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart TD
    T["<b>$0.00 / year</b> — all free tiers, ~10 colleges, no transactions"]
    T --> R1["Render · free web service<br/>spins down after ~15 min idle"]
    T --> R2["Valkey · Aiven free-1-1 single node"]
    T --> R3["Neon · free 0.5 GB, scale-to-zero"]
    T --> R4["Vercel · Hobby"]
    T --> R5["Cloudflare R2 · free 10 GB"]
    T --> R6["Firebase · Spark config / Blaze $0-at-zero-usage"]
    T --> R7["Gmail SMTP · $0"]
    T --> R8["Google OAuth · $0"]
```

| # | Line item | Plan (free) | Monthly | Annual |
|---|---|---|---|---|
| 1 | Render `aarvethu-api` | **Free** web service | $0 | **$0** |
| 2 | Neon Postgres 16 | **Free** (0.5 GB, scale-to-zero) | $0 | **$0** |
| 3 | Aiven Valkey 8 | **free-1-1** (single node) | $0 | **$0** |
| 4 | Cloudflare R2 | **Free** 10 GB + 1M/10M req | $0 | **$0** |
| 5 | Vercel web | **Hobby** | $0 | **$0** |
| 6 | Firebase | Spark config; Blaze at 0 verifications | $0 | **$0*** |
| 7 | Gmail SMTP | Free | $0 | **$0** |
| 8 | Google OAuth / GIS | Free | $0 | **$0** |
| 9 | Domain/DNS | Not provisioned | — | **$0** (later +$10–20) |
| | **Committed baseline** | | | **≈ $0/yr** |

### 9.2 When you outgrow free — optional paid layers

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    Q["Trigger"] --> Q1["Always-on app<br/>(no cold start)"]
    Q --> Q2["Storage / memory &gt; free caps"]
    Q --> Q3["Team collaboration / SEO + analytics"]
    Q1 --> P1["Render Starter · $84/yr"]
    Q2 --> P2["Aiven Business · $180–360/yr"] & P3["Neon Launch · ≈$228/yr"]
    Q3 --> P4["Vercel Pro · +$240/yr"]
```

```mermaid
pie showData title Optional paid upgrades — annual, only when traffic grows
    "Render Starter (always-on)" : 84
    "Aiven Valkey Business" : 360
    "Neon Launch" : 228
    "Vercel Pro" : 240
```

| Path | Annual | Includes |
|---|---|---|
| **Stays $0** | **$0** | All free tiers as in §9.1 |
| Typical growth step | ≤ **$444** | Render Starter $84 + Aiven Business $180–360 (Valkey memory) |
| Everything paid | ≈ **$912** | + Neon Launch ≈$228 + Vercel Pro $240 (+ domain $10–20 one-time) |

> The current `render.yaml` declares plan **Starter** ($7/mo); switching that one
> service to Render's free tier is exactly what brings the baseline to $0 —
> at the cost of a ~15-minute-idle spin-down (cold start on the next request),
> which is fine for an institutional/demo catalog with no traffic.

---

## 10. Assumptions, caveats & validation steps

1. **Prices are estimates, not quotes** from published list prices at report
   time; re-validate on live dashboards (Render Billing, Neon Usage, Aiven
   Billing, Vercel Usage, R2 usage, Firebase Blaze graph) before budgeting.
2. **Free tiers are usage-and-idle dependent** — "nothing used, nothing costs"
   holds so long as: Render free web service (idle spin-down, 512 MB),
   Neon free (≤0.5 GB, autosuspend, limited active hours), Aiven free-1-1
   single node (small memory — adequate for OTP/rate-limit state at ~10
   colleges). Continuous traffic, big media volumes, or always-on needs move
   those rows to the paid layer (§9.2).
3. **Firebase Phone Auth ≠ Spark.** The project config sits on Spark, but the
   phone provider requires the Blaze plan and bills per verification — $0 at
   zero volume, scales with signups.
4. **The recovered `.env` files contain real production-format credentials**
   (`server/.env`, `client/web/.env` — both gitignored and untracked):
   Neon DSN, Valkey password, R2 keys, Gmail SMTP password, JWT secret,
   Google/Firebase client config. **Rotate them (and never commit them)
   before any production use.** Hard prerequisite.
5. **No domain/DNS is provisioned** — per AGENTS "no public domain recorded",
   URLs stay relative, sitemap deferred. Add ~$10–20/yr when chosen, plus the
   OAuth origins / Firebase reCAPTCHA authorizations for the new host.
6. **`client/updatedwebui` is reference-only (Lovable-connected)**: no runtime,
   no deploy target, excluded from the cost model. Its Tailwind-v4/React-19
   stack is never the shipped client.
7. **Migrations span `001`–`093`, 92 files** (gap: no `024`). Migration docs
   last verified 2026-09-21/27; `go run ./cmd/migrate/ --verify` is the source
   of truth if drift is suspected.
8. **Transaction/usage costs are excluded by the brief**: mock-gateway payments
   collect nothing; per-student Firebase verifications, future real payments,
   storage egress and scale-ups are out of scope for the baseline.
9. **Validation performed:** every version was read from
   `package.json`/`package-lock.json`/`go.mod`; every infra fact from
   `render.yaml`/`docker-compose.yml`/`docs/DEPLOYMENT.md` on 2026-11-05; the
   one code change in this package (a PII-hash fix in the OTP rate-limit route)
   passes `npx tsc --noEmit`.