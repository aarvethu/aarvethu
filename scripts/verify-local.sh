#!/usr/bin/env bash
# Hard local-env safety + exit-code gate for running repo commands.
# Usage: scripts/verify-local.sh [--require-local] <command> [args...]
# Prints only variable names and rejection reasons, never secret values.
set -u

require_local=0
if [ "${1:-}" = "--require-local" ]; then
  require_local=1
  shift
fi

if [ "$#" -lt 1 ]; then
  echo "verify-local: missing command" >&2
  exit 2
fi

url_vars=(
  API_INTERNAL_URL
  NEXT_PUBLIC_API_URL
  NEXT_PUBLIC_WS_URL
  VITE_API_URL
  BASE_URL
  API_URL
)

dsn_vars=(
  DB_DSN
  DB_MAINT_DSN
  SUPABASE_DB_URL
  DATABASE_URL
  OTP_STORE_DSN
  OTP_VALKEY_URL
  REDIS_URL
  VALKEY_URL
  VALKEY_ADDR
)

remote_markers='supabase|neon\.tech|aiven|onrender\.com|render\.com|pooler\.|rds\.amazonaws\.com|rediss://|upstash|cloud|prod'

failed=0
local_targets=0

is_local_host() {
  case "$1" in
    127.0.0.1|localhost|::1|\[::1\]) return 0 ;;
    *) return 1 ;;
  esac
}

for var in "${url_vars[@]}"; do
  val="${!var:-}"
  if [ -z "$val" ]; then
    continue
  fi
  case "$val" in
    http://127.0.0.1|http://127.0.0.1/*|http://127.0.0.1:*|\
    http://localhost|http://localhost/*|http://localhost:*|\
    http://\[::1\]|http://\[::1\]/*|http://\[::1\]:*)
      local_targets=$((local_targets + 1))
      ;;
    ws://127.0.0.1:*|ws://localhost:*|ws://\[::1\]:*)
      if [ "$var" = "NEXT_PUBLIC_WS_URL" ]; then
        local_targets=$((local_targets + 1))
      else
        echo "verify-local: $var rejected (non-local URL)" >&2
        failed=1
      fi
      ;;
    *)
      echo "verify-local: $var rejected (must point at localhost/127.0.0.1 over http)" >&2
      failed=1
      ;;
  esac
done

for var in "${dsn_vars[@]}"; do
  val="${!var:-}"
  if [ -z "$val" ]; then
    continue
  fi
  lower=$(printf '%s' "$val" | tr '[:upper:]' '[:lower:]')
  if printf '%s' "$lower" | grep -Eq "$remote_markers"; then
    echo "verify-local: $var rejected (hosted/production marker detected)" >&2
    failed=1
    continue
  fi
  host_part="$val"
  host_part="${host_part#*://}"
  case "$host_part" in
    *@*) host_part="${host_part##*@}" ;;
  esac
  host="${host_part%%[/:?]*}"
  if [ -z "$host" ]; then
    local_targets=$((local_targets + 1))
    continue
  fi
  if is_local_host "$host"; then
    local_targets=$((local_targets + 1))
  else
    echo "verify-local: $var rejected (non-loopback host)" >&2
    failed=1
  fi
done

if [ -n "${OTP_STORE_BACKEND:-}" ]; then
  case "${OTP_STORE_BACKEND}" in
    db|local|memory) ;;
    *)
      echo "verify-local: OTP_STORE_BACKEND rejected (must be db, local, or memory)" >&2
      failed=1
      ;;
  esac
fi

if [ "$failed" -ne 0 ]; then
  exit 1
fi

if [ "$require_local" -eq 1 ] && [ "$local_targets" -eq 0 ]; then
  echo "verify-local: --require-local rejected (no local API/DB target exported)" >&2
  exit 1
fi

exec "$@"
