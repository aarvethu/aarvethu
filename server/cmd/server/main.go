// Package main is the AARVETHU API server entry point.
// server-architecture.md §3.2: config → pool → router → listen.
package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/aarvethu/server/internal/domain/payments"
	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/platform/observability"
	"github.com/aarvethu/server/internal/router"

	"github.com/aarvethu/server/internal/integration/r2"
)

func main() {
	slog.Info("starting aarvethu server")

	// Load server/.env before config — env vars already set take precedence.
	if err := config.LoadEnvFile(".env"); err != nil {
		slog.Error("env file load failed", "error", err)
		os.Exit(1)
	}

	cfg, err := config.Load()
	if err != nil {
		slog.Error("config load failed", "error", err)
		os.Exit(1)
	}
	if cfg.Env != "" {
		_ = os.Setenv("ENV", cfg.Env)
	}
	if _, err := payments.LoadConfigFromEnv(); err != nil {
		slog.Error("payments configuration invalid", "error", err)
		os.Exit(1)
	}
	// One JSON log stream for the whole process: service/env/release on every
	// line, level from LOG_LEVEL (default info; debug in development) so a
	// Render drain can parse and filter without guesswork.
	observability.Setup(observability.Config{
		ServiceName: "aarvethu-api",
		Environment: cfg.Env,
		Release:     os.Getenv("RENDER_GIT_COMMIT"),
		Level:       cfg.LogLevel,
	})
	slog.Info("config loaded", "env", cfg.Env, "port", cfg.Port)

	// Warn (never fail) when the Vercel → Go session-mint bridge has no shared
	// secret: verifyBridgeSignature returns 503 for /auth/email/otp/mint and
	// /auth/google/mint, so email-OTP and Google logins fail on the last step
	// with no server error logged at the handler (the client only sees
	// GO_BRIDGE_503). Log-only, in the style of the guards below. The value
	// must byte-match OTP_EMAIL_SECRET in client/web/.env (Vercel) and the
	// Render dashboard.
	if cfg.OTPEmailSecret == "" {
		slog.Warn("auth session-mint bridge is disabled — OTP_EMAIL_SECRET is empty",
			"impact", "/auth/email/otp/mint and /auth/google/mint return 503; email-OTP and Google logins cannot complete",
			"remediation", "set OTP_EMAIL_SECRET to the same value as client/web/.env (Vercel) and the Render dashboard; locally in server/.env")
	}

	// The boot connect gets its own bounded budget (DB_CONNECT_TIMEOUT, default
	// 30s) because a suspended Neon compute needs several seconds to wake; the
	// former fixed 10s deadline failed the first deploy after an idle period.
	// NewPostgres retries inside the same budget.
	ctx, cancel := context.WithTimeout(context.Background(), cfg.DB.ConnectTimeout)
	defer cancel()

	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		slog.Error("postgres init failed", "error", err)
		os.Exit(1)
	}
	defer pool.Close()
	slog.Info("postgres connected")

	// Keep a scale-to-zero Postgres compute awake for the whole process
	// lifetime so an idle period never turns into a cold-wake timeout on the
	// next request. Disabled by DB_KEEPALIVE_INTERVAL=0.
	stopKeepalive := db.StartKeepalive(context.Background(), pool, cfg.DB.KeepaliveInterval)
	defer stopKeepalive()
	if cfg.DB.KeepaliveInterval > 0 {
		slog.Info("db keepalive started", "interval", cfg.DB.KeepaliveInterval)
	}

	// Arm the audit_log retention job (user-directed §12.8 narrowing; migration
	// 071). A pure wall-clock timer — no DB polling — that deletes rows older
	// than AUDIT_LOG_RETENTION_DAYS at the configured IST time. Log-only on
	// failure so a deploy that precedes the manual 071 migration still serves.
	// The boot line is the only observable proof the trigger is armed.
	stopAuditPrune := db.StartAuditRetention(context.Background(), pool, db.RetentionPolicy{
		Enabled:       cfg.AuditLog.Enabled,
		RetentionDays: cfg.AuditLog.RetentionDays,
		At:            cfg.AuditLog.PruneAt,
		Loc:           db.IST(),
	})
	defer stopAuditPrune()
	if cfg.AuditLog.Enabled {
		nextRun, nextErr := db.NextPruneRun(time.Now(), cfg.AuditLog.PruneAt, db.IST())
		if nextErr != nil {
			slog.Warn("audit retention schedule invalid", "at", cfg.AuditLog.PruneAt, "error", nextErr)
		} else {
			slog.Info("audit retention scheduled",
				"next_run", nextRun.Format(time.RFC3339),
				"retention_days", cfg.AuditLog.RetentionDays,
				"at", cfg.AuditLog.PruneAt,
				"tz", "IST",
			)
		}
	}

	// Report schema drift loudly but never block the deploy (user-directed
	// deviation, 2026-09-30). Migrations are a manual release step
	// (docs/DEPLOYMENT.md §5); if the binary is ahead of the database the check
	// logs the full missing list with its copy-pasteable remediation command
	// and boot continues. Enforcement belongs to the manual migration step, not
	// to process startup.
	schemaCtx, schemaCancel := context.WithTimeout(context.Background(), 10*time.Second)
	schemaErr := db.VerifySchema(schemaCtx, pool)
	schemaCancel()
	if schemaErr != nil {
		slog.Error("schema verification failed — run the manual migration step (docs/DEPLOYMENT.md §5)", "error", schemaErr)
	} else {
		slog.Info("schema verified")
	}

	// Warn (never fail) when the 063 completion gate has hidden every verified
	// college: every gated list endpoint returns 200 with an empty array, so the
	// catalog goes dark with no error anywhere (2026-09-30b incident). Log-only,
	// like the demoted schema guard above — boot continues. Runtime app-role
	// reads are permitted by colleges_public_read.
	visibilityCtx, visibilityCancel := context.WithTimeout(context.Background(), 5*time.Second)
	verified, public, visibilityErr := db.VisibilityCounts(visibilityCtx, pool)
	visibilityCancel()
	if visibilityErr != nil {
		slog.Warn("could not read public catalog visibility", "error", visibilityErr)
	} else if db.ShouldWarnPublicCatalog(verified, public) {
		// Name the exact pending data repair when the registry can see one,
		// instead of a hardcoded remediation hint that can rot (2026-09-30b).
		remediation := "complete the profiles in the college console"
		repairCtx, repairCancel := context.WithTimeout(context.Background(), 5*time.Second)
		if pendingRepairs, err := db.MissingDataRepairs(repairCtx, pool); err == nil && len(pendingRepairs) > 0 {
			remediation = "apply " + strings.Join(pendingRepairs, ", ")
		}
		repairCancel()
		slog.Warn("public catalog is empty — verified colleges are hidden by the 100% completion gate",
			"verified_colleges", verified,
			"public_colleges", public,
			"remediation", remediation)
	}

	// Warn (never fail) when the incident log's newest month partition is close
	// to its horizon, or rows have spilled into DEFAULT: retention is DROP-based
	// but migrations are manual, so this is the only signal before the write path
	// degrades. Log-only, in the style of the visibility guard above.
	if cfg.Incidents.Enabled {
		partCtx, partCancel := context.WithTimeout(context.Background(), 5*time.Second)
		newestUpper, defaultRows, partErr := db.IncidentPartitionHealth(partCtx, pool)
		partCancel()
		if partErr != nil {
			slog.Warn("could not read incident partition health", "error", partErr)
		} else if db.ShouldWarnIncidentPartitions(newestUpper, defaultRows, time.Now()) {
			slog.Warn("incident log partitions need attention",
				"newest_partition_upper", newestUpper.Format(time.RFC3339),
				"default_partition_rows", defaultRows,
				"remediation", "add the next month partition (cd server && go run ./cmd/migrate/ --only=NNN_incident_partitions.sql --confirm-host=<host>) and split any DEFAULT rows with system.fn_split_incident_default()")
		}
	}

	// R2 preflight (log-only, never blocks boot — in the spirit of §3.10). A
	// misconfigured R2 credential silently breaks partner and college image
	// uploads, the hero upload, and cleanup incident archiving with an opaque
	// 403. ProbeWrite once in the background so the exact cause (AccessDenied vs
	// bucket-not-found) lands in one log line. It PUTs and DELETEs a 1-byte
	// throwaway object — a read-only token or a bucket-scope mismatch would pass
	// a HEAD (the previous probe) yet 403 every real upload. Non-mutating in
	// effect, never fails boot.
	if r2Svc := r2.New(cfg.R2.AccountID, cfg.R2.Bucket, cfg.R2.AccessKey, cfg.R2.SecretKey, cfg.R2.Endpoint); !r2Svc.IsMock() {
		go func() {
			preflightCtx, preflightCancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer preflightCancel()
			if err := r2Svc.ProbeWrite(preflightCtx); err != nil {
				slog.Warn("r2 preflight failed — image uploads and cleanup archiving will 403",
					"error", err,
					"remediation", "verify R2_ACCOUNT_ID/R2_ACCESS_KEY/R2_SECRET_KEY and that the token is Object Read & Write on R2_BUCKET; see docs/DEPLOYMENT.md (R2 403 triage)")
			} else {
				slog.Info("r2 preflight ok", "bucket", cfg.R2.Bucket)
			}
		}()
	}

	vclient, err := db.NewValkey(ctx, cfg.Valkey)
	if err != nil {
		slog.Error("valkey init failed", "error", err)
		os.Exit(1)
	}
	defer vclient.Close()
	slog.Info("valkey connected")

	probeCtx, probeCancel := context.WithTimeout(context.Background(), 5*time.Second)
	probe := db.ProbeDependencies(probeCtx, pool, vclient)
	probeCancel()
	slog.Info("dependency latency",
		"postgres_ms", probe.Postgres.LatencyMS,
		"postgres_ok", probe.Postgres.OK,
		"valkey_ms", probe.Valkey.LatencyMS,
		"valkey_ok", probe.Valkey.OK,
	)

	handler, closeRealtime := router.New(cfg, pool, vclient)

	srv := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      handler,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	// Graceful shutdown
	go func() {
		slog.Info("listening", "port", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server error", "error", err)
			os.Exit(1)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	slog.Info("shutdown signal received")

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Error("forced shutdown", "error", err)
	}
	// Close the realtime hub (hijacked WS connections + Valkey bridge) after
	// the HTTP server has stopped accepting new work.
	closeRealtime()
	slog.Info("server stopped")
}
