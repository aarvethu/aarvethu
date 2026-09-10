 │       └── admin/dashboard/page.tsx   # 10 tabs
 ├── components/
 │   ├── ui/                        # Shared primitives (§3.3) — domain-agnostic
 │   ├── icons.tsx                  # All SVGs (§3.4)
 │   ├── TopBar.tsx
 │   ├── StudentShell.tsx           # Sidebar + content card for the student area
 │   ├── NotificationBell.tsx       # Bell pill — shared student-shell + TopBar
 │   ├── SiteFooter.tsx             # Minimal public-route footer
 │   ├── ChatWidget.tsx
 │   ├── RegisterModal.tsx         # Student registration (mounted on /login)
 │   ├── PaymentModal.tsx
 │   ├── OfferReviewModal.tsx
 │   ├── SuspendModal.tsx
 │   ├── QuestionModal.tsx
 │   ├── ErrorBoundary.tsx
 │   ├── catalog/                   # Catalog-domain components
 │   │   ├── CollegeCard.tsx        # Reused in search/landing/saved
 │   │   ├── CollegeProfileTabs.tsx
 │   │   └── CourseCard.tsx
 │   ├── admissions/                # Admissions-domain components
 │   │   ├── ApplicationCard.tsx    # Student view
 │   │   ├── ApplyFlowSteps.tsx
 │   │   └── DocumentUploader.tsx
 │   └── engagement/                # Engagement-domain components
 │       ├── ChatMessage.tsx
 │       └── NotificationBell.tsx
 ├── features/                      # Domain-aligned feature modules
 │   ├── auth/                      # ← identity domain
 │   │   ├── api.ts                 # /auth endpoints
 │   │   ├── types.ts               # User, Session, AuthRequest
 │   │   └── useAuth.ts             # useQuery/useMutation
 │   ├── catalog/                   # ← catalog domain
 │   │   ├── api.ts                 # /colleges, /courses, /reviews
 │   │   ├── types.ts               # College, Course, Review
 │   │   ├── useColleges.ts         # search + profile queries
 │   │   ├── useCourses.ts
 │   │   └── useReviews.ts
 │   ├── student/                   # ← student domain
 │   │   ├── api.ts                 # /student/profile, saved, compare
 │   │   ├── types.ts               # StudentProfile, Preferences
 │   │   └── useStudentProfile.ts
 │   ├── admissions/                # ← admissions domain
 │   │   ├── api.ts                 # /applications, /payments, /refunds, /documents
 │   │   ├── types.ts               # Application, Payment, Refund, Document
 │   │   ├── useApplications.ts     # CRUD + status transitions
 │   │   ├── usePayments.ts
 │   │   └── useDocuments.ts
 │   ├── engagement/                # ← engagement domain
 │   │   ├── api.ts                 # /chats, /notifications, /support, /admin/questions
 │   │   ├── types.ts               # Chat, Message, Notification, Ticket, Question
 │   │   ├── useChats.ts
 │   │   ├── useNotifications.ts
 │   │   └── useLongPoll.ts         # Generic long-poll hook
   │   ├── system/                    # ← system domain
   │   │   ├── api.ts                 # /legal, /digilocker/status
   │   │   ├── types.ts               # TermsDoc, AppConfig
   │   │   └── useTerms.ts
   │   ├── support/                   # ← support console (separate from admin)
   │   │   ├── hooks.ts               # /support/tickets, /support/documents
   │   │   └── support-area.tsx       # 3-tab console: questions/reviews/documents
   │   └── admin/                     # ← admin console (separate area, same frontend)
   │       ├── hooks.ts               # /admin/* (incl. /admin/reviews moderation, applications, payments, refunds, college detail, raise question)
   │       ├── admin-area.tsx         # 10-tab console + global search + suspend/question/detail modals
   │       └── shared-panels.tsx      # TicketsPanel, ReviewModerationPanel, DocumentsList
   │                                   # — imported by BOTH support-area and admin-area
 ├── lib/
 │   ├── api-client.ts              # Fetch wrapper: base URL, auth header, error handling
 │   ├── tokens.ts                  # T object (§3.1)
 │   ├── utils.ts                   # fmtMoney, maskMobile, genCode, todayStr, validPct
 │   └── query-client.ts            # TanStack QueryClient config + cache key conventions
 └── styles/
     └── globals.css
 ```
 
 ### 6.3 Why domain-aligned (not flat)
 
 - **Flat `hooks/` + `lib/types.ts`** couples every feature to a single type file. Splitting the backend later means splitting the frontend too, and a flat structure has no seams.
 - **`features/<domain>/`** mirrors `internal/domain/<name>/` on the server. When `admissions` becomes a microservice, `client/src/features/admissions/` becomes the frontend module that talks to it — its own API base URL, its own types, its own hooks. No cross-feature type imports to untangle.
 - **Route groups `(public)`, `(catalog)`, `(student)`, etc.** are Next.js organizational folders that don't affect the URL. They make the domain alignment visible in the file tree without breaking the reference's routes (§4).
 - **Shared components stay in `components/`** (domain-agnostic primitives like `Card`, `Btn`, `Modal`) while domain-specific components live in `components/<domain>/`. This prevents `CollegeCard` from being imported by the admin feature module — it lives in `catalog`.

(Showing lines 352-431 of 489. Use offset=432 to continue.)