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
 	"github.com/aarvethu/server/internal/integration/digilocker"
 	"github.com/aarvethu/server/internal/integration/payment"
 	"github.com/aarvethu/server/internal/integration/r2"
 	"github.com/aarvethu/server/internal/platform/config"
 	"github.com/aarvethu/server/internal/platform/middleware"
 	"github.com/jackc/pgx/v5/pgxpool"
 	"github.com/valkey-io/valkey-go"
 )
 
 // New builds the chi router with the full middleware chain and all domain routes.
 // Middleware order (server-architecture.md §4):
 // Request → recover → logger → cors → ratelimit → csrf → auth → rls → handler
 func New(cfg *config.Config, pool *pgxpool.Pool, vclient valkey.Client) http.Handler {
 	r := chi.NewRouter()
 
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
 		// Catalog domain — GET /api/colleges (search), GET /api/colleges/{id}
 		// and the college self-service portal (M3): /api/college/*.
 		catalogRepo := catalog.NewRepository()
 		catalogSvc := catalog.NewService(catalogRepo)
 		catalogHandler := catalog.NewHandler(catalogSvc)
 		catalogHandler.Routes(r)
 
 		portalSvc := catalog.NewPortalService(catalogRepo)
 		portalHandler := catalog.NewPortalHandler(portalSvc)
 		portalHandler.Routes(r)
 
 		// Identity domain — /api/auth/{register,login,refresh,logout,me}.
 		identityRepo := identity.NewRepository()
 		identitySvc := identity.NewService(identityRepo, cfg.JWT)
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
 		statusSvc := admissions.NewStatusService(admissionsRepo)
 		paymentGW := payment.New(cfg.Payment.Mode, cfg.Payment.RazorpayKeyID, cfg.Payment.RazorpaySecret, cfg.Payment.WebhookSecret)
 		paySvc := admissions.NewPaymentService(admissionsRepo, paymentGW, systemRepo)
 		lifeSvc := admissions.NewLifecycleService(admissionsRepo)
 		admissionsHandler := admissions.NewHandler(admissionsSvc, statusSvc, paySvc, lifeSvc)
 		admissionsHandler.Routes(r)
 
 		r2Svc := r2.New(cfg.R2.AccountID, cfg.R2.Bucket, cfg.R2.AccessKey, cfg.R2.SecretKey, cfg.R2.Endpoint)
 		docSvc := admissions.NewDocumentService(admissionsRepo, r2Svc, cfg.R2.Bucket)
 		docHandler := admissions.NewDocumentHandler(docSvc)
 		docHandler.Routes(r)
 
 		// Engagement domain — /api/notifications (list/unread/read-all) and
 		// /api/chats (student↔college threads). M4.
 		engagementRepo := engagement.NewRepository()
 		engagementSvc := engagement.NewService(engagementRepo)
 		engagementHandler := engagement.NewHandler(engagementSvc)
 		engagementHandler.Routes(r)
 
 		// Admin domain — /api/admin (college verify/suspend, global search,
 		// funnel, review moderation, audit log, applications, payments,
 		// refunds, college detail, raise question). M5.
 		adminRepo := admin.NewRepository()
 		adminSvc := admin.NewService(adminRepo)
 		adminConsole := admin.NewConsoleService(adminRepo, portalAdapter{repo: catalogRepo, portal: portalSvc})
 		adminHandler := admin.NewHandler(adminSvc, adminRepo, adminConsole)
 		adminHandler.Routes(r)
 
 		// DigiLocker integration — POST /api/digilocker/connect. Placeholder
 		// mock mode while DIGILOCKER_CLIENT_ID is empty (AGENTS.md §3.2); real
 		// OAuth + document fetch lands in P4.
 		dlSvc := digilocker.New(cfg.DigiLocker.ClientID, cfg.DigiLocker.ClientSecret, cfg.DigiLocker.Mode)
 		dlHandler := digilocker.NewHandler(dlSvc)
 		dlHandler.Routes(r)
 
 		// Support domain — /api/support (tickets list/close, flat documents
 		// list). Backs the SupportArea console; review moderation is shared
 		// with the admin endpoints. P7.
 		supportRepo := support.NewRepository()
 		supportHandler := support.NewHandler(supportRepo)
 		supportHandler.Routes(r)
 	})
 
 	return r
 }

(End of file - total 133 lines)