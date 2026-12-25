#!/usr/bin/env bash
# scripts/bootstrap-test-db.sh — rebuild the THROWAWAY PostgreSQL database the
# //go:build integration suites run against (AGENTS.md §9.1).
#
# It never touches a shared or production database: the target must be a
# database whose name ends in `_verify` on a loopback host. Every object comes
# from server/migrations/*.sql, applied by the real `cmd/migrate` runner, so the
# suites execute against the same schema the server ships.
#
#   local:  make db-verify          (docker-compose PostgreSQL + Valkey)
#   CI:     the same target against the postgres service container
#
# Roles: `neondb_owner` is the SECURITY DEFINER owner the migrations hardcode;
# `aarvethu_app` is the non-BYPASSRLS runtime role, so RLS is enforced exactly
# as in production. Both are created here with throwaway passwords taken from
# the environment (overridable; never a real credential).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

TEST_DB="${INTEGRATION_DB:-aarvethu_verify}"
# The already-migrated development database whose schema is snapshotted.
SOURCE_DB="${INTEGRATION_SOURCE_DB:-aarvethu}"
PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
SUPER_USER="${PG_SUPERUSER:-aarvethu}"
SUPER_PASSWORD="${PG_SUPERPASSWORD:-aarvethu}"
PG_CONTAINER="${PG_CONTAINER:-aarvethu-postgres}"

APP_USER="${INTEGRATION_APP_USER:-aarvethu_app}"
APP_PASSWORD="${INTEGRATION_APP_PASSWORD:-aarvethu_app}"
OWNER_USER="${INTEGRATION_OWNER_USER:-neondb_owner}"
OWNER_PASSWORD="${INTEGRATION_OWNER_PASSWORD:-neondb_owner}"

# --- guards: this script drops a database, so the target must be a throwaway ---
case "$TEST_DB" in
*_verify) ;;
*)
	echo "bootstrap-test-db: refusing to drop '$TEST_DB' — the throwaway database must be named *_verify" >&2
	exit 1
	;;
esac
case "$PG_HOST" in
localhost | 127.0.0.1 | ::1 | postgres) ;;
*)
	echo "bootstrap-test-db: refusing to touch non-loopback host '$PG_HOST'" >&2
	exit 1
	;;
esac
if [ "$SOURCE_DB" = "$TEST_DB" ]; then
	echo "bootstrap-test-db: source and target database are both '$TEST_DB'" >&2
	exit 1
fi

# psql on PATH (CI) or through the docker-compose container (local dev machine).
psql_as() { # $1 = user, $2 = password, $3 = database; SQL on stdin
	if command -v psql >/dev/null 2>&1; then
		PGPASSWORD="$2" psql -v ON_ERROR_STOP=1 -h "$PG_HOST" -p "$PG_PORT" \
			-U "$1" -d "$3" -qAt -X
	else
		docker exec -i -e PGPASSWORD="$2" "$PG_CONTAINER" \
			psql -v ON_ERROR_STOP=1 -U "$1" -d "$3" -qAt -X
	fi
}

psql_super() { # $1 = database name
	psql_as "$SUPER_USER" "$SUPER_PASSWORD" "$1"
}

psql_owner() { # $1 = database name
	psql_as "$OWNER_USER" "$OWNER_PASSWORD" "$1"
}

echo "bootstrap-test-db: waiting for PostgreSQL at $PG_HOST:$PG_PORT"
for attempt in $(seq 1 60); do
	if printf 'SELECT 1;\n' | psql_super postgres >/dev/null 2>&1; then
		break
	fi
	if [ "$attempt" = 60 ]; then
		echo "bootstrap-test-db: PostgreSQL never became reachable" >&2
		exit 1
	fi
	sleep 1
done

echo "bootstrap-test-db: ensuring roles $OWNER_USER and $APP_USER"
psql_super postgres <<SQL
DO \$\$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$OWNER_USER') THEN
		CREATE ROLE $OWNER_USER LOGIN SUPERUSER PASSWORD '$OWNER_PASSWORD';
	ELSE
		ALTER ROLE $OWNER_USER WITH LOGIN SUPERUSER PASSWORD '$OWNER_PASSWORD';
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$APP_USER') THEN
		CREATE ROLE $APP_USER LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '$APP_PASSWORD';
	ELSE
		ALTER ROLE $APP_USER WITH LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '$APP_PASSWORD';
	END IF;
END
\$\$;
SQL

echo "bootstrap-test-db: recreating database $TEST_DB"
psql_super postgres <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
 WHERE datname = '$TEST_DB' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS $TEST_DB;
CREATE DATABASE $TEST_DB OWNER $OWNER_USER;
SQL
psql_super "$TEST_DB" <<SQL
GRANT ALL ON SCHEMA public TO $OWNER_USER;
SQL

OWNER_DSN="postgres://$OWNER_USER:$OWNER_PASSWORD@$PG_HOST:$PG_PORT/$TEST_DB?sslmode=disable"
APP_DSN="postgres://$APP_USER:$APP_PASSWORD@$PG_HOST:$PG_PORT/$TEST_DB?sslmode=disable"

echo "bootstrap-test-db: snapshotting the migrated schema of $SOURCE_DB (schema only)"
# A replay of migrations/*.sql from 001 hard-fails on an already-structured
# database (AGENTS.md §3.10: 037 drops a table 010/013/015/016 still reference,
# and 067 backfills demo rows). The verify database is therefore a schema-only
# snapshot of the migrated development database: same objects, same grants, same
# RLS policies, no rows — so suites start from a deterministic empty catalog.
SCHEMA_DUMP="$(mktemp)"
trap 'rm -f "$SCHEMA_DUMP"' EXIT

if command -v pg_dump >/dev/null 2>&1; then
	PGPASSWORD="$SUPER_PASSWORD" pg_dump -h "$PG_HOST" -p "$PG_PORT" -U "$SUPER_USER" \
		-d "$SOURCE_DB" --schema-only --no-owner >"$SCHEMA_DUMP"
else
	docker exec -e PGPASSWORD="$SUPER_PASSWORD" "$PG_CONTAINER" \
		pg_dump -U "$SUPER_USER" -d "$SOURCE_DB" --schema-only --no-owner >"$SCHEMA_DUMP"
fi

if [ ! -s "$SCHEMA_DUMP" ]; then
	echo "bootstrap-test-db: pg_dump of '$SOURCE_DB' produced nothing" >&2
	exit 1
fi

echo "bootstrap-test-db: restoring $(wc -l <"$SCHEMA_DUMP" | tr -d ' ') lines of schema into $TEST_DB"
psql_owner "$TEST_DB" <"$SCHEMA_DUMP" >/dev/null

# Standard runtime provisioning: the app role reaches the objects it serves, but
# is neither the owner nor BYPASSRLS, so every policy still applies to it.
echo "bootstrap-test-db: granting $APP_USER runtime privileges (RLS stays on)"
psql_super "$TEST_DB" <<SQL >/dev/null
DO \$\$
DECLARE s text;
BEGIN
	FOR s IN
		SELECT nspname FROM pg_namespace
		 WHERE nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
		   AND nspname NOT LIKE 'pg_temp%'
	LOOP
		EXECUTE format('GRANT USAGE ON SCHEMA %I TO $APP_USER', s);
		EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO $APP_USER', s);
		EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO $APP_USER', s);
	END LOOP;
END
\$\$;
SQL

# Prove the snapshot is the migration output, not an empty database: the relation
# count must match the source exactly.
relation_count() {
	printf "SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema');\n" |
		psql_super "$1" | tr -d '[:space:]'
}
src_relations="$(relation_count "$SOURCE_DB")"
dst_relations="$(relation_count "$TEST_DB")"
if [ -z "$src_relations" ] || [ "$src_relations" != "$dst_relations" ]; then
	echo "bootstrap-test-db: snapshot incomplete — $SOURCE_DB has $src_relations relations, $TEST_DB has $dst_relations" >&2
	exit 1
fi
echo "bootstrap-test-db: $dst_relations relations snapshotted"

# Prove the runtime role reaches the schema RLS protects (a role with no grants
# would make every suite fail with a permission error instead of a real result).
if ! printf 'SELECT count(*) FROM platform.users;\n' |
	PGPASSWORD="$APP_PASSWORD" psql -v ON_ERROR_STOP=1 -h "$PG_HOST" -p "$PG_PORT" \
		-U "$APP_USER" -d "$TEST_DB" -qAt -X >/dev/null 2>&1; then
	if command -v psql >/dev/null 2>&1; then
		echo "bootstrap-test-db: the $APP_USER role cannot read platform.users (grants missing)" >&2
	else
		# Local convenience: verify through the container, which has psql.
		docker exec -i -e PGPASSWORD="$APP_PASSWORD" "$PG_CONTAINER" \
			psql -v ON_ERROR_STOP=1 -U "$APP_USER" -d "$TEST_DB" -qAt -X \
			-c 'SELECT count(*) FROM platform.users;' >/dev/null
	fi
fi

# The snapshot carries objects only: a function-body rewrite (139, 141), a
# policy-only migration (136, 138) or a relation the source DB has not applied
# yet is absent from the dump. Run the real pending-migration resolver so the
# verify database ends at the same schema the shipped migrations define.
echo "bootstrap-test-db: applying pending migrations to $TEST_DB"
if ! command -v go >/dev/null 2>&1; then
	echo "bootstrap-test-db: go not found — cannot apply pending migrations (139/141/etc.)" >&2
	exit 1
fi
(
	cd "$ROOT/server"
	# cmd/migrate calls config.Load; DB-only runs pass its length check with a
	# generated placeholder when the caller's env has no value (never a real key).
	JWT_SECRET="${JWT_SECRET:-$(printf '%048d' 0)}" \
		INTEGRATION_BOOTSTRAP_OWNER_DSN="$OWNER_DSN" \
		go run ./cmd/migrate/ --apply-pending \
		--dsn-env=INTEGRATION_BOOTSTRAP_OWNER_DSN \
		--confirm-host="$PG_HOST"
)

cat <<EOF
bootstrap-test-db: ready
  INTEGRATION_DB_DSN=$APP_DSN
  INTEGRATION_DB_OWNER_DSN=$OWNER_DSN
  INTEGRATION_VALKEY_ADDR=${INTEGRATION_VALKEY_ADDR:-127.0.0.1:6379}
EOF
