// Package router mounts all domain route groups on the chi router.
// server-architecture.md §3.2: each domain module registers its own routes.
package router

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/admin"
	"github.com/aarvethu/server/internal/domain/admissions"
	"github.com/aarvethu/server/internal/domain/billing"
	"github.com/aarvethu/server/internal/domain/catalog"
	"github.com/aarvethu/server/internal/domain/credits"
	"github.com/aarvethu/server/internal/domain/engagement"
	"github.com/aarvethu/server/internal/domain/guide"
	"github.com/aarvethu/server/internal/domain/identity"
	"github.com/aarvethu/server/internal/domain/incidents"
	"github.com/aarvethu/server/internal/domain/partnerreq"
	"github.com/aarvethu/server/internal/domain/partners"
	"github.com/aarvethu/server/internal/domain/payments"
	"github.com/aarvethu/server/internal/domain/sponsor"
	"github.com/aarvethu/server/internal/domain/student"
	"github.com/aarvethu/server/internal/domain/system"
	"github.com/aarvethu/server/internal/domain/trustscore"
	"github.com/aarvethu/server/internal/domain/v4ops"
	"github.com/aarvethu/server/internal/integration/payment"
	"github.com/aarvethu/server/internal/integration/r2"
	platformcache "github.com/aarvethu/server/internal/platform/cache"
	"github.com/aarvethu/server/internal/platform/config"
	platformdb "github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/platform/incident"
	"github.com/aarvethu/server/internal/platform/middleware"
	"github.com/aarvethu/server/internal/platform/realtime"
	"github.com/aarvethu/server/internal/support"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/valkey-io/valkey-go"
)

// New builds the chi router with the full middleware chain and all domain routes.
// Middleware order (server-architecture.md §4):
// Request → recover → request-id → logger → cors → csrf → auth → ratelimit → rls → handler
//
// RateLimit runs after Auth so the strict class can key by authenticated
// identity (one NAT/proxy share cannot collapse every user). Auth lets the
// pre-session /api/auth/* routes through untouched, so login/OTP stay
// IP-bounded.
//
// It returns the handler plus a close func that gracefully shuts down the
// realtime hub (all hijacked WebSocket connections + the Valkey bridge).
func New(cfg *config.Config, pool *pgxpool.Pool, vclient valkey.Client) (http.Handler, func()) {
	r := chi.NewRouter()

	// Realtime: the Valkey-backed publisher + the WS hub + the RLS authorizer.
	// Built in the composition root so domains get only the Publisher interface
	// (they never import WS details) and the hub holds all connection state.
	publisher := realtime.NewValkeyPublisher(vclient)
	authorizer := &chatAuthorizer{pool: pool, statementTimeout: cfg.DB.StatementTimeout}
	hub := realtime.NewHub(cfg.WS, authorizer, vclient)
	rtHandler := realtime.NewHandler(cfg.WS, hub, vclient)

	// Incident pipeline (server-architecture.md §5.18). One recorder owns the
	// bounded async writer; middleware only enqueues. Capture is real, never a
	// mock, and uses its own pool connection because the request's RLS
	// transaction is rolled back on exactly the failures we want to record.
	recorder := incident.NewRecorder(pool, incident.Config{
		Enabled:       cfg.Incidents.Enabled,
		Service:       "aarvethu-api",
		Environment:   cfg.Env,
		Release:       releaseOf(cfg),
		QueueSize:     cfg.Incidents.QueueSize,
		FlushInterval: cfg.Incidents.FlushInterval,
		MaxBatch:      cfg.Incidents.MaxBatch,
		SampleRatePct: cfg.Incidents.SampleRatePct,
	})
	slog.Info("incident capture",
		"enabled", cfg.Incidents.Enabled,
		"queue_size", cfg.Incidents.QueueSize,
		"flush_interval", cfg.Incidents.FlushInterval,
		"max_batch", cfg.Incidents.MaxBatch,
		"sample_rate_pct", cfg.Incidents.SampleRatePct,
		"retention_days", cfg.Incidents.RetentionDays,
		"archive_after_days", cfg.Incidents.ArchiveAfterDays,
	)

	// Log the enforced budgets once at boot so the running values are visible
	// in Render logs rather than inferred from a dashboard that may be stale.
	slog.Info("ratelimit config",
		"public_ceiling", cfg.RateLimit.PublicPerMinute+cfg.RateLimit.PublicBurst,
		"strict_ceiling", cfg.RateLimit.StrictPerMinute+cfg.RateLimit.StrictBurst,
		"ip_ceiling", cfg.RateLimit.IPCeilingPerMinute,
		"credential_ip_ceiling", cfg.RateLimit.CredentialIPCeilingPerMinute,
		"client_ip_header", cfg.RateLimit.ClientIPHeader,
		"trusted_hops", cfg.RateLimit.TrustedHops,
	)

	// Middleware chain — each function returns func(http.Handler) http.Handler,
	// which is exactly what chi's r.Use expects.
	r.Use(middleware.Recover(recorder))
	r.Use(middleware.RequestID)
	r.Use(middleware.Logger(cfg.RateLimit, recorder))
	r.Use(middleware.CORS(cfg.CORS))
	r.Use(middleware.CSRF(vclient))
	r.Use(middleware.Auth(cfg.JWT))
	r.Use(middleware.RateLimit(vclient, cfg.RateLimit, cfg.JWT.Secret, cfg.IsProduction()))
	r.Use(middleware.RLS(pool, cfg.DB.StatementTimeout))
	r.Use(middleware.SecurityHeaders)
	// Global 10MB body cap; the KYC document upload gets a 12MB cap so a 10MB
	// file plus its multipart envelope fits (the service still enforces 10MB on
	// the file bytes themselves).
	r.Use(middleware.BodyLimitWithOverrides(10<<20, map[string]int64{
		"/api/student/kyc": 12 << 20,
		"/api/guide/kyc":   12 << 20,
	}))

	// Health check (no auth required) includes live dependency latency so region
	// or cold-start regressions are visible without log archaeology.
	r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()
		probe := platformdb.ProbeDependencies(ctx, pool, vclient)
		w.Header().Set("Content-Type", "application/json")
		status := http.StatusOK
		if probe.Status != "ok" {
			status = http.StatusServiceUnavailable
		}
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(probe)
	})

	var stopSweeps context.CancelFunc

	// API route group — each domain registers under /api/<domain>.
	r.Route("/api", func(r chi.Router) {
		// Realtime WebSocket channel — GET /api/ws (upgrade, ticket auth) and
		// POST /api/ws/ticket. RLS middleware bypasses this route (server-
		// architecture §5.6a): the handshake holds zero DB connections.
		rtHandler.Routes(r)

		// Catalog domain — GET /api/colleges (search), GET /api/colleges/{id}
		// and the college self-service portal (M3): /api/college/*.
		r2Svc := r2.New(cfg.R2.AccountID, cfg.R2.Bucket, cfg.R2.AccessKey, cfg.R2.SecretKey, cfg.R2.Endpoint)
		catalogRepo := catalog.NewRepository()
		catalogSvc := catalog.NewService(catalogRepo, r2Svc, platformcache.New(vclient))
		catalogHandler := catalog.NewHandler(catalogSvc)
		catalogHandler.Routes(r)

		// AARVETHU Trust Score engine (shared by the college portal, admissions
		// transitions, payout worker and the Super-Admin rules console). The
		// rule cache is primed at startup and refreshed after rule writes.
		trustRepo := trustscore.NewRepository()
		trustStore := trustscore.NewStore(trustRepo)
		if err := trustStore.RefreshWithPool(context.Background(), pool); err != nil {
			slog.Warn("trustscore: initial rule load failed, using defaults", "error", err)
		}
		trustSvc := trustscore.NewService(trustRepo, trustStore)

		portalSvc := catalog.NewPortalService(catalogRepo, r2Svc)
		portalSvc.SetTrustScore(trustSvc)
		portalSvc.SetEmailVerifier(cfg.OTPEmailSecret)
		portalHandler := catalog.NewPortalHandler(portalSvc)
		portalHandler.Routes(r)

		// Identity domain — /api/auth/{register,login,refresh,logout,me}.
		identityRepo := identity.NewRepository()
		identitySvc := identity.NewService(identityRepo, cfg.JWT, cfg.OTPDevCode, cfg.OTPMockEnabled, cfg.QATestAccountsEnabled, identity.NewFirebaseVerifier(cfg.Firebase.ProjectID), cfg.IsProduction())
		identityHandler := identity.NewHandler(identitySvc, cfg.IsProduction(), cfg.RateLimit, cfg.OTPEmailSecret)
		identityHandler.Routes(r)

		// System domain — /api/legal/terms (public read of current legal docs).
		systemRepo := system.NewRepository()
		systemHandler := system.NewHandler(systemRepo)
		systemHandler.Routes(r)

		// Landing partners + hero — GET /api/partners and GET /api/landing/hero
		// (public) plus the Super Admin management routes at /api/admin/partners
		// and /api/admin/landing/hero (create/edit/reorder/delete + WEBP logo/hero
		// upload). RLS-scoped (public read + admin write).
		partnersRepo := partners.NewRepository()
		partnersSvc := partners.NewService(partnersRepo, r2Svc)
		partnersHandler := partners.NewHandler(partnersSvc)
		partnersHandler.Routes(r)

		// Inbound partner-request intake — POST /api/partner-requests (public,
		// CSRF-exempt, strict/IP rate limited) plus the Super Admin triage queue
		// at /api/admin/partner-requests (migration 080).
		partnerReqRepo := partnerreq.NewRepository()
		partnerReqSvc := partnerreq.NewService(partnerReqRepo)
		partnerReqHandler := partnerreq.NewHandler(partnerReqSvc, cfg.OTPEmailSecret)
		partnerReqHandler.Routes(r)

		// Student domain — /api/student (profile, saved, compare) for students.
		studentRepo := student.NewRepository()
		studentSvc := student.NewService(studentRepo, r2Svc)
		studentHandler := student.NewHandler(studentSvc)
		studentHandler.Routes(r)

		// Consultant platform — lead marketplace, credits wallet, guidance,
		// CRM, access grants, and grant-checked act-as workflows.
		paymentGW := payment.New() // shared internal mock gateway (no money)
		admissionsRepo := admissions.NewRepository()
		admissionsSvc := admissions.NewService(admissionsRepo)
		creditsRepo := credits.NewRepository()
		creditsSvc := credits.NewService(creditsRepo)
		// Sponsored college placement — the sponsor console + the per-click
		// billing hooked into the guide lead event in the same transaction.
		sponsorRepo := sponsor.NewRepository()
		billingRepo := billing.NewRepository()
		billingSvc := billing.NewService(billingRepo)
		billingHandler := billing.NewHandler(billingSvc)
		billingHandler.Routes(r)
		sponsorSvc := sponsor.NewService(sponsorRepo, creditsSvc, paymentGW, billingSvc)
		sponsorHandler := sponsor.NewHandler(sponsorSvc)
		sponsorHandler.Routes(r)

		payCfg, err := payments.LoadConfigFromEnv()
		if err != nil {
			panic("payments configuration invalid: " + err.Error())
		}
		rzClient, err := payments.NewClient(payCfg)
		if err != nil {
			panic("payments client init failed: " + err.Error())
		}
		paymentsHandler := payments.NewHandler(payments.NewService(rzClient, payCfg))
		paymentsHandler.Routes(r)
		// Growth tier paid-skip uses the same internal mock gateway + shared
		// credits wallet (wired here because portalSvc is built earlier).
		portalSvc.SetGrowthBilling(paymentGW, creditsSvc)
		guideRepo := guide.NewRepository()
		guideSvc := guide.NewService(guideRepo, creditsSvc, paymentGW, publisher, admissionsSvc, sponsorSvc)
		guideSvc.SetKYCStore(r2Svc)
		// Bind anonymous landing guidance requests to a user when they register
		// or log in by mobile (identity never imports crm — narrow Claimer).
		identitySvc.SetClaimer(guideSvc)
		guideHandler := guide.NewHandler(guideSvc, cfg.OTPEmailSecret)
		guideHandler.SetProofStore(r2Svc)
		guideHandler.Routes(r)

		// Admissions domain — applications, drafts, timeline, the M2 status
		// machine, payments, withdraw/cancel-admission, and refunds.
		statusSvc := admissions.NewStatusService(admissionsRepo, publisher)
		statusSvc.SetTrustScore(trustSvc)
		paySvc := admissions.NewPaymentService(admissionsRepo, paymentGW, systemRepo, publisher)
		paySvc.SetObserver(guideSvc)
		paySvc.SetTrustScore(trustSvc)
		lifeSvc := admissions.NewLifecycleService(admissionsRepo, publisher)
		lifeSvc.SetTrustScore(trustSvc)
		admissionsHandler := admissions.NewHandler(admissionsSvc, statusSvc, paySvc, lifeSvc)
		admissionsHandler.Routes(r)

		// Engagement domain — /api/notifications (list/unread/read-all) and
		// /api/chats (student↔college threads). M4.
		engagementRepo := engagement.NewRepository()
		engagementSvc := engagement.NewService(engagementRepo, publisher)
		engagementHandler := engagement.NewHandler(engagementSvc)
		engagementHandler.Routes(r)

		// Admin domain — /api/admin (college verify/suspend,
		// funnel, review moderation, audit log, applications, payments,
		// refunds, college detail, raise question). M5.
		adminRepo := admin.NewRepository()
		adminSvc := admin.NewService(adminRepo)
		adminConsole := admin.NewConsoleService(adminRepo, &portalAdapter{repo: catalogRepo, portal: portalSvc}, publisher)
		adminHandler := admin.NewHandler(adminSvc, adminRepo, adminConsole)
		adminHandler.SetGuideService(guideSvc)
		adminHandler.SetTrustStore(trustStore)
		// Incident console + the public client report endpoint (§5.18). One
		// service backs both; the recorder is the single capture write path.
		incidentsSvc := incidents.NewService(incidents.NewRepository(incident.NewStore(pool)), recorder)
		adminHandler.SetIncidents(incidentsSvc)
		incidentsHandler := incidents.NewHandler(incidentsSvc, cfg.RateLimit, cfg.Incidents.MaxBodyBytes)
		incidentsHandler.Routes(r)
		adminHandler.SetRescoreAll(func(ctx context.Context, tx pgx.Tx) error {
			ids, err := trustSvc.CollegeIDs(ctx, tx)
			if err != nil {
				return err
			}
			for _, id := range ids {
				detail, err := catalogRepo.GetCollegeByIDAnyStatus(ctx, tx, id)
				if err != nil || detail == nil {
					continue
				}
				completion := portalSvc.ComputeCompletion(detail)
				base := portalSvc.ComputeARV(ctx, tx, detail, completion.Percent)
				if _, err := trustSvc.Recompute(ctx, tx, id, base.Score); err != nil {
					continue
				}
			}
			return nil
		})
		// Portal editor FIRST, admin second: both mount under
		// /admin/colleges/{…} and share one chi param node. The later admin
		// registration must win the shared node's GET/POST/DELETE endpoints
		// and its static children (/verify, …) must beat the portal's /* ;
		// see admin/handler.go and registerAdminCollegeRoutes below.
		registerAdminCollegeRoutes(r, adminHandler, portalHandler)

		// Support domain — /api/support (tickets list/close). Backs the
		// SupportArea console; review moderation is shared
		// with the admin endpoints. P7.
		supportRepo := support.NewRepository()
		supportHandler := support.NewHandler(supportRepo)
		supportHandler.Routes(r)

		// V4.0 Batch 2 operational surfaces (support queues, compliance,
		// refunds, certificates, guide referrals/invoices).
		v4opsHandler := v4ops.NewHandler(v4ops.NewRepository())
		v4opsHandler.Routes(r)
		v4opsHandler.RegisterBatch3(r)
		v4opsHandler.RegisterWave1(r)

		// Dec 31 external-admission workflow (ADR-0003): proof upload to
		// private R2, two-step review, pre-link consent, G01–G13 register.
		v4opsHandler.SetObjectStore(r2Svc)
		v4opsHandler.RegisterDec31(r)
		v4opsHandler.RegisterSecondDashboard(r)
		v4opsHandler.RegisterModuleReleases(r)
		v4opsHandler.RegisterWave3(r)
		v4opsHandler.RegisterWave4(r)
		v4opsHandler.RegisterWave5(r)
		v4opsHandler.RegisterWave6(r)
		v4opsHandler.RegisterWave7(r)
		sweepCtx, sweepCancel := context.WithCancel(context.Background())
		go v4ops.RunExternalSweep(sweepCtx, pool, r2Svc, 15*time.Minute)
		go v4ops.RunSLASweep(sweepCtx, pool, 15*time.Minute)
		stopSweeps = sweepCancel
	})

	// Graceful shutdown: stop background sweeps, then drain the incident writer
	// before the realtime hub so in-flight entries are persisted, then close WS.
	return r, func() {
		if stopSweeps != nil {
			stopSweeps()
		}
		recorder.Close()
		hub.Close()
	}
}

// releaseOf returns the deployed revision for log/incident attribution.
func releaseOf(cfg *config.Config) string {
	if v := os.Getenv("RENDER_GIT_COMMIT"); v != "" {
		return v
	}
	return ""
}

// registerAdminCollegeRoutes mounts the catalog portal editor and the admin
// routes on the shared /admin router in the one order that keeps every
// documented URL resolvable.
//
// catalog.PortalHandler.AdminRoutes mounts /admin/colleges/{collegeId} (the
// explicit-id profile editor) and admin.Handler.Routes registers the
// /admin/colleges/{id} family (detail, verify, correct, suspend,
// reset-password, delete) on the same parent node. chi's static+param
// precedence makes an exact param node win over the /admin/* catch-all that
// feeds the admin subrouter, so the family must live on this node. It must be
// registered AFTER the portal mount, because a later registration overwrites
// the shared node's per-method endpoints. The portal's static children
// (/profile, /legal, …) are unaffected. See internal/router/routes_test.go.
func registerAdminCollegeRoutes(r chi.Router, adminHandler *admin.Handler, portalHandler *catalog.PortalHandler) {
	portalHandler.AdminRoutes(r)
	adminHandler.Routes(r)
}
