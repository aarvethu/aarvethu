package config

import (
	"bufio"
	"log/slog"
	"os"
	"strings"
)

// LoadEnvFile parses a simple KEY=VALUE env file (server/.env) and exports the
// variables into the process environment. It never overrides environment
// variables that are already set — values already present in the environment
// take precedence (see cmd/server/main.go: "env vars already set take
// precedence"). This lets a deployment supply secrets directly without editing
// the checked-in .env file.
//
// A missing file is a no-op (returns nil) so the binary still starts when the
// .env is absent. Malformed non-empty lines are soft-warned via slog rather
// than aborting the process.
func LoadEnvFile(path string) error {
	f, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	lineNo := 0
	for scanner.Scan() {
		lineNo++
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		key = strings.TrimSpace(key)
		if !ok || key == "" {
			slog.Warn("env file: skipping malformed line", "file", path, "line", lineNo)
			continue
		}
		value = strings.TrimSpace(value)
		value = strings.Trim(value, `"'`)
		if _, exists := os.LookupEnv(key); exists {
			continue
		}
		_ = os.Setenv(key, value)
	}
	if err := scanner.Err(); err != nil {
		return err
	}
	return nil
}
