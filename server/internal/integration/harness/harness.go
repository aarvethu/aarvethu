// Package harness boots the real HTTP router (internal/router) against a real
// PostgreSQL database that has every server/migrations/*.sql applied and a real
// Valkey, for the //go:build integration suites required by AGENTS.md §9.1.
//
// Nothing here fakes a seam: router.New builds the same handler the server
// ships, the app pool connects as the non-BYPASSRLS `aarvethu_app` role so RLS
// is enforced exactly as in production, and every assertion reads the database
// through the owner connection rather than a canned slice.
//
// The database is rebuilt by `scripts/bootstrap-test-db.sh` (make db-verify) and
// is throwaway: it must be named `*_verify` on a loopback host.
package harness

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/valkey-io/valkey-go"

	"github.com/aarvethu/server/internal/platform/config"
	platformdb "github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
)

// Fixed test credentials. They exist only for the throwaway verify database and
// the local Valkey; nothing here is read from or written to a real environment.
const (
	jwtSecret = "integration-test-jwt-secret-0123456789abcdef"
	// JWTSecret is exported so suites can mint access tokens for seeded users.
	JWTSecret  = jwtSecret
	otpSecret  = "integration-test-otp-email-secret-0123456789"
	otpDevCode = "123456"
)

var (
	loadOnce sync.Once
	baseCfg  *config.Config
	loadErr  error
)

// OTPEmailSecret is the shared HMAC secret the harness configures, so a suite
// can mint proof tokens with emailverify's algorithm instead of faking the gate.
const OTPEmailSecret = otpSecret

// OTPDevCode is the dev OTP the harness enables for the student mobile gate.
const OTPDevCode = otpDevCode

func requireEnv(t *testing.T, name string) string {
	t.Helper()
	v := strings.TrimSpace(os.Getenv(name))
	if v == "" {
		t.Fatalf("%s is unset: the integration suites need the throwaway database from scripts/bootstrap-test-db.sh (run `make db-verify`, AGENTS.md §9.1)", name)
	}
	return v
}

func loadConfig(t *testing.T) *config.Config {
	t.Helper()
	appDSN := requireEnv(t, "INTEGRATION_DB_DSN")
	ownerDSN := requireEnv(t, "INTEGRATION_DB_OWNER_DSN")
	valkeyAddr := os.Getenv("INTEGRATION_VALKEY_ADDR")
	if valkeyAddr == "" {
		valkeyAddr = "127.0.0.1:6379"
	}

	loadOnce.Do(func() {
		os.Setenv("ENV", "development")
		os.Setenv("LOG_LEVEL", "error")
		os.Setenv("JWT_SECRET", jwtSecret)
		os.Setenv("DB_DSN", appDSN)
		os.Setenv("DB_MAINT_DSN", ownerDSN)
		os.Setenv("VALKEY_ADDR", valkeyAddr)
		os.Setenv("OTP_EMAIL_SECRET", otpSecret)
		os.Setenv("OTP_DEV_CODE", otpDevCode)
		os.Setenv("OTP_MOCK_ENABLED", "true")
		baseCfg, loadErr = config.Load()
	})
	if loadErr != nil {
		t.Fatalf("config.Load: %v", loadErr)
	}
	return baseCfg
}

// Response is one HTTP exchange with the real router.
type Response struct {
	Status int
	Header http.Header
	Body   []byte
}

// JSON decodes the body into out and fails the test when it is not JSON.
func (r *Response) JSON(t *testing.T, out any) {
	t.Helper()
	if err := json.Unmarshal(r.Body, out); err != nil {
		t.Fatalf("decode response body %q: %v", string(r.Body), err)
	}
}

// Envelope is the stable error contract every non-2xx response carries
// (AGENTS.md §9.3): {"error","code","message"}.
type Envelope struct {
	Error   string `json:"error"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// Server is a running router backed by the real database and Valkey.
type Server struct {
	URL    string
	Client *http.Client
	// Pool is the owner connection: fixtures and assertions, RLS bypassed. The
	// request path itself always runs through the app role.
	Pool *pgxpool.Pool

	cfg      *config.Config
	srv      *httptest.Server
	stop     func()
	valkey   valkey.Client
	appPool  *pgxpool.Pool
	closeMux sync.Once
}

// Start boots the router against the verify database. The server and both pools
// are closed when the test finishes.
func Start(t *testing.T) *Server {
	t.Helper()
	cfg := loadConfig(t)

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	appPool, err := platformdb.NewPostgres(ctx, cfg.DB)
	if err != nil {
		t.Fatalf("app pool (INTEGRATION_DB_DSN): %v", err)
	}
	ownerPool, err := pgxpool.New(ctx, cfg.DB.MaintDSN)
	if err != nil {
		appPool.Close()
		t.Fatalf("owner pool (INTEGRATION_DB_OWNER_DSN): %v", err)
	}
	vclient, err := platformdb.NewValkey(ctx, cfg.Valkey)
	if err != nil {
		appPool.Close()
		ownerPool.Close()
		t.Fatalf("valkey (INTEGRATION_VALKEY_ADDR=%s): %v", cfg.Valkey.Addr, err)
	}

	handler, stop := router.New(cfg, appPool, vclient)
	srv := httptest.NewServer(handler)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookiejar: %v", err)
	}

	s := &Server{
		URL:     srv.URL,
		Client:  &http.Client{Jar: jar, Timeout: 30 * time.Second},
		Pool:    ownerPool,
		cfg:     cfg,
		srv:     srv,
		stop:    stop,
		valkey:  vclient,
		appPool: appPool,
	}
	t.Cleanup(s.Close)
	return s
}

// Close releases everything Start opened. It is idempotent.
func (s *Server) Close() {
	s.closeMux.Do(func() {
		s.srv.Close()
		s.stop()
		s.valkey.Close()
		s.appPool.Close()
		s.Pool.Close()
	})
}

// Do sends one request with an optional JSON body and returns the response.
func (s *Server) Do(t *testing.T, method, path string, body any) *Response {
	t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, s.URL+path, reader)
	if err != nil {
		t.Fatalf("build request %s %s: %v", method, path, err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := s.Client.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read %s %s body: %v", method, path, err)
	}
	return &Response{Status: resp.StatusCode, Header: resp.Header.Clone(), Body: raw}
}

// PostJSON is Do(POST) for a JSON body.
func (s *Server) PostJSON(t *testing.T, path string, body any) *Response {
	t.Helper()
	return s.Do(t, http.MethodPost, path, body)
}

// Count returns one integer from a real SQL query against the owner pool.
func (s *Server) Count(t *testing.T, query string, args ...any) int {
	t.Helper()
	var n int
	if err := s.Pool.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatalf("query %q: %v", strings.TrimSpace(query), err)
	}
	return n
}

// Unique returns a per-run suffix so a rerun against the same database never
// collides with the rows an earlier run wrote.
func Unique(t *testing.T) string {
	t.Helper()
	return fmt.Sprintf("%d%04d", time.Now().UnixNano()%1e12, time.Now().UnixNano()%10000)
}

// Credentials is one registration identity.
type Credentials struct {
	Name   string
	Email  string
	Mobile string
}

// NewCredentials returns a valid identity: a unique email and a 10-digit Indian
// mobile number.
func NewCredentials(t *testing.T, prefix string) Credentials {
	t.Helper()
	suffix := Unique(t)
	mobile := "9" + suffix[len(suffix)-9:]
	return Credentials{
		Name:   prefix + " Integration",
		Email:  fmt.Sprintf("%s.%s@integration.test", prefix, suffix),
		Mobile: mobile,
	}
}
