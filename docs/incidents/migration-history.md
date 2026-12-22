# Migration incident history (2026-09-29 / 2026-09-30)

Archived 2026-12-21 from `AGENTS.md` §3.10. These incidents explain why
migrations are manual, append-only and verified by a column-aware guard. The
canonical runbook remains `docs/DEPLOYMENT.md` §5 and the architecture detail
remains `docs/server-architecture.md` §5.17 and §5.17a. Historical context only —
it is not permission to add bypasses.

## 2026-09-29 — deploy guard failed when production was behind

The API binary required migrations 063/064 while production was behind by
number (063/064 missing). The boot schema guard failed the deploy as designed.
This led to the decision that migrations are manual and never run at deploy
time.

## 2026-09-29b — column-aware guard

`db.requiredColumns` plus a `pg_attribute` check closed the blind spot where a
column-only migration (`ALTER TABLE ADD COLUMN`, e.g. 062's `admission_fee`) was
invisible to the relation/function/enum guard, so `--verify` passed while
`GET /college/portal` 500'd with SQLSTATE 42703. Migration 062 now also routes
through the owner pool (`needsSuperuser`). `065_recreate_missing_indexes.sql`
recreates the 14 indexes lost to in-place edits of already-applied files. The
rule became explicit: **never edit an applied migration; append a new one.**

## 2026-09-30 — guard demoted to log-only

The 062 column and the 14 `065` indexes were still absent in production and the
guard (then fatal) blocked a healthy deploy. Both were applied manually
(`applied=1 skipped=0`), `render.yaml`'s `preDeployCommand` was deleted, and the
guard was demoted to log-only (`cmd/server` calls `db.VerifySchema`, logs
remediation and continues booting). The earlier "production was at 062" wording
was false and is corrected in `docs/DEPLOYMENT.md` §5. Out of scope: the latent
`configschema` tagline allowlist entry (column dropped in 032).

## 2026-09-30b — public catalog dark, no error

The 063/064 `completion_percent = 100` gate hid every verified college because
production was seeded before dd26925 and `seed/seed.sql` (dev-only, starts with
`TRUNCATE`) could never repair Neon. All gated list endpoints returned HTTP 200
with empty arrays; detail pages still worked; nothing logged it.

- `067_public_college_profile_backfill.sql` became the production-safe,
  idempotent data repair, tracked by the `db/data_repairs.go` registry so
  `--verify` exits non-zero until applied and `--apply-pending` schedules it
  alongside 068.
- To end the silence: `printSummary` prints `verified_colleges` vs
  `public_colleges`; `cmd/server` logs a boot warning via
  `db.VisibilityCounts` / `db.ShouldWarnPublicCatalog` (log-only) with
  remediation from `db.MissingDataRepairs`; the request path logs a throttled
  WARN when a public read returns zero rows (`catalog.Service.noteEmptyPublicRead`);
  `/healthz` carries an additive `catalog:{verified,public,dark}` block
  (`db.ProbeDependencies`, memoized 60s, never degrades `status`); the Vercel
  server console warns once per ISR refresh on an empty rail
  (`lib/public-catalog.ts`); `landing-view.tsx` no longer latches an empty ISR
  payload as `initialData`.
- **Data-repair registry (2026-09-30b fix):** `db/data_repairs.go` tracks
  data-only, idempotent repairs that create no schema object. Each entry names
  the migration file and an `Applied` SQL predicate; `MissingDataRepairs`
  returns pending files and `--verify` exits non-zero on one. Initial entries:
  067 (`067_public_college_profile_backfill.sql`) and 070
  (`070_repair_sasc_placement.sql`), each scoped to the demo rows it writes so a
  real incomplete college never false-alarms. `data_repairs_test.go` enforces
  that every `File` exists under `server/migrations`.
- **Rule:** `seed/seed.sql` is dev-only — never run it against Neon; production
  data repairs ship as a numbered migration.

## 2026-09-30c — dark-catalog `--verify` gate and 069/070 repairs

`--verify` is the release preflight, but it could only see schema objects and a
demo-scoped data repair — no expression for "the public catalog returns zero
colleges", which is how the 2026-09-30b outage survived two remediations. It now
also calls `db.VisibilityCounts` + the pure `db.ShouldWarnPublicCatalog` and, on
`verified > 0 && public == 0`, logs the hidden colleges
(`db.HiddenVerifiedColleges`), prints `db.DarkCatalogRemediationHint` (triage
SQL, `--apply-pending` runbook, cache caveat) and exits non-zero. `(0,0)` and a
legitimately incomplete single college never trip it; `--verify` is manual, so a
non-zero exit does not gate deploys. `db/data_repairs.go` schedules specific
repairs only — the general catalog invariant lives in `catalog_visibility.go`
and must not move into the registry.

`069_recompute_profile_completion.sql` (owner-pool via `needsSuperuser`)
removes 067 §9's latent FORCE-RLS no-op with a correct un-force → UPDATE →
re-force window, and `070_repair_sasc_placement.sql` (same routing, also a
tracked data repair) heals SASC's placeholder placement row that 067 §6's
insert-only guard skipped — the reason production was still partially dark
(verified 4, public 3) after 067.

## Related maintenance (not the 2026-09-30 incidents)

- **One-command remediation:** `cmd/migrate --apply-pending` unions
  `db.MissingSchemaObjects` and `db.MissingDataRepairs`
  (`db.MergePendingMigrations`, numeric order), applies exactly the resolved
  files through `runFiles`/`needsSuperuser`, then re-verifies both.
- **Server image ships ONLY the API:** `server/Dockerfile` builds just
  `/bin/server`; it does not build `/bin/migrate` or copy `migrations/`, so no
  Render command can run a migration even if configured.
- **Audit-log retention (later revision):** migration
  `096_v4_audit_log_retention.sql` (V4.0 §13) superseded `071`'s 7-day purge.
  Financial, consent, credit, moderation and authentication rows are permanent;
  non-sensitive operational rows prune only after the configured window
  (`AUDIT_LOG_RETENTION_DAYS`, min 30, default 1 year). UPDATE remains forbidden
  everywhere. See `docs/db-schema.md` §1.5 and `docs/server-architecture.md`
  §5.20.
