#!/usr/bin/env bash
# start-dev.sh — starts all AARVETHU services for local development.
# Docker owns dependencies; this script owns only the Go API and Next.js child
# processes, and never exposes the client before the API health check passes.
set -euo pipefail

WORKSPACE="$(cd "$(dirname "$0")" && pwd)"
API_LOG="${TMPDIR:-/tmp}/aarvethu-api.log"
WEB_LOG="${TMPDIR:-/tmp}/aarvethu-web.log"
SERVER_PID=""
CLIENT_PID=""

# Local-only HMAC secret for the Next → Go session-mint bridge, generated fresh
# on each launch and exported to BOTH processes below, so dev logins never
# depend on — or reach — a deployed API. Nothing is stored in the repo.
DEV_OTP_EMAIL_SECRET="$(openssl rand -hex 32)"
export DEV_OTP_EMAIL_SECRET

cleanup() {
  local status=$?
  trap - EXIT INT TERM
  for pid in "$CLIENT_PID" "$SERVER_PID"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  for pid in "$CLIENT_PID" "$SERVER_PID"; do
    if [[ -n "$pid" ]]; then
      wait "$pid" 2>/dev/null || true
    fi
  done
  exit "$status"
}

fail() {
  echo "  ✗ $1" >&2
  if [[ -f "$API_LOG" ]]; then
    echo "  API log: $API_LOG" >&2
    tail -n 40 "$API_LOG" >&2 || true
  fi
  exit 1
}

wait_for_command() {
  local label=$1
  shift
  for _ in {1..60}; do
    if "$@" >/dev/null 2>&1; then
      echo "  ✓ $label"
      return 0
    fi
    sleep 0.5
  done
  return 1
}

wait_for_http() {
  local label=$1
  local url=$2
  local pid=$3
  for _ in {1..60}; do
    if ! kill -0 "$pid" 2>/dev/null; then
      return 1
    fi
    if curl --connect-timeout 1 --max-time 2 -fsS "$url" >/dev/null; then
      echo "  ✓ $label"
      return 0
    fi
    sleep 0.5
  done
  return 1
}

port_is_in_use() {
  ss -ltn "( sport = :$1 )" | grep -q ":$1"
}

trap cleanup EXIT
trap 'exit 130' INT TERM

echo "▶ AARVETHU dev startup — $(date)"
cd "$WORKSPACE"

if port_is_in_use 3000; then
  echo "  ✗ Port :3000 is already in use. Stop the existing Next.js process before running this launcher." >&2
  echo "    If a stray \`npm run dev\` holds :3000, do NOT start a second one: Next.js" >&2
  echo "    silently moves it to :3001 and the two share client/web/.next, clobbering" >&2
  echo "    each other's chunks (404s on main-app.js / app-pages-internals.js / page.css)." >&2
  echo "    Stop it first, then rerun this launcher — or run \`npm run dev\` once in client/web." >&2
  exit 1
fi
if port_is_in_use 8080; then
  echo "  ✗ Port :8080 is already in use. Stop the existing API process before running this launcher." >&2
  exit 1
fi

echo "▶ Starting Docker (PostgreSQL + Valkey + MinIO)…"
docker compose up -d

echo "▶ Verifying PostgreSQL…"
wait_for_command "PostgreSQL ready on :5432" docker exec aarvethu-postgres pg_isready -U aarvethu -d aarvethu \
  || fail "PostgreSQL did not become ready — check: docker logs aarvethu-postgres"

echo "▶ Verifying Valkey…"
wait_for_command "Valkey ready on :6379" docker exec aarvethu-valkey valkey-cli ping \
  || fail "Valkey did not become ready — check: docker logs aarvethu-valkey"

echo "▶ Starting Go backend on :8080…"
(
  cd "$WORKSPACE/server"
  # This launcher owns local Docker dependencies, so its process environment
  # deliberately takes precedence over cloud values in server/.env.
  export ENV=development
  export DB_DSN='postgres://aarvethu_app:aarvethu@localhost:5432/aarvethu?sslmode=disable'
  export DB_MAINT_DSN='postgres://aarvethu:aarvethu@localhost:5432/aarvethu?sslmode=disable'
  export VALKEY_ADDR='localhost:6379'
  export VALKEY_PASSWORD=''
  export VALKEY_TLS=false
  export R2_ACCOUNT_ID=local-minio
  export R2_ACCESS_KEY=aarvethu
  export R2_SECRET_KEY=aarvethu-minio-secret
  export R2_ENDPOINT='http://localhost:9000/aarvethu-documents'
  export CORS_ORIGINS='http://localhost:3000,http://localhost:3001'
  # Shared with the Next app's OTP routes (same value both sides, local only).
  export OTP_EMAIL_SECRET="$DEV_OTP_EMAIL_SECRET"
  exec go run ./cmd/server/
) >"$API_LOG" 2>&1 &
SERVER_PID=$!

echo "▶ Verifying backend…"
wait_for_http "Backend healthy on :8080" "http://localhost:8080/healthz" "$SERVER_PID" \
  || fail "Backend did not become healthy"

echo "▶ Starting Next.js frontend on :3000…"
(
  cd "$WORKSPACE/client/web"
  # Keep the same-origin /api rewrite pointed at the local Go process, even
  # when this developer's ignored .env contains production deployment values.
  export NEXT_PUBLIC_API_URL='http://localhost:8080/api'
  export NEXT_PUBLIC_APP_ENV=development
  export NEXT_PUBLIC_SITE_URL='http://localhost:3000'
  export NEXT_PUBLIC_WS_URL=''
  # The email-OTP routes live in this Next app, so their server-side deps must
  # also stay local: the signed session-mint bridge and the OTP store. Without
  # these three, a developer .env carrying deployment values sends local logins
  # to the deployed API and database (both sides share OTP_EMAIL_SECRET below).
  export API_INTERNAL_URL='http://localhost:8080/api'
  export OTP_STORE_BACKEND=valkey
  export OTP_VALKEY_URL='redis://localhost:6379'
  export OTP_VALKEY_TOKEN=''
  export OTP_EMAIL_SECRET="$DEV_OTP_EMAIL_SECRET"
  exec npm run dev
) >"$WEB_LOG" 2>&1 &
CLIENT_PID=$!

echo "▶ Verifying frontend…"
wait_for_http "Frontend ready on :3000" "http://localhost:3000/" "$CLIENT_PID" \
  || fail "Frontend did not become ready — check: $WEB_LOG"

echo
echo "═══════════════════════════════════════════════════════════"
echo "  ✓ AARVETHU dev environment is running"
echo "  ▶ Frontend:  http://localhost:3000"
echo "  ▶ Backend:   http://localhost:8080"
echo "  ▶ API log:   $API_LOG"
echo "  ▶ Web log:   $WEB_LOG"
echo "═══════════════════════════════════════════════════════════"
echo
echo "  Press Ctrl+C to stop the backend + frontend."
echo "  Docker containers will keep running (stop with: docker compose down)"
echo

# If either host process exits, stop the other one and return failure instead
# of leaving the browser proxy pointed at a dead API.
wait -n "$SERVER_PID" "$CLIENT_PID"
exit 1
