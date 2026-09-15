 // Package router mounts all domain route groups on the chi router.
 // server-architecture.md §3.2: each domain module registers its own routes.
 package router
 
import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/domain/admissions"
	"github.com/aarvethu/server/internal/domain/catalog"
	"github.com/aarvethu/server/internal/domain/engagement"
	"github.com/aarvethu/server/internal/admin"
	"github.com/aarvethu/server/internal/support"
	"github.com/aarvethu/server/internal/domain/identity"
	"github.com/aarvethu/server/internal/domain/student"
	"github.com/aarvethu/server/internal/domain/system"
	// DigiLocker integration disabled (AGENTS.md §3.2) — import commented out.
	// "github.com/aarvethu/server/internal/integration/digilocker"
	"github.com/aarvethu/server/internal/integration/payment"
	"github.com/aarvethu/server/internal/integration/r2"
	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/middleware"
	"github.com/aarvethu/server/internal/platform/realtime"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/valkey-io/valkey-go"
)

// New builds the chi router with the full middleware chain and all domain routes.
// Middleware order (server-architecture.md §4):
// Request → recover → logger → cors → ratelimit → csrf → auth → rls → handler
//
// It returns the handler plus a close func that gracefully shuts down the
// realtime hub (all hijacked WebSocket connections + the Valkey bridge).
func New(cfg *config.Config, pool *pgxpool.Pool, vclient valkey.Client) (http.Handler, func()) {
	r := chi.NewRouter()

	// Realtime: the Valkey-backed publisher + the WS hub + the RLS authorizer.
	// Built in the composition root so domains get only the Publisher interface
	// (they never import WS details) and the hub holds all connection state.
	publisher := realtime.NewValkeyPublisher(vclient)
	authorizer := &chatAuthorizer{pool: pool}
	hub := realtime.NewHub(cfg.WS, authorizer, vclient)
	rtHandler := realtime.NewHandler(cfg.WS, hub, vclient)

	// Middleware chain — each function returns func(http.Handler) http.Handler,
	// which is exactly what chi's r.Use expects.
	r.Use(middleware.Recover)
	r.Use(middleware.Logger)
	r.Use(middleware.CORS(cfg.CORS))
	r.Use(middleware.RateLimit(vclient, 100, 200))
	r.Use(middleware.CSRF(vclient))
	r.Use(middleware.Auth(cfg.JWT))
	r.Use(middleware.RLS(pool))
	r.Use(middleware.SecurityHeaders)
	r.Use(middleware.RequestID)
	r.Use(middleware.BodyLimit(10 << 20)) // 10MB

	// Health check (no auth required — middleware passes through without a token).
	r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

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
  		catalogSvc := catalog.NewService(catalogRepo, r2Svc)
  		catalogHandler := catalog.NewHandler(catalogSvc)
  		catalogHandler.Routes(r)

  		portalSvc := catalog.NewPortalService(catalogRepo, r2Svc)
  		portalHandler := catalog.NewPortalHandler(portalSvc)
  		portalHandler.Routes(r)
 
 		// Identity domain — /api/auth/{register,login,refresh,logout,me}.
 		identityRepo := identity.NewRepository()
 		identitySvc := identity.NewService(identityRepo, cfg.JWT, cfg.OTPDevCode, cfg.OTPMockEnabled, cfg.IsProduction())
 		identityHandler := identity.NewHandler(identitySvc, cfg.IsProduction())
 		identityHandler.Routes(r)
 
 		// System domain — /api/legal/terms (public read of current legal docs).
 		systemRepo := system.NewRepository()
 		systemHandler := system.NewHandler(systemRepo)
 		systemHandler.Routes(r)
 
 		// Student domain — /api/student (profile, saved, compare) for students.
 		studentRepo := student.NewRepository()
 		studentSvc := student.NewService(studentRepo)
 		studentHandler := student.NewHandler(studentSvc)
 		studentHandler.Routes(r)
 
 		// Admissions domain — /api/applications (list/create/draft/timeline),
 		// /api/applications/{id}/documents + /api/documents/{id}/view
 		// (M1 document pipeline: real R2/MinIO storage via the SigV4 path),
 		// the M2 status machine, payments, withdraw/cancel-admission, refunds.
		admissionsRepo := admissions.NewRepository()
		admissionsSvc := admissions.NewService(admissionsRepo)
		statusSvc := admissions.NewStatusService(admissionsRepo, publisher)
		paymentGW := payment.New() // mock-only gateway — Razorpay disabled (AGENTS.md §3.2)
		paySvc := admissions.NewPaymentService(admissionsRepo, paymentGW, systemRepo, publisher)
		lifeSvc := admissions.NewLifecycleService(admissionsRepo, publisher)
 		admissionsHandler := admissions.NewHandler(admissionsSvc, statusSvc, paySvc, lifeSvc)
 		admissionsHandler.Routes(r)

  		docSvc := admissions.NewDocumentService(admissionsRepo, r2Svc, cfg.R2.Bucket)
  		docHandler := admissions.NewDocumentHandler(docSvc)
  		docHandler.Routes(r)
 
		// Engagement domain — /api/notifications (list/unread/read-all) and
		// /api/chats (student↔college threads). M4.
		engagementRepo := engagement.NewRepository()
		engagementSvc := engagement.NewService(engagementRepo, publisher)
		engagementHandler := engagement.NewHandler(engagementSvc)
		engagementHandler.Routes(r)
 
 		// Admin domain — /api/admin (college verify/suspend, global search,
 		// funnel, review moderation, audit log, applications, payments,
 		// refunds, college detail, raise question). M5.
		adminRepo := admin.NewRepository()
		adminSvc := admin.NewService(adminRepo)
		adminConsole := admin.NewConsoleService(adminRepo, &portalAdapter{repo: catalogRepo, portal: portalSvc}, publisher)
 		adminHandler := admin.NewHandler(adminSvc, adminRepo, adminConsole)
 		adminHandler.Routes(r)
 
 		// DigiLocker integration DISABLED (user-directed deviation, 2026-09-15,
		// AGENTS.md §3.2): routes /api/digilocker/{connect,status} are not
		// mounted. Re-enable by uncommenting when real credentials arrive.
		// dlSvc := digilocker.New(cfg.DigiLocker.ClientID, cfg.DigiLocker.ClientSecret, cfg.DigiLocker.Mode)
		// dlHandler := digilocker.NewHandler(dlSvc)
		// dlHandler.Routes(r)
 
 		// Support domain — /api/support (tickets list/close, flat documents
 		// list). Backs the SupportArea console; review moderation is shared
 		// with the admin endpoints. P7.
 		supportRepo := support.NewRepository()
 		supportHandler := support.NewHandler(supportRepo)
 		supportHandler.Routes(r)
	})

	return r, hub.Close
}
