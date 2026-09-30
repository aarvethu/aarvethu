// Command dbfetch prints read-only schema and sample context used while
// reconciling docs/db-schema.md. It never mutates application data.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/observability"
	"github.com/jackc/pgx/v5"
)

func main() {
	_ = config.LoadEnvFile(".env")
	observability.Setup(observability.Config{
		ServiceName: "aarvethu-dbfetch",
		Environment: os.Getenv("ENV"),
		Release:     os.Getenv("RENDER_GIT_COMMIT"),
		Level:       os.Getenv("LOG_LEVEL"),
	})
	dsn := os.Getenv("DB_DSN")
	if dsn == "" {
		log.Fatal("DB_DSN is required")
	}
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		log.Fatalf("connect: %v", err)
	}
	defer conn.Close(ctx)
	tx, err := conn.Begin(ctx)
	if err != nil {
		log.Fatalf("begin: %v", err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role','admin',true)`); err != nil {
		log.Fatalf("set read role: %v", err)
	}

	printQuery(ctx, tx, "TABLE INVENTORY", `
		SELECT table_schema AS schema, table_name
		FROM information_schema.tables
		WHERE table_schema IN ('platform','catalog','system') AND table_type='BASE TABLE'
		ORDER BY table_schema, table_name`)
	printQuery(ctx, tx, "COLLEGE + USER COLUMNS", `
		SELECT table_schema AS schema, table_name, ordinal_position, column_name,
		       data_type, is_nullable, COALESCE(column_default,'') AS default_value
		FROM information_schema.columns
		WHERE (table_schema='platform' AND table_name='users')
		   OR (table_schema='catalog' AND (table_name='colleges' OR table_name LIKE 'college_%'))
		ORDER BY table_schema, table_name, ordinal_position`)
	printQuery(ctx, tx, "COLLEGE + USER RLS POLICIES", `
		SELECT schemaname AS schema, tablename, policyname, roles, cmd, qual, with_check
		FROM pg_policies
		WHERE (schemaname='platform' AND tablename='users')
		   OR (schemaname='catalog' AND (tablename='colleges' OR tablename LIKE 'college_%'))
		ORDER BY schemaname, tablename, policyname`)
	printQuery(ctx, tx, "USER CONSTRAINTS", `
		SELECT c.conname, pg_get_constraintdef(c.oid) AS definition
		FROM pg_constraint c
		JOIN pg_class t ON t.oid=c.conrelid
		JOIN pg_namespace n ON n.oid=t.relnamespace
		WHERE n.nspname='platform' AND t.relname='users'
		ORDER BY c.conname`)
	printQuery(ctx, tx, "SAMPLE COLLEGE ACCOUNTS", `
		SELECT c.id::text AS college_id, c.name, c.partner_status::text,
		       c.official_email, c.deleted_at,
		       u.id::text AS user_id, u.email AS login_email, u.role::text, u.deleted_at AS user_deleted_at
		FROM catalog.colleges c
		LEFT JOIN platform.users u ON u.college_id=c.id
		ORDER BY c.created_at DESC LIMIT 10`)
}

func printQuery(ctx context.Context, tx pgx.Tx, title, query string) {
	rows, err := tx.Query(ctx, query)
	if err != nil {
		log.Fatalf("%s: %v", title, err)
	}
	defer rows.Close()
	fields := rows.FieldDescriptions()
	fmt.Printf("\n## %s\n", title)
	for rows.Next() {
		values, err := rows.Values()
		if err != nil {
			log.Fatalf("%s values: %v", title, err)
		}
		item := make(map[string]any, len(fields))
		for i, field := range fields {
			value := values[i]
			if bytes, ok := value.([]byte); ok {
				value = string(bytes)
			}
			item[string(field.Name)] = value
		}
		encoded, _ := json.Marshal(item)
		fmt.Println(strings.TrimSpace(string(encoded)))
	}
	if err := rows.Err(); err != nil {
		log.Fatalf("%s rows: %v", title, err)
	}
}
