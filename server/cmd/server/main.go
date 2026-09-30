// Package main is the AARVETHU API server entry point.
// server-architecture.md §3.2: config → pool → router → listen.
package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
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
	slog.Info("config loaded", "env", cfg.Env, "port", cfg.Port)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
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
		slog.Warn("public catalog is empty — verified colleges are hidden by the 100% completion gate",
			"verified_colleges", verified,
			"public_colleges", public,
			"remediation", "apply migration 067_public_college_profile_backfill.sql or complete the profiles in the college console")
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
