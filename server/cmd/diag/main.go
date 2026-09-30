package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/aarvethu/server/internal/domain/identity"
	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/platform/observability"
	"github.com/jackc/pgx/v5"
)

func main() {
	_ = config.LoadEnvFile(".env")
	cfg, err := config.Load()
	if err != nil {
		slog.Error("config", "err", err)
		os.Exit(1)
	}
	observability.Setup(observability.Config{
		ServiceName: "aarvethu-diag",
		Environment: cfg.Env,
		Release:     os.Getenv("RENDER_GIT_COMMIT"),
		Level:       cfg.LogLevel,
	})
	ctx := context.Background()
	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		slog.Error("pg", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	conn, err := pool.Acquire(ctx)
	if err != nil {
		slog.Error("acquire", "err", err)
		os.Exit(1)
	}
	defer conn.Release()

	tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		slog.Error("begin", "err", err)
		os.Exit(1)
	}
	defer tx.Rollback(ctx)

	repo := identity.NewRepository()
	user, err := repo.GetUserByEmail(ctx, tx, "student@demo.aarvethu.com")
	if err != nil {
		fmt.Printf("GetUserByEmail ERROR: %v\n", err)
		return
	}
	fmt.Printf("GetUserByEmail OK: %s\n", user.Email)

	tokenHash := identity.HashToken("test-refresh-token")
	err = repo.CreateSession(ctx, tx, user.ID, tokenHash, "127.0.0.1", "diag", time.Now().Add(time.Hour))
	if err != nil {
		fmt.Printf("CreateSession ERROR: %v\n", err)
	} else {
		fmt.Println("CreateSession OK")
	}

	err = repo.InsertAuditLog(ctx, tx, user.Email, user.Role, "Login", "session")
	if err != nil {
		fmt.Printf("InsertAuditLog ERROR: %v\n", err)
	} else {
		fmt.Println("InsertAuditLog OK")
	}

	if err := tx.Commit(ctx); err != nil {
		fmt.Printf("COMMIT ERROR: %v\n", err)
	} else {
		fmt.Println("COMMIT OK")
	}
}
