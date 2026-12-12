# AARVETHU — one gate for "done". `make verify-all` must exit 0 before a change
# is reported complete. A harness without this toolchain runs the same gate as
# `.github/workflows/verify.yml` — see AGENTS.md §7.
SHELL := /bin/bash

.PHONY: verify-all verify-probe verify-migrations verify-go verify-web verify-mobile verify-db graphify

verify-all: verify-migrations verify-go verify-web verify-mobile

# 0) Which verification runner is this harness? TERMINAL = the Go/Node toolchain
# is here, so run `verify-all` before reporting done. REMOTE = no go/node/npx
# here (a phone or web chat agent): push and read the `Verify` run instead —
# never fake a local pass, and never call a skip green (AGENTS.md §7).
verify-probe:
	@ok=1; for c in go node npx; do command -v "$$c" >/dev/null 2>&1 || ok=0; done; \
	if [ "$$ok" = 1 ]; then \
		echo "TERMINAL: run 'make verify-all' before reporting done"; \
	else \
		echo "REMOTE: do not run the gate here — push and read the 'Verify' run"; \
	fi

# 1) Every migration file has a unique numeric prefix (AGENTS.md §3.10). A
# duplicate means two changes race the same slot, so "apply in numeric order"
# stops being decidable. A gap is allowed; a duplicate never is.
verify-migrations:
	@prefixes="$$(ls server/migrations/*.sql | xargs -n1 basename | sed 's/_.*//')"; \
	dups="$$(printf '%s\n' "$$prefixes" | sort | uniq -d)"; \
	if [ -n "$$dups" ]; then \
		echo "verify-migrations FAILED: duplicate prefix(es): $$dups" >&2; \
		exit 1; \
	fi; \
	echo "verify-migrations OK ($$(printf '%s\n' "$$prefixes" | wc -l | tr -d ' ') files)"

# 2) Go: build, vet and test every package in server/ (module
# github.com/aarvethu/server). No database is needed — the DB-backed checks are
# the separate, manual `--verify` / `cmd/rls_test` runs (§3.4, §3.10).
verify-go:
	cd server && go build ./... && go vet ./... && go test -count=1 ./...

# 3) Web platform build, typecheck and lint (App Router in `client/web`).
# `next build` runs FIRST because it writes the gitignored `next-env.d.ts` that
# declares the `*.jpg`/`*.webp` imports and the `next/*` globals; a fresh clone's
# `tsc --noEmit` cannot resolve an asset import before that file exists.
# Public payloads fall back to null when the API is unreachable, so the build
# needs no database and no deployment secrets.
verify-web:
	cd client/web && npm run build && npx tsc --noEmit && npm run lint

# 4) Mobile typecheck, lint, unit tests and the release JS bundle budget
# (client/mobile). `scripts/configure.js` runs from each `pre*` hook and writes
# the generated config from env, so none of these need a committed keystore.
verify-mobile:
	cd client/mobile && npm run typecheck && npm run lint && npm test -- --runInBand \
		&& node scripts/bundle-budget.js

# Optional schema gate: read-only `--verify` against the configured database. It
# needs server/.env (or an exported DB_DSN) and grows no pass out of a missing
# DSN — "SKIPPED" is not green.
verify-db:
	@cd server && { set -a; [ -f .env ] && . ./.env >/dev/null 2>&1; set +a; }; \
	if [ -z "$$DB_DSN" ]; then \
		echo "verify-db SKIPPED: DB_DSN unset — not a pass"; \
	else \
		go run ./cmd/migrate/ --verify; \
	fi

graphify:
	graphify update .
