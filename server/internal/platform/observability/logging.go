// Package observability centralises process-wide logging setup.
//
// Before this package every binary used the stdlib default slog handler: a
// human-readable text stream at INFO with no service/environment/release
// attributes. Render log drains cannot parse or filter that, and LOG_LEVEL did
// not exist (the realtime Debug calls were silently dropped). Setup installs a
// single JSON handler on slog.Default for every AARVETHU binary so one log line
// is one JSON object carrying service, env and release. It is the only place
// slog.SetDefault is called.
package observability

import (
	"log/slog"
	"os"
	"strings"
)

// Config is the minimum a binary needs to identify its log stream.
type Config struct {
	// ServiceName is the emitting binary (aarvethu-api, aarvethu-cleanup, …).
	ServiceName string
	// Environment is the deployment environment (development/production/…).
	Environment string
	// Release is the deployed revision; empty is allowed (dev).
	Release string
	// Level is the minimum level to emit (debug/info/warn/error).
	Level string
}

// ParseLevel maps a LOG_LEVEL string to a slog.Level, defaulting to Info for an
// empty or unrecognised value. "warning" is accepted as an alias for "warn".
func ParseLevel(s string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

// DefaultLevel returns the level a binary should use when LOG_LEVEL is unset:
// DEBUG in development so the realtime/diagnostic lines are visible, INFO
// everywhere else.
func DefaultLevel(environment string) string {
	if environment == "development" {
		return "debug"
	}
	return "info"
}

// Setup installs the process JSON logger on slog.Default and returns it. Every
// line carries service, env and release so a drain can attribute and filter
// without parsing the message. It is safe to call once per binary at startup.
func Setup(cfg Config) *slog.Logger {
	level := cfg.Level
	if level == "" {
		level = DefaultLevel(cfg.Environment)
	}
	handler := slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: ParseLevel(level),
	})
	logger := slog.New(handler).With(
		"service", cfg.ServiceName,
		"env", cfg.Environment,
		"release", cfg.Release,
	)
	slog.SetDefault(logger)
	return logger
}
