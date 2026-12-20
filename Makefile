# AARVETHU — one gate for "done". `make verify` must exit 0 before a change
# is reported complete. A harness without this toolchain runs the same gate as
# `.github/workflows/verify.yml` — see AGENTS.md §7.
SHELL := /bin/bash

# The API type-contract generator (AGENTS.md §3.15). No generator is wired in
# this repo yet, so both stay empty and `gen-types` only says so; set
# GEN_TYPES to the command and GENERATED to its committed outputs to turn the
# target into a drift gate.
GEN_TYPES ?=
GENERATED ?=

.PHONY: verify verify-all gen-types contracts contracts-check test-backend test-frontend deps \
	verify-probe verify-migrations verify-go verify-web verify-mobile verify-db graphify \
	db-verify verify-integration

# The gate (AGENTS.md §4, §7): generated artifacts in sync -> backend ->
# frontend. `verify-all` is the same chain under the name older docs use, so
# both spellings stay true.
verify: gen-types contracts-check test-backend test-frontend
verify-all: verify

# 0b) Go → TypeScript contract. `cmd/contractgen` derives
# shared/contracts/gateway-contracts.ts from the Go error codes and DTOs;
# contracts-check regenerates into a temp copy and fails when the committed file
# is stale (AGENTS.md §9.3). It needs no database, so it belongs to the local
# gate.
contracts:
	@cd server && go run ./cmd/contractgen

contracts-check:
	@tmp="$$(mktemp)"; cp shared/contracts/gateway-contracts.ts "$$tmp"; \
	if ! (cd server && go run ./cmd/contractgen); then rm -f "$$tmp"; exit 1; fi; \
	if ! diff -u "$$tmp" shared/contracts/gateway-contracts.ts; then \
		echo "contracts-check FAILED: shared/contracts/gateway-contracts.ts was stale — run 'make contracts' and commit the result" >&2; \
		rm -f "$$tmp"; exit 1; \
	fi; \
	rm -f "$$tmp"; \
	echo "contracts-check OK"

# 0c) Integration + E2E bootstrap. Both run against a THROWAWAY PostgreSQL and
# Valkey (AGENTS.md §9.1) and never against a shared database. db-verify
# rebuilds `aarvethu_verify` locally; in CI the same target creates it on the
# service container.
INTEGRATION_DB ?= aarvethu_verify
# The runtime role the migrations grant to (non-BYPASSRLS), so the suites exercise
# RLS exactly as production does; the owner DSN is for fixtures and assertions.
INTEGRATION_DB_DSN ?= postgres://aarvethu_app:aarvethu_app@localhost:5432/$(INTEGRATION_DB)?sslmode=disable
INTEGRATION_DB_OWNER_DSN ?= postgres://neondb_owner:neondb_owner@localhost:5432/$(INTEGRATION_DB)?sslmode=disable
INTEGRATION_VALKEY_ADDR ?= 127.0.0.1:6379

db-verify:
	@INTEGRATION_DB="$(INTEGRATION_DB)" ./scripts/bootstrap-test-db.sh

verify-integration: db-verify
	@cd server && INTEGRATION_DB_DSN="$(INTEGRATION_DB_DSN)" \
		INTEGRATION_DB_OWNER_DSN="$(INTEGRATION_DB_OWNER_DSN)" \
		INTEGRATION_VALKEY_ADDR="$(INTEGRATION_VALKEY_ADDR)" \
		go test -tags=integration -count=1 ./internal/integration/...

# 0) API type contract. Payload types are hand-maintained in
# client/*/src/lib/api-client.ts, so this target proves nothing on its own and
# is never reported as "types are in sync". With GEN_TYPES + GENERATED set it
# regenerates and fails when a committed generated file is out of date.
gen-types:
	@gen_types='$(GEN_TYPES)'; generated='$(GENERATED)'; \
	if [ -z "$$gen_types" ]; then \
		echo "gen-types: no API type generator is wired — payload types are hand-maintained in client/*/src/lib/api-client.ts"; \
		echo "gen-types: set GEN_TYPES and GENERATED to make this a drift gate (AGENTS.md §3.15)"; \
	elif [ -z "$$generated" ]; then \
		echo "gen-types FAILED: GEN_TYPES is set but GENERATED lists no path to diff" >&2; \
		exit 1; \
	else \
		echo "+ $$gen_types"; \
		$$gen_types || exit 1; \
		git diff --exit-code -- $$generated || { \
			echo "gen-types FAILED: generated files are out of date — commit the regenerated output" >&2; \
			exit 1; \
		}; \
		echo "gen-types OK"; \
	fi

# 1) Backend: migration hygiene, then build, vet and test every package in
# server/ (module github.com/aarvethu/server). No database is needed — the
# DB-backed checks are the separate, manual `--verify` / `cmd/rls_test` runs
# (§3.4, §3.10).
test-backend: verify-migrations verify-go

# 2) Frontend: the shipped web client and the mobile app — typecheck, lint,
# tests, build. `client/updatedwebui` is the reference prototype and stays out
# of the gate (§7).
test-frontend: verify-web verify-mobile

# Install each npm client once from its committed lockfile. CI and a fresh
# clone both call this; a warm local tree skips it.
deps:
	@[ -d client/web/node_modules ] || (cd client/web && npm ci)
	@[ -d client/mobile/node_modules ] || (cd client/mobile && npm ci)

# Which verification runner is this harness? TERMINAL = the Go/Node toolchain
# is here, so run `verify` before reporting done. REMOTE = no go/node/npx
# here (a phone or web chat agent): push and read the `Verify` run instead —
# never fake a local pass, and never call a skip green (AGENTS.md §7).
verify-probe:
	@ok=1; for c in go node npx; do command -v "$$c" >/dev/null 2>&1 || ok=0; done; \
	if [ "$$ok" = 1 ]; then \
		echo "TERMINAL: run 'make verify' before reporting done"; \
	else \
		echo "REMOTE: do not run the gate here — push and read the 'Verify' run"; \
	fi

# Every migration file has a unique numeric prefix (AGENTS.md §3.10). A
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

# Go: build, vet and test every package in server/.
verify-go:
	cd server && go build ./... && go vet ./... && go test -count=1 ./...

# Web platform build, typecheck, lint and unit tests (App Router in
# `client/web`). `next build` runs FIRST because it writes the gitignored
# `next-env.d.ts` that declares the `*.jpg`/`*.webp` imports and the `next/*`
# globals; a fresh clone's `tsc --noEmit` cannot resolve an asset import before
# that file exists. Public payloads fall back to null when the API is
# unreachable, so the build needs no database and no deployment secrets.
# `npm test` is Node's built-in test runner over the pure-logic `*.test.ts`
# files (no extra dependency); Node ≥ 22 strips their TS types.
verify-web:
	cd client/web && npm run build && npx tsc --noEmit && npm run lint && npm test

# Mobile typecheck, lint, unit tests and the release JS bundle budget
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
