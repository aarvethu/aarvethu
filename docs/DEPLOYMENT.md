# AARVETHU Deployment

> **Last verified: 2026-09-27**

Deployment topology and provisioning guide. There are two worlds:

- **Local dev** — `docker-compose.yml` runs PostgreSQL 16 + Valkey 8 + MinIO
  (S3-compatible stand-in for Cloudflare R2); the Go server and Next.js client
  run on the host.
- **Cloud (this doc)** — Vercel (client) + Render (Go API) + Neon (Postgres) +
  Cloudflare R2 (objects) + a managed Valkey/Key-Value instance.

---

## 1. Topology

```
Browser
  │  same-origin /api/*  (Vercel rewrite proxy → server-side)
  ▼
Vercel (client)  ──rewrite──▶  Render (Go API, :8080)
                                  │  │  │
                          Neon (PG) │  │  Valkey (KV)   R2 (objects)
                                    │  └───────────────────┘
                                    │  DB_DSN (pooler), DB_MAINT_DSN (direct, seed only)```

- **Client (Vercel):** root directory `client/web`, auto-detected Next.js. Env vars
  in the Vercel dashboard: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_NAME`,
  `NEXT_PUBLIC_SITE_URL` (the one canonical custom HTTPS origin, without a trailing slash),
  `NEXT_PUBLIC_APP_ENV=production`. The `next.config.js` rewrite keeps browser
  API traffic same-origin → `SameSite=Lax` httpOnly cookies work unchanged
  (no `SameSite=None` needed).
- **API (Render):** Docker image from `server/Dockerfile` (Go 1.22). Region
  **Singapore** (closest Render region to India; pairs with Neon ap-south-1 and
  Aiven Valkey). Bind port from `PORT` env (Render injects it; `config.go` reads
  it). Health check `/healthz`. All `server/.env` keys are set as dashboard env
  vars — `render.yaml` declares no env vars (service shape only).
- **DB (Neon):** one project, default `main` branch. `DB_DSN` = pooled URI
  (`-pooler`), `DB_MAINT_DSN` = direct URI (migrate/seed only). The Neon owner
  role (`neondb_owner`) owns the tables and, on this project, carries
  `BYPASSRLS` (so it can seed); the runtime role is a dedicated non-`BYPASSRLS`
  `aarvethu_app` that the server connects as so RLS genuinely binds.
  **Region must be AWS `ap-south-1` (Mumbai)**, paired with Render Singapore
  (§5). A Neon project in another region (e.g. `us-east-2`) makes every DB round
  trip ~200 ms and is the root cause of the login cold-wake timeout — see the
  region-alignment runbook in §5.
- **Valkey (Aiven):** managed Valkey in AWS **ap-south-1 (Mumbai)**, TLS-required
  (`rediss://`). `VALKEY_ADDR=<host>:<port>`, `VALKEY_PASSWORD=...`,
  `VALKEY_TLS=true`. Hard startup dependency (`os.Exit(1)` on failure).
- **R2 (Cloudflare):** bucket `aarvethu-documents`, API token (Object R/W).
  `R2_ENDPOINT` left empty → the Go client defaults to the real R2 endpoint.

---

## 2. Credential sourcing

| Credential | Where to get it | Set in |
|---|---|---|
| `DB_DSN` / `DB_MAINT_DSN` | Neon project → Connection Details; pooled toggle ON (pooler) / OFF (direct) | `server/.env` + Render dashboard |
| `VALKEY_ADDR` / `VALKEY_PASSWORD` / `VALKEY_TLS` | Aiven for Valkey (Service URI `rediss://default:<pw>@<host>:<port>`); `VALKEY_TLS=true` | `server/.env` + Render dashboard |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY` / `R2_SECRET_KEY` | Cloudflare R2 → Manage R2 API Tokens (Object R/W, scoped to bucket) | `server/.env` + Render dashboard |
| `JWT_SECRET` | `openssl rand -base64 32` | Render dashboard (secret) |
| `BANK_ENCRYPTION_KEY` | `openssl rand -base64 32` | Render dashboard (secret) |
| `OTP_DEV_CODE` | dev mock — keep `123456`; accepted OTP for the student mobile gate (`/auth/student/mobile/verify`, 2026-10-29), active in ALL environments incl. production (`OTP_MOCK_ENABLED`, default `true` — user-directed deviation). Student registration no longer requires an OTP. | `server/.env` |

---

## 3. Env-var matrix

`server/.env` (comment-free, source of truth for shape; production overrides via
Render dashboard env vars):

```env
PORT=8080
ENV=development
DB_DSN=postgresql://<NEON_USER>:<NEON_PASSWORD>@<EP_ID>-pooler.<REGION>.aws.neon.tech/neondb?sslmode=require
DB_MAINT_DSN=postgresql://<NEON_USER>:<NEON_PASSWORD>@<EP_ID>.<REGION>.aws.neon.tech/neondb?sslmode=require
PGPOOL_MAX_CONNS=10
PGPOOL_MIN_CONNS=2
PG_STATEMENT_TIMEOUT=8s
# Cold-start budget for the boot connect (dial + ping + retries). A suspended
# Neon compute needs several seconds to wake, so this must stay well above the
# former fixed 10s deadline. DB_CONNECT_ATTEMPTS bounds the retry count, with
# exponential backoff (1s, 2s, 4s, 8s) inside the same budget.
DB_CONNECT_TIMEOUT=30s
DB_CONNECT_ATTEMPTS=5
# Keep a scale-to-zero Neon compute awake for the API process lifetime. pgxpool
# never pings idle connections on its own, so without this the first request
# after an idle period pays the full cold-wake penalty. 0 disables the loop.
DB_KEEPALIVE_INTERVAL=60s
VALKEY_ADDR=<VALKEY_HOST>:6379
VALKEY_PASSWORD=<VALKEY_PASSWORD>
VALKEY_DB=0
VALKEY_TLS=false # true on Render/Aiven (rediss://); false for local Docker Valkey
R2_ACCOUNT_ID=<CF_ACCOUNT_ID>
R2_ACCESS_KEY=<R2_ACCESS_KEY_ID>
R2_SECRET_KEY=<R2_SECRET_ACCESS_KEY>
R2_BUCKET=aarvethu-documents
R2_ENDPOINT=
JWT_SECRET=<openssl_rand_base64_32>
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=720h
CORS_ORIGINS=http://localhost:3000,http://localhost:3001,https://<YOUR-APP>.vercel.app
# Fixed-window rate limiter (server-architecture §4). Three classes:
#   public  — GET/HEAD /api/colleges*, /api/partners, /api/landing/hero, /api/legal/*, /api/ws
#   strict  — everything else under /api (auth/mutations/consoles)
#   internal— /healthz and non-/api paths: never limited
# The effective ceiling of a class is limit + burst (burst extends, never
# replaces, the steady rate). A rejected request is rolled back (DECR) and
# returns Retry-After + RateLimit-* headers. RATE_LIMIT_PER_MINUTE/_BURST remain
# aliases for the public class.
RATE_LIMIT_PUBLIC_PER_MINUTE=600 # public reads per client per minute
RATE_LIMIT_PUBLIC_BURST=600 # public burst allowance (ceiling = 1200)
RATE_LIMIT_STRICT_PER_MINUTE=120 # strict (auth/mutations/consoles) per client per minute
RATE_LIMIT_STRICT_BURST=180 # strict burst allowance (ceiling = 300)
RATE_LIMIT_IP_CEILING_PER_MINUTE=3000 # coarse per-IP abuse ceiling over public + strict c:/ip: keys
RATE_LIMIT_CREDENTIAL_IP_CEILING_PER_MINUTE=100 # per-IP ceiling on login/register/otp/*/email-check
RATE_LIMIT_DEVICE_CREDENTIAL_CEILING_PER_MINUTE=30 # per-device ceiling when X-Device-Hash (d:) keys a credential route; 0 disables
# Trusted-proxy client-IP resolution. The client IP is counted from the RIGHT of
# the forwarded chain, so a client-supplied prefix can never move its own bucket.
# Production is browser → Vercel → Cloudflare → Render edge → Render internal LB
# = 4 trusted appends; dev is a direct connection = 1. When unset the default is
# environment-derived (production=4, otherwise 1); an explicit value always wins.
# A wrong value collapses many users into one bucket — see the 429 triage below.
# Calibration: read any REST line in the Render logs — the resolved `ip=` must
# equal the LEFTmost entry of `xff`; if it does not, adjust the hop count.
CLIENT_IP_HEADER=X-Forwarded-For # or CF-Connecting-IP / X-Real-IP
TRUSTED_PROXY_HOPS=4 # production = 4 (browser → Vercel → Cloudflare → Render edge → Render internal)
# Realtime WebSocket (server-architecture §5.6a). WS_ORIGINS defaults to CORS_ORIGINS.
WS_ORIGINS=
WS_MAX_CONNS_PER_USER=5
WS_MAX_LIFETIME=30m
WS_PING_INTERVAL=25s
WS_MAX_MESSAGE_RATE=10
WS_TICKET_TTL=30s
# Razorpay vars removed — the gateway is disabled (AGENTS.md §3.2);
# the payment step runs through the internal mock gateway only.
BANK_ENCRYPTION_KEY=<openssl_rand_base64_32>
CLEANUP_RUN_INTERVAL=24h # NOTE: dead config — nothing reads it and no in-repo schedule runs cmd/cleanup (server-architecture §5.19)
# Audit-log retention (server-architecture §5.20, migration 071). A midnight-IST
# in-process scheduler; leave AUDIT_LOG_PRUNE_AT unset in production (00:00). It
# exists only so the wiring can be verified locally without waiting a day.
AUDIT_LOG_PRUNE_ENABLED=true
AUDIT_LOG_RETENTION_DAYS=7
# AUDIT_LOG_PRUNE_AT=00:00 # "HH:MM" IST; default 00:00
OTP_DEV_CODE=123456
OTP_MOCK_ENABLED=true # dev mock OTP active in ALL envs incl. production (user-directed deviation 2026-09-15)
```

`client/web/.env` (Vercel dashboard overrides in prod):

```env
NEXT_PUBLIC_API_URL=http://localhost:8080/api
NEXT_PUBLIC_APP_NAME=AARVETHU
NEXT_PUBLIC_APP_ENV=development
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL= # empty = derived from same-origin (http→ws, append /ws)
```

Email-OTP + proof-only verification vars (also in `client/web/.env`; set in the
Vercel dashboard for prod — user-directed 2026-10-13):

```env
SMTP_HOST= # Gmail SMTP
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD= # Google App Password for SMTP_USERNAME, NOT the account password
SMTP_SENDER=AARVETHU <hicoretechofficial@gmail.com>
# Visual-QA allowlist (5 seeded accounts). Server routes read the unprefixed var
# at request time, so it can be flipped without a rebuild; the /login QA panel
# needs the NEXT_PUBLIC_ one because Next inlines NEXT_PUBLIC_* at build time.
# Go (Render) reads the same QA_TEST_ACCOUNTS_ENABLED name.
# QA_TEST_ACCOUNTS_ENABLED=false
# NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED=false
OTP_EMAIL_SECRET= # shared with Render; also signs the verificationToken
API_INTERNAL_URL= # Go API base for the session-mint bridge
NEXT_PUBLIC_OTP_LENGTH=6
# OTP store backend (2026-10-13): Valkey is primary once OTP_VALKEY_URL is set;
# omit both to keep the retained platform.email_otps DB adapter (local dev /
# instant rollback). OTP_STORE_BACKEND explicitly overrides ('valkey' | 'db').
OTP_VALKEY_URL= # rediss://… (Aiven ap-south-1 TLS, or local redis://valkey:6379)
OTP_VALKEY_TOKEN= # optional password when not embedded in the URL
OTP_STORE_BACKEND=valkey
# OTP_STORE_DSN= # retained DB fallback (Neon owner/read-write role)
```

> **Valkey OTP store.** `OTP_VALKEY_URL` must be reachable from Vercel (Aiven
> `rediss://` over TCP/TLS, or Upstash's `rediss://` endpoint; the client is
> `ioredis`). Keys are `otp:*` and always carry a SHA-256 hash of the email —
> never raw PII. If Valkey is selected but unreachable, the request fails closed
> with the friendly 5xx path; it never silently writes to two backends. The
> `/healthz` OTP block is deliberately not wired on Go (the web OTP Valkey may be
> a separate instance from Go's cache) — watch `otp_store_backend` in the Vercel
> logs instead.

Production: `NEXT_PUBLIC_API_URL=https://aarvethu.onrender.com/api`,
`NEXT_PUBLIC_WS_URL=wss://aarvethu.onrender.com/api/ws`,
`NEXT_PUBLIC_APP_ENV=production`. (The Render service is named `aarvethu`;
confirm the exact onrender.com hostname once Render assigns it and set the
Vercel dashboard var accordingly.)

> **`NEXT_PUBLIC_API_URL` is server-side only in practice.** The browser bundle
> **never** reads it: `api-client.ts` and `realtime.ts` call relative `/api/*`
> (same-origin), so `SameSite=Lax` cookies + the CSRF double-submit work
> unchanged and there is no CORS / Private-Network-Access surface. Next.js uses
> it for the rewrite destination and for public catalog Server Components that
> render crawlable college pages. Set optional `INTERNAL_API_URL` to override
> that server-to-server catalog origin. Do not point browser requests at an
> absolute API URL (see §1).

### Login / WebSocket triage (2026-09-21)

Use this 2-minute checklist when logins or realtime reconnect keep failing on
the deployed stack after the middleware pass-through fix (docs §5.1) and the
client self-auth 401 fix (client-web-architecture.md §5.5) are deployed. It
isolates data/ops issues from code — no redeploy needed for the probes.

1. **Seed row + DB connectivity:** `POST /api/auth/email/check` with
   `{"email":"guide@aarvethu.com"}` → expect `{"registered":true}`. A `false`
   or a 500 means the Neon DB is missing the seeded guide row or unreachable —
   rules the data question in or out immediately.
2. **JWT secret rotation:** confirm the Render `JWT_SECRET` hasn't rotated since
   the browser's cookies were issued. Rotation invalidates every existing
   `aarvethu_at`/`aarvethu_rt`, which reproduces first-attempt 401s across the
   board (old cookies must be cleared or users re-login once).
3. **CORS / WS origins:** confirm `CORS_ORIGINS` and `WS_ORIGINS` contain the
   exact deployed origin (e.g. `https://<your-app>.vercel.app`). A rejected WS
   handshake (`realtime/handler.go` origin allowlist) fails every reconnect, not
   just at teardown. `WS_ORIGINS` defaults to `CORS_ORIGINS` when empty.

Normal case after the fixes: correct credentials log in on the first attempt
even with a stale cookie; wrong credentials show "invalid email or password";
and the login page is console-clean (no "WebSocket closed before the connection
is established" teardown error, no spurious `api/auth/refresh 401` after a
failed login).

> **Guide demo account seeds additively (2026-09-21).** `guide@aarvethu.com` /
> `Demo@123` can be created on **any** environment, including Neon, with the
> additive `go run ./cmd/migrate --demo` run (see §5). `server/seed/demo_guide_account.sql`
> inserts the guide user row with `ON CONFLICT (email) DO NOTHING` (never a
> `TRUNCATE`), then `server/seed/demo_guide.sql` creates the matching
> `crm.guide_profiles`/wallet/lead rows. Both seed files run through the
> maintenance/owner pool with `FORCE` RLS toggled off around the run
> (`cmd/migrate/main.go` + `rls_unforce.go`), so the path works on Neon owner
> roles that lack `BYPASSRLS`. `platform.sessions` is untouched, so no
> live user is logged out. On a project whose `platform.users` still has only the
> 5 legacy rows, guide login returns `401 invalid email or password` until this
> deliberate ops step runs. The deployed API itself is correct — this is missing
> data, not a code bug.

### Cold-wake login timeout + region alignment (2026-09-27)

**Symptom:** the first `POST /api/auth/register` (or `/auth/email/check` /
`/auth/email/otp/request`) after an idle period fails with the client message "The
service took too long to respond. Please try again."; the *second* attempt
succeeds. This is Neon scale-to-zero: the aborted first request wakes the
compute server-side, so attempt #2 lands warm. Three compounding factors:
cross-region latency (Neon in `us-east-2` vs Render Singapore), the per-request
DB round trips on the login path, and the cold-wake ping penalty.

**Code fixes already in place:**
- `DB_CONNECT_TIMEOUT` (default `30s`) + `DB_CONNECT_ATTEMPTS` (default `5`) —
  the boot connect/ping gets a 30s budget and retries with exponential backoff
  (`1s, 2s, 4s, 8s`) instead of failing on the old fixed 10s deadline; the pool
  recycles idle sockets at 5 min and health-checks every 30s
  (`db.NewPostgres`).
- `DB_KEEPALIVE_INTERVAL` (default `60s`) — the server pings the pool on a
  ticker so the compute never suspends while the API runs (`db.StartKeepalive`);
  each ping now has a 15s bound so the wake itself does not read as a failure.
- Auth bootstrap POSTs use a 15s deadline and retry a timeout once, so a
  residual cold wake self-heals without a manual second click (`lib/api-client.ts`).
- Login/OTP issue session + audit and run the RLS-scoped user lookup as
  pipelined batches, one round trip each (`identity.Repository`).

**Ops runbook — move Neon to the correct region (biggest structural win):**

1. Create a new Neon project in **AWS `ap-south-1` (Mumbai)** and note the
   pooled + direct URIs (pooled toggle ON for `DB_DSN`).
2. Point `DB_DSN`/`DB_MAINT_DSN` at the new project (override on the command
   line for owner-role DDL, per §5) and run migrations + seed against it.
3. Update the runtime `DB_DSN` in `server/.env` and the Render dashboard, then
   restart the API.
4. Verify: `curl -s https://<api>/healthz` — `postgres.latency_ms` should drop
   from ~400 ms to <50 ms, and a warm login from ~4.6 s to ~1.5–2 s.

**Verify the cold path:** idle the API/database for ≥5 minutes, then send a
single `POST /api/auth/register`; it must succeed within the 15s auth deadline
(and normally well under 10s once the region is aligned).

> **`/healthz` now reports pgxpool stats** (`pool.total_conns`, `idle_conns`,
> `acquired_conns`, `acquire_count`, `acquire_duration_ms`) so a slow probe can
> be attributed to a cold dependency vs pool starvation vs a slow query.
> Requests over 5s are logged at WARN (`middleware.Logger`, `slow request`).

### Rate-limit 429 triage (2026-09-28, revised 2026-09-29)

**Symptom:** `/api/auth/email/check` and/or `/api/auth/me` intermittently returns
429; a saturated window renders the client logged-out, and the login flow then
429s too. Landscape reads can be rejected at the same time; the page recovers
only after the window refills.

**Why it happened (original):** the client IP was parsed from the **left** of
`X-Forwarded-For`, so behind Vercel→Render every visitor shared one bucket (or a
client could spoof the key); the public reads `/api/partners` and `/auth/me`
were charged to the strict class; and `burst` *replaced* rather than *extended*
the per-minute limit (`max(limit, burst)`), so the documented knobs were dead.

**Why it recurred (2026-09-29 forensics):** tokenless strict requests — the
always-tokenless `POST /api/auth/email/check` and a returning visitor's `/auth/me`
(15-min access cookie expired, 30-day CSRF cookie alive) — were keyed by the
resolved IP. With `TRUSTED_PROXY_HOPS=1` the resolved IP was Render's **private
internal LB node** (`10.x`), so every user routed to that node shared one
300/min bucket per platform, re-saturating every 60s. The docs said production
was 2 hops; the real chain is **4** (browser → Vercel → Cloudflare → Render edge
→ Render internal LB). The fix (server-architecture §4): strict-class keying is
now **uid → signed client-id cookie → IP**, so login/refresh/tokenless-
`/auth/me` bucket per browser and cannot collapse on a shared node regardless of
hop misconfiguration; the hop count is corrected/version-controlled; and both a
credential per-IP ceiling and a friendly client 429 message were added.

**Diagnosis runbook (no behaviour change):**

1. Reload the landing page from a known IP; note the visitor's real IP.
2. In the Render logs, filter `rate limited` (the limiter logs `class`, `key`,
   `method`, `path`, `count`, `limit`, `retry_after`, `reason`); request logs
   also carry `ip` and `xff`.
3. Read the `key` prefix — it names the cause directly:
   - `u:<id>` → authenticated bucket (normal).
   - `c:<opaque>` → per-browser bucket from the signed `aarvethu_cid` cookie
     (normal; login/refresh/tokenless-`/auth/me` and public reads).
   - `d:<12 hex>` → per-device bucket from the browser-computed `X-Device-Hash`
     (2026-10-13). Reached only when the cid cookie is absent; a `d:` key on a
     credential path draws the `device_credential_ceiling` instead of the
     per-IP `credential_ip_ceiling`. A client rotating the hash falls back to
     the IP ceiling — it is a signal, not a bypass.
   - `ip:<public>` → cookie-less client (normal for non-browser paths; if this
     is a browser on a credential path, the cid cookie is not being stored).
   - `ip:10.x` (private) for a browser → hop drift again: compare the resolved
     `ip` with the **leftmost** `xff` entry and set `TRUSTED_PROXY_HOPS` to the
     number of appends that makes them equal (production = 4).
   - **no** Render `status=429` line while the browser got one → the 429 came
     from Vercel's edge, not this API (check Vercel usage/WAF/DDoS mitigation).

**Ceiling reasons:** `ip_ceiling` (public cookie-deletion abuse),
`credential_ip_ceiling` (101st login/OTP/email-check from one IP/min — bounds
brute force now that cookie keying makes buckets per-browser),
`device_credential_ceiling` (31st credential request from one `X-Device-Hash`
device/min — splits a shared CGNAT/hostel IP per device; tune with
`RATE_LIMIT_DEVICE_CREDENTIAL_CEILING_PER_MINUTE`, `0` disables),
`strict_ip_ceiling` (strict `c:`/`ip:` flood before the DB path; **never** an
authenticated `u:` key), `rate_limit` (the normal per-client class budget).

**Immediate mitigation without a deploy:** the enforced ceiling is
`limit + burst`; raising `RATE_LIMIT_PUBLIC_BURST` / `RATE_LIMIT_STRICT_BURST`
in the Render dashboard is the only lever that takes effect on the running
process. Restart the API after changing any env var (Go does not hot-reload,
AGENTS.md §4). Note that raising budgets masks a **shared key** — fix
`TRUSTED_PROXY_HOPS` first; with per-client keys the 120+180 strict budget is
generous.

**Verify locally:** run the API with `RATE_LIMIT_STRICT_PER_MINUTE=5` and
`RATE_LIMIT_STRICT_BURST=0`, then confirm `RateLimit-*` + `Retry-After` headers,
the logged `rate limited` line carries `path`, the key sequence on `/auth/register`
is `ip:` → `c:` → `u:`, the credential ceiling trips on the 101st attempt, and
`/healthz` is never limited.

**Hop simulation:** `curl -H 'X-Forwarded-For: 1.2.3.4, 5.6.7.8, 9.10.11.12,
10.0.0.5'` with hops 1 vs 4 must resolve to `10.0.0.5` vs `1.2.3.4`.

---

### R2 403 `AccessDenied` triage (2026-10-11)

**Symptom:** partner/college image upload, landing hero upload, or `cmd/cleanup`
incident archiving returns HTTP 500. In the Render log the error is now
self-diagnosing (server-architecture §5.21a):

```
r2 put: access denied (status=403 code=AccessDenied host=<acct>.r2.cloudflarestorage.com bucket=aarvethu-documents key=partners/…)
```

`AccessDenied` means the SigV4 signature **verified** but the credential was
refused authorization — it is **not** a wrong secret (`SignatureDoesNotMatch`)
and not a clock skew (`RequestTimeTooSkewed`). It is one of exactly four config
problems. Execute in order; step 4 is the usual fix:

1. **Render → aarvethu-api → Environment:** confirm `R2_ACCOUNT_ID`,
   `R2_ACCESS_KEY`, `R2_SECRET_KEY` (watch for a trailing newline/space —
   copy-paste is the common cause), `R2_BUCKET=aarvethu-documents`, and
   `R2_ENDPOINT` unset/empty (§3 matrix).
2. **Cloudflare → R2 → Manage R2 API Tokens →** the token those keys belong to:
   permission must be **Object Read & Write** (not "Object Read"); scoping must
   `Include` the **specific bucket** whose exact name equals `R2_BUCKET`; TTL
   must not be expired.
3. Confirm the **Account ID** in the Cloudflare dashboard header equals
   `R2_ACCOUNT_ID`, and the bucket exists in that account.
4. **Redeploy/restart the API** (source/config changed — Go does not hot-reload,
   AGENTS.md §4), then retry the upload.
5. Still failing? Read the enriched log line (or the incident row in
   **Admin → Incidents**, joined by `request_id` ↔ `correlation_id`). The
   `code=`/`bucket=`/`host=` fields tell you which of the four causes remains; a
   404 instead of 403 means the bucket is missing (`ErrBucketNotFound`).
6. **This one credential fixes all four surfaces at once** — partner logos,
   college logo/cover/gallery, landing hero, and `cmd/cleanup` R2 archiving all
   share the same credential.

**Boot preflight:** `cmd/server` probes the bucket once in the background at
startup by **writing then deleting a 1-byte `_preflight/probe.txt` object**
(`r2.ProbeWrite`), and logs `r2 preflight ok` or `r2 preflight failed` (log-only;
never blocks or fails boot). It probes **write**, not just `HEAD`, because a
read-only token or a bucket-scope mismatch passes a HEAD yet 403s every real
upload. A failed preflight with the API serving means the credential cannot
write — the same four checks above.

---

## 4. Provisioning (cloud)

1. **Neon** — create project (region `ap-south-1`), note pooled vs direct URIs.
2. **Cloudflare R2** — create bucket `aarvethu-documents`, create Object R/W API
   token, note Account ID + keys. Leave `R2_ENDPOINT` empty.
   **Presigned host allowlist:** `client/web/next.config.js`
   `images.remotePatterns` must list every host a presigned URL can resolve to —
   dev MinIO `localhost:9000`, production `**.r2.cloudflarestorage.com`, and
   `**.r2.dev` for public-bucket/an account-scoped `R2_ENDPOINT`. `next/image`
   returns 400 for an unlisted host, which silently blanks a landing/college
   tile while the admin console (which renders `unoptimized`) still shows the
   logo. The landing partner rails are ISR (`revalidate = 60`) with a 5-minute
   client `staleTime`; a fresh upload can take that long to appear without a
   hard reload (`lib/public-catalog.ts`).
3. **Aiven for Valkey** — create a managed Valkey service in **AWS ap-south-1
   (Mumbai)**; copy the Service URI (`rediss://default:<pw>@<host>:<port>`).
   TLS is required by default (`VALKEY_TLS=true`).
4. **Render** — create the web service from `render.yaml` (or Docker
   `server/Dockerfile`) in **region Singapore**; paste all `server/.env` secrets
   as dashboard env vars (incl. `VALKEY_TLS=true`, the Aiven `VALKEY_ADDR` +
   `VALKEY_PASSWORD`); `ENV=production`. `render.yaml` declares no env vars —
   the dashboard is the single source of truth for secrets.
5. **Vercel** — import repo, set root directory `client/web`, set the three
   `NEXT_PUBLIC_*` env vars. Vercel's native Git integration deploys
   automatically on push to the production branch (§4.1).

---

### 4.1 Vercel deployment (native Git integration — default)

**Default.** Vercel's native Git integration owns web deployment. Import the
repo, set root directory `client/web`, set the three `NEXT_PUBLIC_*` env vars,
and every push to the project's production branch builds and deploys
automatically. There is no GitHub Actions deploy job, no Vercel token, and no
repository secrets for deployment.

Setup:

1. **Vercel** → project → **Settings → Git** → connect the repository (default).
2. Root directory `client/web`; set the three `NEXT_PUBLIC_*` env vars.
3. Push to the production branch → Vercel builds and deploys.

**History (superseded 2026-10-30).** Deployment was briefly owned by GitHub
Actions (`.github/workflows/web-ci.yml`) using the Vercel CLI authenticated with
a token (`vercel pull` → `vercel build --prod` → `vercel deploy --prebuilt
--prod`, secrets `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`). That
workaround existed only because Vercel's Hobby-plan native integration checks the
**commit author** against the Vercel account, so a non-owner teammate's commit
was marked `Blocked` (a Deploy Hook did not escape this). Once the repository was
made **public** — so the workaround was no longer needed and GitHub Actions
minutes became free — the workflow, the `client/web/vercel.json`
(`"git": { "deploymentEnabled": false }`) override, and the token secrets were
removed in favour of the default native integration (user-directed 2026-10-30).

**If a non-owner contributor's commit is ever `Blocked` again** (e.g. a private
repo back on Hobby), reintroduce the token-authenticated Actions deploy above and
disable native commit deployments with the `vercel.json` override.

---

## 5. Database migration + seed against Neon

`server/.env` points `DB_MAINT_DSN` at the Neon owner role (used for seed,
security-definer migrations, and object-owner changes such as migration 040's
`user_role` enum extension) and `DB_DSN` at the runtime role `aarvethu_app` (used
by the server).

> **Migrate vs runtime DSN (important):** the migrate tool runs *regular* DDL
> migrations (extensions, types, schemas, tables) over `DB_DSN`; migrations that
> must alter an owner-held object are explicitly routed to `DB_MAINT_DSN`. `aarvethu_app`
> is least-privileged and has no DDL/CREATE rights on `public`, so the migrate
> tool must be invoked with `DB_DSN` overridden to the DDL-capable owner role.
> The `.env` `DB_DSN` stays as `aarvethu_app` so the *server* connects with RLS
> binding; only the migrate invocation overrides it.

```bash
cd server
# Cloud schema upgrade: run DDL as the owner role (override DB_DSN).
DB_DSN='postgresql://neondb_owner:...@...pooler.../neondb?sslmode=require' \
  go run ./cmd/migrate/ --migrations-only
# Local development schema upgrades are explicit and never run from server startup.
# ALWAYS pass --local: it force-overrides DB_DSN/DB_MAINT_DSN with the Docker
# endpoints, so a local run can never reach Neon even when server/.env holds
# cloud DSNs (AGENTS.md §3.4).
go run ./cmd/migrate/ --migrations-only --local
# Apply seed data separately when a fresh local database needs it:
go run ./cmd/migrate/ --local
# --reset: nukes schemas on Neon, re-applies from scratch (same override).
DB_DSN='postgresql://neondb_owner:...@...pooler.../neondb?sslmode=require' \
  go run ./cmd/migrate/ --reset
# --demo: additive + idempotent guide identity + CRM demo data. No TRUNCATE,
# platform.sessions untouched, safe on any environment (incl. Neon production).
# Runs demo_guide_account.sql first (creates the user), then demo_guide.sql.
DB_DSN='postgresql://neondb_owner:...@...pooler.../neondb?sslmode=require' \
DB_MAINT_DSN='postgresql://neondb_owner:...@.../neondb?sslmode=require' \
  go run ./cmd/migrate/ --demo
```

`DB_DSN` / `DB_MAINT_DSN` may use the same owner role during a migrate run; the
runtime server keeps its own `aarvethu_app` `DB_DSN`.

**Neon RLS note (why seeding works):** Neon has no superuser. On this project the
owner role (`neondb_owner`) carries `BYPASSRLS`, so it bypasses RLS regardless of
`FORCE` and can seed directly. Migration `013_rls_force.sql` FORCEs RLS on all 34
data tables (plus `college_profile_views` in 021 and `important_dates` in 029),
which binds even the table owner *when the owner lacks `BYPASSRLS`*. The migrate
tool therefore toggles `FORCE` off around each seed file
(`cmd/migrate/rls_unforce.go`) so seeding stays correct even on a Neon project
whose owner role has **no** `BYPASSRLS`, then re-applies `FORCE`. Idempotent and
safe — seed only ever runs deliberately.

**Runtime role note (why RLS binds for the server):** the API server connects as
`aarvethu_app` — a dedicated non-owner, non-`BYPASSRLS` role. `FORCE RLS` (and
owner-bypass, since it is not the owner) means RLS policies genuinely bind, and
the server's `RLS` middleware sets `app.current_user_*` context that the policies
read. Do **not** point `DB_DSN` at `neondb_owner` for the runtime — its
`BYPASSRLS` would neutralize every policy.

**Deployment ordering:** whenever a server commit adds a
`migrations/NNN_*.sql` file, the schema must reach Neon in the same release as
the binary. The API binary and its database schema must ship as one release;
deploying the binary first can leave current SQL querying objects that do not
exist yet. **Migrations are a manual release step (user-directed deviation,
2026-09-30).** Nothing migration-related runs when the backend deploys —
`render.yaml` has **no** `preDeployCommand` and the server's boot schema check is
log-only (it warns, it never exits). The operator applies the migration from a
developer machine before or alongside the release per the checklist below. The
trade-off is explicit and accepted: if a deploy ships code ahead of its columns,
the affected endpoint can 500 until someone runs the migration — but the boot log
contains the full copy-pasteable fix command (the guard's `RemediationHint`).

**Primary path — manual migration from a developer machine (2026-09-30).** The
release checklist below is the primary path. The former Render `preDeployCommand`
"primary path (2026-09-29)" is **deprecated/removed** (user-directed, 2026-09-30):
it added a deploy-time failure mode (an aborted pre-deploy blocked an otherwise
healthy release) and was not reliably invoked, so it was deleted from
`render.yaml`. `server/Dockerfile` ships **only** `/bin/server` (user-directed
amendment, 2026-09-30): it no longer builds `/bin/migrate` or copies
`migrations/`, so no Render command can run a migration even if one is
configured in the dashboard. The local tools (`--verify` / `--apply-pending` /
`--only`) run from a developer machine against `server/.env` or an explicit
owner DSN, and are unchanged.

> **Auth rework 2026-10-11 / OTP restructure 2026-10-11b (migration 075).** Before/
> alongside the release that ships email-OTP auth, apply
> `075_auth_otp_and_attempts.sql`
> (`go run ./cmd/migrate/ --only=075_auth_otp_and_attempts.sql --confirm-host=<host>`).
> The OTP restructure itself needs no new migration: it reuses 075's
> `platform.email_otps` + `fn_email_otp_*`. `077_staff_email_otp.sql` (staff
> OTP-only) is separate.
>
> **Google (GIS) student login 2026-10-12 (migration 078).** Apply
> `078_google_student_identity.sql`
> (`go run ./cmd/migrate/ --only=078_google_student_identity.sql --confirm-host=<host>`,
> then `--verify`). It adds `platform.users.google_sub` (+ a partial unique index)
> and drops the retired Clerk `clerk_id` column/index. Ex-Clerk students re-link
> lazily by verified email on their first Google sign-in (no backfill). Deploy Go
> (the google mint bridge) and Vercel (the GIS Student tab +
> `/api/auth/google/mint`) together.
>
> **Identity pre-session writes 2026-10-18 (migration 088, P0).** Apply
> `088_identity_user_writes.sql`
> (`go run ./cmd/migrate/ --only=088_identity_user_writes.sql --confirm-host=<host>`,
> then `--verify`). It creates the SECURITY DEFINER writers
> `platform.fn_create_user` / `fn_stamp_email_verified` /
> `fn_stamp_mobile_verified` / `fn_link_google_sub` (owned by `neondb_owner`) and
> re-asserts `NO FORCE` on `platform.users`. Without it, every new
> student/guide/college registration and every auto-provisioned student returns a
> 500 (`new row violates row-level security policy for table "users"`, SQLSTATE
> 42501) because the non-owner runtime role has no guest INSERT policy, and the
> post-mint email/mobile verification stamps silently fail. Apply 088 **before**
> deploying the API binary that routes `CreateUser`/stamps through these
> functions; the binary ahead of the schema logs the missing-function drift at
> boot. No client deploy is required (the Vercel bridge already forwards
> `code`/`actualRole`).
>
> **Staff OTP-only 2026-10-12 (migration 077).** Apply
> `077_staff_email_otp.sql`
> (`go run ./cmd/migrate/ --only=077_staff_email_otp.sql --confirm-host=<host>`,
> then `--verify`). It widens the `platform.email_otps` role CHECK and the
> `fn_email_otp_*` guard to include `admin`/`support`, and writes every existing
> staff row (`role IN ('admin','support')`) the unusable `!` password marker.
> Deploy Go (mint accepts staff) and Vercel (portals + `OTP_ROLES`) together; the
> same SMTP/OTP env above serves staff OTP. Bootstrap the first superadmin by a
> direct `platform.users` INSERT (documented chicken-and-egg exception) — every
> later one via the console `POST /admin/users` with no password. The `!` marker
> breaks any staff password immediately, so create the bootstrap row only after
> the Go + Vercel OTP path is verified.
>
> **Vercel env (Production + Preview), set in the dashboard**
> (see `client/web/.env`): `SMTP_HOST` (= `smtp.gmail.com`),
> `SMTP_PORT` (= 587), `SMTP_USERNAME`, `SMTP_PASSWORD` (Gmail App Password),
> `SMTP_SENDER` (= `AARVETHU <…>`), `OTP_EMAIL_SECRET` (shared HMAC secret),
> `OTP_STORE_DSN` (the Neon DSN, `aarvethu_app` role), `API_INTERNAL_URL`
> (the Render API base, for the session-mint bridge), and
> `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (the GCP Web OAuth client id for the Student
> Google GIS tab — no secret; add every `/login` origin, including the Vercel
> preview domains and `http://localhost:3000`, to its Authorized JavaScript
> origins), and the six `NEXT_PUBLIC_FIREBASE_*` public Web-app settings
> (`API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`,
> `MESSAGING_SENDER_ID`, `APP_ID`) for the Firebase Phone Auth mobile gate. The
> Gmail App Password, `OTP_EMAIL_SECRET`, and any Firebase secret are secrets —
> never commit `client/web/.env(.local)`.
>
> **Env scoping — set every OTP var for BOTH Production and Preview**
> (user-directed 2026-12-08). Vercel scopes an environment variable to the
> environments you tick, and it applies a change only to builds made *after* it.
> A Preview deployment with the vars ticked for Production only has **none** of
> them, and then every login fails at once with the client's masked "Something
> went wrong on our side": the email-OTP request hop 502s on an unconfigured SMTP
> transport and the Google mint hop 500s on the missing `OTP_EMAIL_SECRET`. Tick
> Production **and** Preview for every var in the list above, then redeploy. The
> same list, set for Render only, is not a substitute: `QA_TEST_ACCOUNTS_ENABLED`
> lives in both dashboards and each side checks its own copy.
>
> **Ask the deployment what it can see:** `GET /api/diag/otp` reports
> `vercel_env`, the build commit, the resolved OTP store, and the variable NAMES
> it is missing — never a value. Sign it with the shared secret for the full
> report, including the SMTP host and the bridge host:
>
> ```sh
> TS=$(date +%s)
> SIG=$(printf 'otp-diag:%s' "$TS" | openssl dgst -sha256 -hmac "$OTP_EMAIL_SECRET" -hex | awk '{print $2}')
> curl -s "https://<deployment-host>/api/diag/otp?ts=$TS&sig=$SIG" | jq
> ```
>
> Without a signature it answers only outside Production (the `/login` banner
> under the form reads exactly this), so the live site gains no public surface.
>
> **5xx triage — which hop, which log line, which variable:**
>
> | Symptom | Hop | Log event / code | Fix |
> |---|---|---|---|
> | "Something went wrong" on **Continue** for a QA/`@aarvethu.local` address | request, QA gate | `otp_request_qa_flag_off`, code `QA_FLAG_OFF` | `QA_TEST_ACCOUNTS_ENABLED=true` **and** `NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED=true` on this environment, then redeploy |
> | Same, for any real address | request, config | `otp_request_config_missing`, `SMTP_NOT_CONFIGURED` / `OTP_STORE_NOT_CONFIGURED` | the variable named in the response `missing[]` |
> | Same, config present | request, delivery | `otp_smtp_send_failed`, `SMTP_AUTH_FAILED` (Gmail 535) / `SMTP_UNREACHABLE` | rotate the Google App Password (owner action) — a reset revokes it |
> | "Something went wrong" on **Verify**, or Google sign-in | session bridge | `go_bridge_transport_failed` + `BRIDGE_TIMEOUT` / `BRIDGE_TLS` / `BRIDGE_UNREACHABLE`, or `go_bridge_misconfigured` + `BRIDGE_SECRET_MISSING`, or `go_bridge_error` + `GO_BRIDGE_<status>` | `OTP_EMAIL_SECRET` (same value on Render), `API_INTERNAL_URL`/`NEXT_PUBLIC_API_URL` reachability; `QA_BYPASS_REFUSED` means Render's own `QA_TEST_ACCOUNTS_ENABLED` is off |
>
> **Visual QA on a production deployment:** set `QA_TEST_ACCOUNTS_ENABLED=true`
> and `NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED=true` on Vercel and
> `QA_TEST_ACCOUNTS_ENABLED=true` on Render. Only the five allowlisted accounts
> then accept the fixed `123456`; every other address keeps the real OTP path.
> `QA_TEST_ACCOUNTS_ENABLED` is read at request time, `NEXT_PUBLIC_*` is inlined
> at build time (so flip it before a deploy if the `/login` QA panel must show).
> The allowlisted login never calls Nodemailer: `/api/auth/email/otp/request`
> writes `123456` into the OTP store and answers 200. Both sides trim the flag
> and the SMTP values, so a trailing newline from a dashboard paste no longer
> turns the switch off.
>
> **Render env:** set `OTP_EMAIL_SECRET` to the *same* value; the server exposes
> only the `/auth/email/otp/mint` bridge. Remove the now-unused `SMTP_*` /
> `EMAIL_OTP_*` vars from the Render dashboard (`render.yaml` no longer declares
> the policy knobs). Set `FIREBASE_PROJECT_ID` for the student mobile gate
> (ID-token verification uses Google's public JWKS, so **no service-account
> key is required**); empty → the verify endpoint returns 503. `MOBILE_OTP_MOCK`/
> `mobileOTPMock` remain removed; the dev mock is now `OTP_MOCK_ENABLED`/
> `OTP_DEV_CODE` on `/auth/student/mobile/verify`, mirrored by the web
> (`NEXT_PUBLIC_OTP_MOCK_ENABLED`/`NEXT_PUBLIC_OTP_DEV_CODE`) and mobile
> (`AARVETHU_OTP_MOCK_ENABLED`/`AARVETHU_OTP_DEV_CODE`) clients. Firebase Console prerequisites: enable Authentication → Phone,
> authorize every `/login` + `/register` origin for reCAPTCHA, register the
> Android SHA-1/SHA-256 fingerprints, and configure APNs for iOS.
>
> **Local Go env:** `server/.env` must also carry the *same* `OTP_EMAIL_SECRET`
> as `client/web/.env` — the local Go process disables both mint bridges
> (`/auth/email/otp/mint`, `/auth/google/mint` → 503) when it is empty. `cmd/server`
> logs a log-only boot warning in that case, but a running API that predates the
> set value keeps returning 503 until it is restarted (the Go API does not
> hot-reload).
>
> **Cutover is flag-day:** pending OTPs in `platform.email_otps` survive (the
> table is shared), but requests in flight during the switch may 404 on the old
> Go routes — deploy Vercel before removing the server routes from the Render
> image. See `docs/server-architecture.md` §5.24.

> **Why not a full `--migrations-only` replay (2026-09-29 finding).** A full
> replay is *not* idempotent end-to-end: `037_drop_application_documents.sql`
> drops `admissions.application_documents`, but `010_indexes.sql` (masked by an
> earlier "already exists" on an earlier statement), `011_rls_policies.sql`,
> `013_rls_force.sql`, `015_fix_rls_uuid_cast.sql`, and `016_write_policies.sql`
> still reference it, so replaying from 001 against an already-migrated database
> hard-fails with `42P01 relation "admissions.application_documents" does not
> exist`. `--apply-pending` sidesteps this by touching only the migrations whose
> tracked objects are absent. Residual gap: a future migration that adds **no**
> guard-tracked object (e.g. a data backfill) is not seen by the object registry.
> Column-only migrations were the concrete instance of that gap until
> 2026-09-29 (see the incident below); they are now covered by
> `requiredColumns`. **Data-only migrations** are the current instance and are
> now covered by the `db/data_repairs.go` registry (below): `--verify` exits
> non-zero and `--apply-pending` schedules them alongside the schema migrations.
> Keep `requiredRelations`/`requiredFunctions`/`requiredEnumValues`/
> `requiredColumns` and `dataRepairs` in sync so every server-queried object and
> every production data repair is tracked.
>
> **Never edit a migration that has been applied — append a new one.** The
> runner sends each whole file as one implicit transaction and treats any
> `already exists` error as a whole-file skip, so statements appended to an
> applied file never execute on an already-migrated database. This is how
> `010_indexes.sql` silently lost 13 indexes and how `048`'s index was missed;
> `065_recreate_missing_indexes.sql` repairs them. Editing an applied file is
> also invisible in review (the changed file was already "applied").

**Migration release checklist (primary path, 2026-09-30).** There is no
deploy-time migration path; this is how every schema change ships.

> **Rule for every migration commit: never edit a migration that has been
> applied; append a new one.** The runner skips a whole file on the first
> `already exists`, so statements added to an applied file never run against an
> already-migrated database (the 010-index / 062-column drifts above). A schema
> change the server queries must also get a `requiredRelations` /
> `requiredFunctions` / `requiredEnumValues` / `requiredColumns` entry.

1. **Protected DDL run.** Never rely on `server/.env` alone to pick the target:
   the same DSN variables are also present on a developer machine, and
   `cmd/migrate` treats "already exists" as a skip, so a run against the wrong
   project can print *all migrations applied successfully* while production
   stays behind. Supply the owner DDL URI explicitly and name the host:

   ```bash
   cd server
   DB_DSN='postgresql://neondb_owner:...@...direct.../neondb?sslmode=require' \
   DB_MAINT_DSN='postgresql://neondb_owner:...@...direct.../neondb?sslmode=require' \
     go run ./cmd/migrate/ --migrations-only \
       --confirm-host='<direct-host>' --plan
   ```

   `--plan` lists the files that would run without executing. `--dsn-env=NAME`
   reads the DDL DSN from an explicit env var when you do not want to inline it.
   A remote DDL run **refuses to start** without `--confirm-host=<host>`, and
   refuses when the host does not match the DSN host.

2. **Apply** the pending files with the one-command, self-verifying path:

   ```bash
   cd server
   go run ./cmd/migrate/ --apply-pending --confirm-host='<direct-host>'
   ```

   `--apply-pending` reads the missing objects, applies exactly the migrations
   that create them in order, and re-runs `--verify`; it refuses to guess any
   object that has no migration mapping. The equivalent manual form is `--only`
   one file per run, in numeric order (split the enum files 050/056/060 from the
   migrations that use their labels). Every run prints a per-file
   `applied | skipped` line and a final `run complete applied=N skipped=M`; an
   all-skipped run is the signature of a wrong or already-current target.

   > **New owner-pool migration (2026-10-01): `071_audit_log_retention.sql`.**
   > Adds the audit-log retention guard trigger, the GUC-gated DELETE policy and
   > the SECURITY DEFINER `system.fn_prune_audit_log`; it routes through
   > `DB_MAINT_DSN` (`needsSuperuser`). `--apply-pending` schedules it because
   > its two functions are in `db.requiredFunctions`/`requiredObjectMigrations`.
   > The API's midnight scheduler is log-only if 071 has not been applied, so a
   > deploy that precedes this manual step still serves — run it from a developer
   > machine and `--verify`.

   > **New migration (2026-10-04): `072_landing_hero_image.sql`.** Creates
   > `system.landing_assets` (public SELECT + admin ALL RLS, no seed row). It is
   > not owner-pool. `--apply-pending` schedules it because the relation is in
   > `db.requiredRelations`/`requiredObjectMigrations`; `--verify` sees it.
   > Run `--only=072_landing_hero_image.sql --confirm-host=<host>` then
   > `--verify`, and restart the API. Until it ships, `GET /api/landing/hero`
   > returns a 500 and the client falls back to its static hero.

3. **Verify** before and after the release:

   ```bash
   cd server
   go run ./cmd/migrate/ --verify            # read-only; exits non-zero if behind
   ```

4. **Redeploy** the API (fresh pools) once `--verify` exits 0, per the restart
   rule below.

5. **Smoke** `GET /healthz` → 200, then the public catalog read and a login.

**`server/.env` must mirror the Render dashboard DSNs.** The local `.env` half of
the region-alignment runbook (below/§5) is easy to leave stale, which is how the
2026-09-27 incident stayed invisible locally. Treat `.env` and the dashboard as
one source of truth; confirm with the `target_host=` line the migrate tool logs.

**Restart the API across any schema change (required).** pgx pooled connections
can retain prepared-statement plans that a DDL/result-type change invalidates,
producing `ERROR: cached plan must not change result type` (SQLSTATE 0A000) and
500s on otherwise valid logins. The application pool now disables cached
prepared statements (`QueryExecModeExec`, `platform/db/postgres.go`), but the
operational rule still stands:

1. Deploy or stop application instances.
2. Run the intended migration.
3. Start/redeploy application instances with fresh pools.
4. Run login probes (`email/check`, partner login, student OTP login).
5. Never leave old application pool connections active across enum/type/
   result-shape migrations — other processes and tools may still cache plans.

Verification: the migrate tool's `printSummary` prints row counts (expect
`users: 6` after `--demo` on a project that had the 5 legacy rows,
`colleges: 3`, etc.), then:

```bash
curl https://<render-app>.onrender.com/api/colleges?limit=1   # → 200
```

**Startup schema guard (2026-09-26; log-only since 2026-09-30).** `cmd/server`
calls `db.VerifySchema` (`internal/platform/db/schema.go`) after connecting
Postgres and before binding the port. It checks every relation, database
function, migration-added enum label, and migration-added column the server
references; on any absence it **logs** the full missing list (with its
copy-pasteable remediation command) and **continues booting** — it no longer
exits non-zero (user-directed deviation, 2026-09-30). It converts the 2026-09-26
incident — a deploy running ahead of migrations produced
`relation "catalog.college_card_clicks" does not exist` (SQLSTATE 42P01) at
request time — into a loud boot-time warning; enforcement belongs to the manual
migration step, never to process startup. Keep the guard's
`requiredRelations` / `requiredFunctions` / `requiredEnumValues` /
`requiredColumns` lists in sync when a migration adds an object the server
queries. `requiredColumns` exists because a column added by `ALTER TABLE` is
invisible to the relation/function/enum checks (2026-09-29b incident below). The guard is now
**self-remediating**: `requiredObjectMigrations` maps every required object to
the migration that creates it, and on failure the error lists the pending files
in order as a copy-pasteable runbook — `RemediationHint` leads with `cd server`,
names the target with `--confirm-host=<host>` (without it `cmd/migrate` always
refuses a remote DDL run), prefers the one-command
`go run ./cmd/migrate/ --apply-pending --confirm-host=…`, gives the equivalent
per-file `--only=` commands in numeric order, and ends with the `--verify`
reminder. `PendingMigrations`, `RemediationHint`, and
`RequiredObjectMigration` are pure functions covered by unit tests;
`TestEveryRequiredObjectMapsToAMigration` proves every mapping names a real file
in `server/migrations`, and `TestRemediationHintIsExecutable` proves the printed
commands contain `cd server`, `--confirm-host=`, each pending file exactly once
in order, `--apply-pending`, and `--verify`. `--apply-pending` itself refuses to
guess any missing object that has no migration mapping.

**Data-only migrations (the `db/data_repairs.go` registry, 2026-09-30).** A
numbered, idempotent migration that heals rows but creates no schema object is
invisible to the relation/function/enum/column guard — which is exactly how
`067_public_college_profile_backfill.sql` was authored, never applied, and
skipped again when the 2026-09-30b remediation hint named only 068. The fix is
`server/internal/platform/db/data_repairs.go`: a `DataRepair` registry where
each entry names the migration `File`, an operator `Name`, and an `Applied` SQL
predicate that is true once the repair's effect is present. `MissingDataRepairs`
returns the pending files in numeric order; `MergePendingMigrations` unions them
with the object-mapped schema files; `DataRepairRemediationHint` prints the
same executable runbook as `RemediationHint`.

- `--verify` now runs `db.VerifySchema` **and** `MissingDataRepairs` and exits
  non-zero if either is pending. It is no longer a false green on a dark
  catalog. (Read-only; `--verify` remains the developer preflight, so the
  log-only boot rule for `cmd/server` is untouched.)
- `--apply-pending` unions both sets (`db.MergePendingMigrations`) and applies
  them in one ordered run (067 before 068), then re-verifies both.
- The predicate is scoped to the demo rows 067/seed write (the four hardcoded
  demo UUIDs), not `public_colleges > 0`, so a real deployment with no demo data
  — or a genuinely incomplete real college — never false-alarms.
- `data_repairs_test.go` enforces that every `File` exists under
  `server/migrations`; keep the registry in sync when a new data backfill ships.

**Dark-catalog observability (2026-09-30).** Beyond the guard, the empty-but-200
catalog is now loud on every surface: `cmd/server` logs a boot warning whose
remediation is derived from `db.MissingDataRepairs`; the request path logs a
throttled WARN when a public read returns zero rows
(`catalog.Service.noteEmptyPublicRead`, atomic-gated to once per 5 minutes);
`/healthz` carries an additive `catalog:{verified,public,dark}` block
(`db.ProbeDependencies`, memoized 60s, `status` stays `ok`); and the Vercel
server console warns once per ISR refresh on an empty rail
(`client/web/src/lib/public-catalog.ts`). Note the cache caveat below.

> **Incident record (2026-09-29) — binary required 063/064, production database
> at 062 *by number*; guard failed the deploy as designed.** Commits 56d05f8/16163c4 shipped
> `063_profile_completion_gate.sql` and `064_admin_config_tables.sql` into
> `server/migrations/` but migrations are a manual release step and nothing in
> the pipeline ran them, so Neon stayed behind. *(Corrected 2026-09-30: the
> "production was at 062" claim was false — 062's `admission_fee` column was
> never applied either; see the 2026-09-30 incident below.)* The boot guard found 5 missing
> objects — `catalog.fn_profile_completion` (063) and
> `system.{growth_levels,growth_metrics,profile_fields,profile_sections}` (064)
> — and exited non-zero, so Render aborted the deploy and kept the previous
> healthy instance (no request-time `42P01`, no downtime). The guard's printed
> hint was not executable as written: it omitted `cd server` and
> `--confirm-host=<host>`, so a copy-pasting operator hit a second failure.
>
> **Remediation:** read-only `go run ./cmd/migrate/ --verify` reproduced the
> exact 5 missing objects against the production DSN; `--migrations-only --plan`
> confirmed the order `063_…` then `064_…`; both were applied as separate runs
> (064 does `CREATE OR REPLACE FUNCTION catalog.fn_profile_completion_row`, which
> requires 063's object to exist first, and PostgreSQL cannot add an enum label
> and use it in one transaction). After the run `--verify` exits 0
> (`schema verification passed`). Both migrations are additive DDL plus one
> `completion_percent` backfill, so the old instance kept serving throughout; a
> redeploy then satisfies the documented restart-across-schema-changes rule.
>
> **Structural fix (same session):** `--apply-pending` collapses the
> hand-typed, correctly-ordered, correctly-targeted sequence into one command;
> the guard's hint now prints `cd server` + `--confirm-host`; the image ships
> `/bin/migrate` plus `migrations/`; and `render.yaml` runs the migration in its
> pre-deploy step so the schema and binary ship as one release. *(Superseded
> 2026-09-30: the pre-deploy step was removed and the image now ships only
> `/bin/server`; migrations run locally from a developer machine.)*

> **Incident record (2026-09-29b) — column-only migration invisible to the
> guard.** `GET /api/college/portal` returned 500
> `column "admission_fee" does not exist` (SQLSTATE 42703). The column is added
> only by `062_college_admission_fee.sql`. A read-only inspection of production
> Neon confirmed `catalog.college_admission.admission_fee` and its
> `ck_college_admission_application_fee` constraint were absent, and
> `go run ./cmd/migrate/ --verify` **passed** — because `VerifySchema` checked
> relations, functions and enum labels but not columns. `--apply-pending`
> therefore derived an empty file set and the pipeline never applied 062. The
> earlier "production database at 062" wording in the 2026-09-29 incident above
> was wrong: 062 creates no guard-tracked object, so the guard could not see it
> either way; production was at 062 *by number*, but 062's column was missing.
> Same queryAdmission code path also breaks public `GET /api/colleges/{id}`,
> `POST /api/payments` (admission_fee) and `PATCH /college/admission`.
>
> **Remediation:** apply the one file explicitly through the owner DDL role and
> direct (non-pooler) host, then re-verify:
> `go run ./cmd/migrate/ --only=062_college_admission_fee.sql --dsn-env=DB_MAINT_DSN --confirm-host=<direct-host>`
> (062 is now in `needsSuperuser` so the owner pool is selected even without
> `--dsn-env`), followed by `--verify` and a redeploy.
>
> **Structural fix (same session):** `requiredColumns` in
> `server/internal/platform/db/schema.go` tracks migration-added columns and
> `MissingSchemaObjects` now checks `pg_attribute` for each, so a column-only
> migration is visible to both the boot guard and `--apply-pending`;
> `requiredObjectMigrations` maps every column to its `ALTER` file. The honesty
> tests (`TestEveryRequiredObjectMapsToAMigration`,
> `TestPendingMigrationsOrdersAndDeduplicates`) cover the new key format.
> Separately, the 13 `010_indexes.sql` indexes and `048`'s index that were
> never applied (in-place edits to already-applied files) are recreated by
> `065_recreate_missing_indexes.sql`.

> **Incident record (2026-09-30) — boot guard blocked deploys; deploy-time
> triggers removed.** The 2026-09-29b column gap was never actually applied to
> production: `062_college_admission_fee.sql` (its `admission_fee` column + the
> `ck_college_admission_application_fee` constraint) was absent, and the same
> was true of the 14 indexes repaired by `065_recreate_missing_indexes.sql`
> (applied 2026-09-30: `applied=1 skipped=0` for both, verified by a direct
> read). The deploy-time guard then aborted a deploy that would otherwise have
> booted clean, blocking a healthy release. Per user direction, both deploy-time
> triggers were removed: `render.yaml`'s `preDeployCommand` was deleted and the
> server boot guard was demoted to log-only (it warns with the full remediation
> command, never exits). The manual migration checklist above is now the primary
> path. Out of scope and unaddressed: the latent `configschema` tagline
> allowlist entry (its column was dropped in 032).

> **Incident record (2026-09-30b) — the public catalog went dark with no
> error at all.** Every gated list endpoint returned **HTTP 200 with an empty
> body**: `GET /api/colleges`, `/colleges/categories`, `/colleges/facets`,
> `/colleges/stats` (`verified_colleges: 0`), `/colleges/sitemap` and
> `/colleges/cutoffs` all returned empty arrays/zeros, while
> `GET /api/colleges/{slug}` still returned the full profile — so the API looked
> healthy and the client rendered its normal "No verified colleges" empty state.
> Root cause: the 063/064 visibility gate lists a verified college only when
> `completion_percent = 100`, and production had been seeded **before** dd26925
> (which both added the gate and fixed `server/seed/seed.sql` so the four seeded
> verified colleges reach 100%). `seed.sql` is dev-only — its first statement
> TRUNCATEs the catalog and `platform.users` — so the matching data fix could
> never reach Neon (it would have deleted the real student/applications). Four
> verified colleges sat at 38–92% (empty `logo_url`/`image_url`, plus empty
> address/representative/placement/hostel/food for SASC/CUS), so zero cleared the
> gate. The API, DB and RLS were healthy; only the *data* the gate reads was
> missing, and nothing logged it.
>
> **Remediation (production-safe, non-destructive):
> `server/migrations/067_public_college_profile_backfill.sql`** backfills the
> four seeded verified colleges to 100% (idempotent `COALESCE`/`INSERT … WHERE
> NOT EXISTS`; a real college's console edits are never overwritten; NHCA stays
> the deliberately incomplete `submitted` example). At the time it had to be
> applied explicitly — a data-only backfill created no guard-tracked schema
> object, so `--verify` / `--apply-pending` could not discover it:
>
> ```bash
> cd server
> DB_DSN='postgresql://neondb_owner:...@...direct.../neondb?sslmode=require' \
> DB_MAINT_DSN='postgresql://neondb_owner:...@...direct.../neondb?sslmode=require' \
>   go run ./cmd/migrate/ --only=067_public_college_profile_backfill.sql --confirm-host='<direct-host>'
> go run ./cmd/migrate/ --verify
> ```
>
> **Correction (2026-09-30, follow-up):** 067 was authored but never applied to
> production, and the 2026-09-30b remediation hint printed only `--only=068_…`
> (the object guard cannot see a data-only file), so an operator following the
> hint applied 068 and left 067 unapplied — the dark catalog persisted. The
> `db/data_repairs.go` registry below closes this: `--verify` now exits
> non-zero on the pending 067 and `--apply-pending` schedules it before 068.
>
> Then redeploy/restart the API (§ restart rule) and smoke
> `curl -s https://<render-app>.onrender.com/api/colleges/stats` (`verified_colleges > 0`)
> and `curl -s 'https://<render-app>.onrender.com/api/colleges?limit=4'` (4 colleges).
> Triage query for a dark catalog (owner/any role): compare
> `SELECT count(*) FILTER (WHERE partner_status='verified' AND deleted_at IS NULL) AS verified,`
> `count(*) FILTER (WHERE partner_status='verified' AND deleted_at IS NULL AND completion_percent=100) AS public FROM catalog.colleges;`
>
> **Cache caveat:** `/colleges*` sends
> `Cache-Control: public, max-age=30, s-maxage=60, stale-while-revalidate=300`
> and the landing page is ISR `revalidate = 60`, so empty rails can persist for
> up to ~5 minutes after the data is repaired. Do not read that as "the fix
> failed"; re-check `GET /api/colleges/stats` and hard-reload.
>
> **Structural fixes (same session):** `printSummary` now prints
> `verified_colleges` and `public_colleges` so any migration run shows a dark
> catalog; `db.VisibilityCounts` + the pure `db.ShouldWarnPublicCatalog` make
> `cmd/server` log a loud boot warning ("public catalog is empty …") without
> blocking boot (log-only, same philosophy as the demoted schema guard); and
> `landing-view.tsx` no longer installs an empty ISR payload as authoritative
> `initialData` (an empty array is truthy in JS, so the 5-minute staleTime pinned
> the empty rails for the tab's lifetime and made a repaired backend look
> unshipped).
>
> **Structural fixes (follow-up, 2026-09-30):** the `db/data_repairs.go` registry
> makes the data-only 067 visible to `--verify`/`--apply-pending` (below); the
> boot warning's remediation is derived from `db.MissingDataRepairs`; the request
> path logs a throttled WARN on a zero-row public read
> (`catalog.Service.noteEmptyPublicRead`); `/healthz` carries an additive
> `catalog:{verified,public,dark}` block (`db.ProbeDependencies`, memoized 60s,
> `status` stays `ok`); and `lib/public-catalog.ts` warns once per ISR refresh on
> an empty rail.
>
> **Rule recorded:** `server/seed/seed.sql` is **dev-only** (it begins with
> `TRUNCATE`). Never run it against Neon. Production data repairs ship as a
> numbered, idempotent migration under `server/migrations/`.

> **Incident record (2026-09-30c) — the dark catalog survived two
> remediations because `--verify` had no expression for it.** Read-only
> production probes agreed the 2026-09-30b repair was still unapplied: `GET
> /healthz` returned `"catalog":{"verified":4,"public":0,"dark":true}`, `GET
> /api/colleges/stats` returned `verified_colleges: 0`, and `go run
> ./cmd/migrate/ --verify` failed at the schema guard on 13 missing objects —
> `068_incident_log.sql` was unapplied (it was authored in the same session and
> 067 was named only by the data-repair registry). The per-college matrix showed
> every hidden college (38/69/92/92%) with exactly the blank columns 067 writes,
> and `db.MissingDataRepairs` still reported `067_public_college_profile_backfill.sql`.
> This was not a code bug: RLS, the read-path filter, `system.profile_sections`
> parity, the local seed path and the client's empty-payload guard were all
> correct.
>
> **Remediation:** apply 067 + 068 in one ordered run through the owner DDL role
> (both are routed to the maintenance pool by `needsSuperuser`, and
> `--apply-pending` schedules 067 before 068), then re-verify and smoke-check:
>
> ```bash
> cd server
> DB_DSN='postgresql://neondb_owner:...@...direct.../neondb?sslmode=require' \
> DB_MAINT_DSN='postgresql://neondb_owner:...@...direct.../neondb?sslmode=require' \
>   go run ./cmd/migrate/ --apply-pending --confirm-host='<direct-host>'
> go run ./cmd/migrate/ --verify
> curl -s https://<render-app>.onrender.com/api/colleges/stats   # verified_colleges: 4
> curl -s https://<render-app>.onrender.com/healthz              # catalog:{verified:4,public:4,dark:false}
> ```
>
> Then hard-reload after the cache caveat above; no API restart is needed (only
> data changed).
>
> **Follow-on finding (`070_repair_sasc_placement.sql`):** after 067 the catalog
> was still partially dark — `verified: 4, public: 3`. SASC held a *placeholder*
> `catalog.college_placement` row whose every column was NULL, and 067 §6 repairs
> placement with `INSERT … WHERE NOT EXISTS`, so the existing row was never
> touched and completion check #8 (`avg_package > 0`) left SASC at 92%. (067's
> fixes elsewhere were correct; only its placement step had this insert-only
> blind spot.) 070 heals the existing row in place with the correct
> un-force → UPDATE → recompute → re-force window, is idempotent, mirrors 067
> §6/seed, and is registered as a tracked data repair so `--verify` fails and
> `--apply-pending` schedules it. The claim that "067 is sufficient" was wrong;
> the general lesson is that an `INSERT … WHERE NOT EXISTS` repair must also
> handle a pre-existing placeholder row.
>
> **Structural fix (the missing release gate):** `--verify` was the documented
> preflight but could only see schema objects and a demo-UUID-scoped data repair
> — it had no expression for "the public catalog returns zero colleges", which is
> how this outage survived two remediations. `cmd/migrate --verify` now calls
> `db.VisibilityCounts` + the pure `db.ShouldWarnPublicCatalog(verified, public)`
> and, when `verified > 0 && public == 0`, logs ERROR, prints
> `db.DarkCatalogRemediationHint` (which names the hidden colleges via
> `db.HiddenVerifiedColleges`, prints the triage SQL, the `--apply-pending`
> runbook and the cache caveat) and exits non-zero. An empty platform (0/0) and a
> legitimately incomplete single college never trip it; `--verify` is a manual
> preflight, so a non-zero exit does not gate deploys (AGENTS §3.10 intact).
> `db/data_repairs.go` keeps scheduling specific repairs only — the general
> catalog invariant lives in `catalog_visibility.go`.
>
> **Latent trap removed (`069_recompute_profile_completion.sql`):** 067 §8
> re-forces RLS before its §9 recompute, so §9's `UPDATE` matched 0 rows and did
> nothing (FORCE binds even the owner, and a migration has no
> `app.current_college_id`). Values were correct only because the 063 triggers
> recomputed during 067 §§4–7b — an unstated dependency. 069 recomputes with the
> correct un-force → UPDATE → re-force window, is idempotent, and is routed to the
> owner pool by `needsSuperuser`. This removes a trap for the next repair; it is
> not what ended the outage (drift was measured at 0 rows).


> **Incident record (2026-09-27) — binary ahead of the production database ⇒ old
> instance keeps serving.** A deploy whose binary referenced migrations
> 058–061 (`catalog.fn_college_applicant_profile`, `catalog.college_invoices`,
> `catalog.college_growth_unlocks`, `catalog.fn_record_growth_unlock`, the
> `growth_bonus` wallet label) hit the boot guard against a database still at
> 057. Render correctly failed the deploy and kept the previous healthy
> instance, so Vercel (client at HEAD) received the pre-337fc78
> `growth.levels[]` payload → `normalizePortal` filled `tiers: []` → the
> "Growth tiers unavailable" empty state. Two symptoms, one cause: release
> skew. The dangerous part was remediation, not detection — `cmd/migrate`
> treats "already exists" as a skip, so running it with a `server/.env` that
> pointed at a *different* project would have reported success while production
> stayed broken. The `--verify` / `--plan` / `--confirm-host` harness above and
> the guard's pending-migration hints exist so the next operator cannot
> mis-target the fix. Evidence: `go run ./cmd/migrate/ --verify` exits 0 against
> the production `server/.env` DSN; `--plan` lists the migration set; a remote
> DDL run without `--confirm-host` aborts before connecting.

> **Incident correction (2026-09-26).** The same investigation found Neon was
> missing `050_guidance_lead_enums.sql` and `051_guidance_lead_marketplace.sql`
> too — not only 056/057. Absent were the `signup_bonus` / `contact_unlock` /
> `acquired` enum labels and `crm.fn_grant_signup_credits`,
> `crm.fn_guide_profile_signup_bonus`, and `crm.fn_acquire_lead`, which back
> student/consultant opening credits and guidance lead acquisition. Both were
> re-applied through the owner maintainer connection (`--only` routes 050/051 to
> the `DB_MAINT_DSN` pool):
>
> ```bash
> cd server
> go run ./cmd/migrate/ --only=050_guidance_lead_enums.sql
> go run ./cmd/migrate/ --only=051_guidance_lead_marketplace.sql
> ```
>
> They are two separate runs because 050's enum labels must commit before 051
> can use them. After migration, `db.VerifySchema` passes against Neon.
>
> **Verification lesson.** An unauthenticated `GET /api/college/sponsor`
> returning `401 {"error":"unauthorized"}` does **not** prove the table exists:
> the handler (`internal/domain/sponsor/handler.go`) rejects the caller through
> `phttp.RequireRole` before any SQL runs. (Before 2026-09-28 this probe returned
> `403 {"error":"college role required"}`; role gates now answer 401 for an
> absent identity so the client can refresh.) Prove a schema-dependent read with
> an authenticated role session or a DB-level probe under the matching RLS
> context.

---

## 6. Realtime (WebSocket) behind Vercel

The chat/notification realtime channel is one WebSocket per tab:
`GET /api/ws?ticket=…`, proxied through the same `/api/:path*` rewrite as the REST
API (`server-architecture.md §5.6a`). The client fetches a one-time ticket via
`POST /api/ws/ticket` (cookie auth + CSRF) and opens the socket with it.

Vercel's edge proxy caps proxied HTTP requests at ~10s, but WebSockets are an upgrade
(not a timed request) and are proxied through rewrites, so the channel is not cut short.
The server emits a browser-visible `{"type":"hb"}` data frame alongside each 25s
protocol ping. The client treats 60s without any data frame as a dead connection and
reconnects; protocol pong frames alone cannot satisfy this check because browsers do
not expose them to JavaScript.

`GET /healthz` reports live `postgres.latency_ms` and `valkey.latency_ms` values as
well as their status. Compare these after deployment with the expected Render
Singapore / Neon and Aiven ap-south-1 placement; the server logs the same probe once
at startup. The endpoint returns 503 when either dependency probe fails.

**If a proxy refuses the WebSocket upgrade** (or Valkey pub/sub is down), the client
degrades automatically: the engagement hooks' `refetchInterval` becomes
`realtimeHealthy() ? false : <old interval>`, restoring the previous short-interval
polling with no code change and no regression.

**Direct-to-Render escape hatch:** set `NEXT_PUBLIC_WS_URL` in the Vercel dashboard to
the Render origin (e.g. `wss://<render-app>.onrender.com/api/ws`). This works
immediately because the handshake is authenticated by the one-time ticket, not by
cookies — no `SameSite=None` change is required.

Set `CORS_ORIGINS`/`WS_ORIGINS` on Render to include the Vercel app origin so the
handshake's Origin check passes.

---

## 7. Local dev

```bash
./start-dev.sh
```

`docker-compose.yml` is local-dev only — PostgreSQL 16 + Valkey 8 + MinIO
(standing in for R2 via `R2_ENDPOINT=http://localhost:9000/aarvethu-documents`).
See its header comment. Cloud topology is this document.

`start-dev.sh` owns the host Go API and Next.js processes. It waits for
Postgres, Valkey, `/healthz`, and the frontend in that order; it exits rather
than leaving a frontend proxying to an absent `:8080` API. Host logs are written
to `/tmp/aarvethu-api.log` and `/tmp/aarvethu-web.log`. Stop an existing process
on ports `3000` or `8080` before invoking it. Because this command starts local
Docker dependencies, it supplies local DB, Valkey, MinIO, and client rewrite
values as process environment overrides; it does not modify cloud values stored
in ignored `.env` files.

> **Note:** `server/.env` may hold cloud (Neon) DSNs. The migrate tool now takes
> `--local`, which force-overrides both DB DSNs with the Docker endpoints below
> regardless of the file, so `go run ./cmd/migrate --reset --local` is always
> safe. Without `--local`, a bare migrate run **would target the DSNs in
> `server/.env`** — including Neon. Prefer `--local` over editing `.env`.
> To restore **local dev** manually, `server/.env` needs these working local
> DSNs (the file is gitignored, so the old values are not in git). Paste these back:
>
> ```env
> ENV=development
> DB_DSN=postgres://aarvethu_app:aarvethu@localhost:5432/aarvethu?sslmode=disable
> DB_MAINT_DSN=postgres://aarvethu:aarvethu@localhost:5432/aarvethu?sslmode=disable
 > VALKEY_ADDR=localhost:6379
 > VALKEY_PASSWORD=
 > VALKEY_TLS=false
> R2_ACCOUNT_ID=local-minio
> R2_ACCESS_KEY=aarvethu
> R2_SECRET_KEY=aarvethu-minio-secret
> R2_ENDPOINT=http://localhost:9000/aarvethu-documents
> CORS_ORIGINS=http://localhost:3000,http://localhost:3001
> ```
>
> (MinIO credentials match `docker-compose.yml` `minio` + `minio-init`.)

## 8. Incident pipeline operations (2026-09-30)

**Apply 068 (once, on the owner DSN):**

```
cd server
DB_DSN=<owner-direct-dsn> DB_MAINT_DSN=<owner-direct-dsn> \
  go run ./cmd/migrate/ --only=068_incident_log.sql --confirm-host=<host-of-that-DSN>
go run ./cmd/migrate/ --verify
```

**Monthly partition (manual, per AGENTS §3.10).** 068 pre-creates 13 month
partitions plus a DEFAULT. `cmd/server` logs a log-only warning when the newest
partition is < 30 days from its horizon or the DEFAULT is non-empty. Add the
next month as a NEW appended migration (never edit 068):

```sql
CREATE TABLE IF NOT EXISTS system.incident_log_yYYYYmMM
  PARTITION OF system.incident_log
  FOR VALUES FROM ('YYYY-MM-01 00:00:00+00') TO ('YYYY-MM+1-01 00:00:00+00');
```

If the DEFAULT already holds rows, move them out with the definer remedy:

```sql
SELECT system.fn_split_incident_default();
```

**Retention / archival.** `cmd/cleanup` runs `runIncidentMaintenance` on its
existing schedule: partitions older than `INCIDENT_ARCHIVE_AFTER_DAYS` (30) are
gzipped to R2 under `incidents/YYYY/MM/incidents-<partition>.jsonl.gz`, verified
by re-read (and skipped if the object already exists), then incidents older than
`INCIDENT_RETENTION_DAYS` (90) are pruned via `system.fn_prune_incidents` (whole
expired partitions are DROPped). A non-zero exit from the archive step is
non-fatal and logged; pruning still runs.

**Triaging a user-quoted reference.** A user reports `ERR-XXXXXXXX` (or a
screenshot of the friendly panel). Search that code in
`/admin/dashboard?tab=incidents`; the row carries the `request_id` that joins to
the Render log line (`{"msg":"request failed","incident_code":"ERR-…",
"request_id":"…"}`). 5xx log lines intentionally omit the response body; the
sanitized message lives on the incident row.
