 ---
 
 ## 5. API Endpoint Map
 
 All endpoints under `/api`. All mutations return the updated resource. All errors return `{error: "message"}` with appropriate HTTP status.
 
 ### 5.1 Auth (`/api/auth`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why (trace) |
 |---|---|---|---|---|---|---|
 | POST | `/auth/register` | Public | `{email, password, mobile, role, name, dob?, ...}` | `{user}` + `Set-Cookie: aarvethu_at, aarvethu_rt` (httpOnly) | `auth_service.Register` | §14.3 S-1, §2.1 |
  | POST | `/auth/login` | Public | `{email, password, rememberMe}` | `{user}` + `Set-Cookie: aarvethu_at, aarvethu_rt` (httpOnly) | `auth_service.Login` | §14.6 X-1 |
  | POST | `/auth/refresh` | Public | (reads `aarvethu_rt` cookie) | `{accessToken, refreshToken}` + rotates `Set-Cookie` | `auth_service.Refresh` | Token rotation |
 | POST | `/auth/logout` | Authenticated | — | `204` + `Set-Cookie: ...; Max-Age=0` (clears cookies) | `auth_service.Logout` | §14.6 X-2 |
 | GET | `/auth/me` | Authenticated | — | `{user}` | `auth_service.Me` | Session restore |
 
 > **Token delivery — httpOnly cookies, not response-body strings.** Login/register/refresh set two httpOnly, Secure, SameSite=Lax cookies: `aarvethu_at` (access token, 15m) and `aarvethu_rt` (refresh token, 30d). The response body returns only the `user` object — the tokens never appear in JS-readable space. The reference (line 692) kept `session` in `localStorage`; this is the deliberate security upgrade (removes the XSS token-leak vector). See `client-architecture.md` §5.5 for the client side and §4.1/§4.4 for the server middleware.
 
 ### 5.2 Colleges (`/api/colleges`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/colleges` | Public | `?query&state&ownership&institutionType&courseLevel&hostel&openOnly&availOnly&minFee&maxFee&sort&limit` | `{colleges[], count}` | `catalog.Service.SearchColleges` | §14.3 S-4 — verified only; `courseLevel`/`minFee` added in the search redesign (§6.1f) |
| GET | `/colleges/cutoffs` | Public | — | `{cutoffs[], count}` | `catalog.Service.ListCutoffs` (migration 027) | Cutoff Predictor page — real college-published admission text; deterministic, no fabricated history |
| GET | `/colleges/stats` | Public | — | `{stats:{verified_colleges, students, courses, applications}}` | `catalog.Service.GetPlatformStats` (migration 028) | Home trust-strip aggregates (doc §6.1c) — real counts, supersedes 026's "no landing aggregates" rationale |
| GET | `/colleges/categories` | Public | — | `{categories:[{category,count}]}` | `catalog.Service.GetCategoryCounts` | Home "Explore by Category" tiles — only categories present in verified data |
| GET | `/colleges/facets` | Public | — | `{facets:{ownership:[{value,count}], course_level:[{value,count}]}}` | `catalog.Service.GetSearchFacets` (migration 030) | Search sidebar option counts (redesign §6.1f) — real counts over verified colleges |
 | GET | `/colleges/:id` | Public | — | `College` (full profile) | `college_service.GetProfile` | §14.3 S-6 |
 | PATCH | `/colleges/:id` | College (own) | Partial college fields | `College` | `college_service.Update` | §14.4 C-2 |
 | POST | `/colleges/:id/submit-verification` | College (own) | — | `College` | `college_service.SubmitVerification` | §14.4 C-3, §7.2 |
 | GET | `/colleges/:id/courses` | Public | — | `Course[]` | `course_service.List` | §14.3 S-6 courses tab |
 | POST | `/colleges/:id/courses` | College (own) | Course fields | `Course` | `course_service.Create` | §14.4 C-2 |
 | PATCH | `/colleges/:id/courses/:cid` | College (own) | Course fields | `Course` | `course_service.Update` | §14.4 C-2 |
 | DELETE | `/colleges/:id/courses/:cid` | College (own) | — | `204` | `course_service.Archive` | §14.4 C-2 |
 
 ### 5.3 Applications (`/api/applications`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/applications` | Student/College/Admin | `?status&collegeId&page&limit` | `{applications[], total, page}` | `application_service.List` | §14.3 S-8, §14.4 C-2. Paginated (default page=1, limit=20). College sees own apps; student sees own; admin sees all. |
 | GET | `/applications/:id` | Student/College/Admin | — | `Application` (full) | `application_service.Get` | §14.3 S-9 |
 | POST | `/applications` | Student | `{collegeId, courseId, documents, payment}` | `Application` | `application_service.Submit` | §14.3 S-7 |
 | PATCH | `/applications/:id/status` | College | `{action}` | `Application` | `application_service.Transition` | §7.1, §14.4 C-2 |
 | POST | `/applications/:id/withdraw` | Student | — | `Application` | `application_service.Withdraw` | §14.3 S-9 |
 | POST | `/applications/:id/cancel-admission` | Student | — | `Application` | `application_service.CancelAdmission` | §14.3 S-9 |
 | GET | `/applications/:id/timeline` | Student/College/Admin | — | `TimelineEntry[]` | `application_service.GetTimeline` | §14.3 S-9 |
 | POST | `/applications/draft` | Student | `{collegeId, courseId, step, formData}` | `Draft` | `application_service.SaveDraft` | §14.3 S-7 autosave |
 | GET | `/applications/draft` | Student | `?collegeId&courseId` | `Draft` | `application_service.GetDraft` | §14.3 S-7 resume |
 
 ### 5.4 Payments (`/api/payments`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | POST | `/payments/admission-fee` | Student | `{applicationId, method, amount}` | `Payment` | `payment_service.PayAdmissionFee` | §14.3 S-10 |
 | GET | `/payments` | Admin | `?page&limit` | `{payments[], total, page}` | `payment_service.List` | §14.5 SA-2 payments tab. Paginated. |
 | GET | `/payments/receipt/:id` | Student/Admin | — | PDF bytes or signed URL | `payment_service.Receipt` | §14.3 S-9 |
 
 > **`PayAdmissionFee` is the most critical endpoint.** It enforces trust rule §12.1 and must be **fully atomic** to prevent seat overselling and double-confirmation under concurrent load:
 >
 > 0. **Begin transaction** (the rls.go middleware has already acquired a pgx connection and started the transaction — this runs inside that transaction).
 > 1. **Lock the application row:** `SELECT * FROM admissions.applications WHERE id = $1 FOR UPDATE;` — prevents two concurrent payments for the same application.
 > 2. **Lock the course row:** `SELECT seats_remaining FROM catalog.courses WHERE id = $1 FOR UPDATE;` — prevents two concurrent payments from different students for the same course from racing on seat decrement.
 > 3. **Check no other confirmed admission** for this student: `SELECT 1 FROM admissions.applications WHERE student_id = $1 AND status = 'confirmed' AND id != $2 FOR UPDATE;` — if any row exists, return 409 Conflict. The `FOR UPDATE` locks any confirmed applications to prevent a race with a concurrent confirmation.
 > 4. **Check seats available:** if `seats_remaining <= 0`, return 409 Conflict (course full).
 > 5. **Atomic seat decrement:** `UPDATE catalog.courses SET seats_remaining = seats_remaining - 1 WHERE id = $1 AND seats_remaining > 0 RETURNING seats_remaining;` — the `WHERE seats_remaining > 0` is a belt-and-suspenders check. If 0 rows returned, the seat was taken by a concurrent transaction; rollback and return 409.
 > 6. Record payment (INSERT into `admissions.payments`).
 > 7. Set application status → `confirmed` + generate `admission_number`.
 > 8. Find all other applications with status `offer` for this student → set to `offer_unavailable`.
 > 9. For each `offer_unavailable` app: auto-create 70% application_fee refund request.
 > 10. Audit log: "Admission confirmed".
 > 11. **Commit transaction.** — all 11 steps commit or rollback as one unit.
 > 12. Notify student + affected colleges (after commit — notifications are fire-and-forget; if they fail, the admission is still confirmed).
 >
 > **Transaction isolation:** the transaction uses the default `READ COMMITTED` isolation level. The `FOR UPDATE` row locks make the critical sections serializable without the performance cost of `SERIALIZABLE`. Two concurrent payments for the same course serialize at step 2 (course row lock); the second waits for the first to commit, then sees the updated `seats_remaining`.
 >
 > **Cross-domain seat decrement (transactional integrity):** `catalog.CollegeLookup.DecrementSeats()` is called via the cross-domain interface (§3.5). To maintain atomicity, the interface method accepts a `pgx.Tx` parameter — the caller's transaction. The catalog implementation runs `UPDATE ... SET seats_remaining = seats_remaining - 1 WHERE ... AND seats_remaining > 0` using the passed transaction, not a new one. This ensures the seat decrement and the payment confirmation commit or rollback together. If the admission service transaction rolls back, the seat decrement rolls back too.
 
 ### 5.5 Refunds (`/api/refunds`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/refunds` | Admin | `?page&limit` | `{refunds[], total, page}` | `refund_service.List` | §14.5 SA-2. Paginated. |
 | POST | `/refunds/:id/approve` | Admin | `{note?}` | `RefundRequest` | `refund_service.Approve` | §14.5 SA-2 |
 | POST | `/refunds/:id/reject` | Admin | `{note?}` | `RefundRequest` | `refund_service.Reject` | §14.5 SA-2 |
 
 ### 5.6 Chats & Notifications (`/api/chats`, `/api/notifications`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/chats/:id` | Student/College | `?lastSeen&timeout=30` | `{messages[]}` | `chat_service.LongPoll` | §14.3 S-11 |
 | POST | `/chats/:id/messages` | Student/College | `{text}` | `Message` | `chat_service.SendMessage` | §14.3 S-9 |
 | GET | `/chats` | Student/College | `?page&limit` | `{chats[], total, page}` | `chat_service.List` | College questions tab. Paginated. |
 | GET | `/notifications` | Authenticated | `?lastSeen&timeout=30` | `{notifications[]}` | `notification_service.LongPoll` | TopBar bell |
 | POST | `/notifications/:id/read` | Authenticated | — | `204` | `notification_service.MarkRead` | TopBar bell |
 
 > **Long-poll implementation (connection-safe):** The handler does **not** hold a DB connection during the wait. The poll loop uses Valkey pub/sub, not DB polling:
 >
 > 1. **On message send** (e.g., `POST /chats/:id/messages`), after inserting the row, the service publishes to a Valkey channel: `PUBLISH chat:<chatID> <messageJSON>`.
 > 2. **On long-poll** (`GET /chats/:id?lastSeen=...&timeout=30`), the handler subscribes to the Valkey channel `chat:<chatID>`. It waits for a publish event (up to `timeout` seconds). No DB connection is held during the wait.
 > 3. **On event received:** the handler acquires a DB connection, queries `SELECT * FROM engagement.chat_messages WHERE chat_id = $1 AND created_at > $2`, responds with the new messages, and releases the connection.
 > 4. **On timeout:** the handler responds with an empty array. No DB query was made during the wait.
 >
 > The same pattern applies to notifications: `PUBLISH notif:<userEmail>` on new notification; long-poll subscribes to `notif:<userEmail>`.
 >
 > **Why not DB polling:** if 500 users have chats + notifications open, that's 1000 long-poll requests. DB polling every 2s would require 500 DB connections held for 30s each — exhausting the pgxpool (typically 25 connections). Valkey pub/sub holds zero DB connections during the wait; each handler subscribes to a Valkey channel (Valkey handles millions of pub/sub connections).
 >
 > **Fallback:** if Valkey is unavailable, the handler degrades to polling with a short interval (2s) but releases the DB connection between polls (acquire → query → release → sleep → repeat). This is slower but correct. The Valkey client (`valkeygo`) supports pub/sub natively.
 
 ### 5.7 Documents & DigiLocker (`/api/documents`, `/api/digilocker`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | POST | `/documents` | Student | Multipart file + `{applicationId, name}` | `Document` | `document_service.Upload` | §14.3 S-7 step 3 |
 | GET | `/documents/:id` | Student/College/Admin | — | `{url}` (presigned, 15min) | `document_service.GetSignedURL` | §14.3 S-9, §12.5 |
 | PATCH | `/documents/:id/verify` | College | — | `Document` | `document_service.Verify` | §14.4 C-2 |
 | POST | `/digilocker/fetch` | Student | `{applicationId, docType}` | `Document[]` | `digilocker_service.Fetch` | §14.3 S-7 step 3 |
 | GET | `/digilocker/status` | Authenticated | — | `{mode}` | `digilocker_service.Status` | UI display |
 
 > **Document audit:** Every `GET /documents/:id` (signed URL generation) writes to `system.audit_log` with `action='Document viewed'`, `resource='document:<id>'`. Trust rule §12.5.
 
 ### 5.8 Reviews (`/api/reviews`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | POST | `/colleges/:id/reviews` | Student | `{ratings, text}` | `Review` | `review_service.Create` | §14.3 S-6 reviews tab |
 | POST | `/reviews/:id/reply` | College | `{text}` | `Review` | `review_service.Reply` | §14.4 C-2 reviews tab |
 | POST | `/reviews/:id/moderate` | Admin/Support | `{action}` (approve/hide/report) | `Review` | `review_service.Moderate` | §14.5 SA-1/SA-2 |
 
 ### 5.9 Admin & Support (`/api/admin`, `/api/support`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/admin/overview` | Admin | — | `{stats}` | `admin_service.Overview` | §14.5 SA-2 overview |
 | GET | `/admin/students` | Admin | `?page&limit&q` | `{students[], total, page}` | `admin_service.ListStudents` | §14.5 SA-2 students. Paginated + optional search. |
 | POST | `/admin/students/:id/suspend` | Admin | `{reason}` | `User` | `admin_service.SuspendUser` | §14.5 SA-3 |
 | POST | `/admin/students/:id/restore` | Admin | — | `User` | `admin_service.RestoreUser` | §14.5 SA-3 |
 | GET | `/admin/colleges` | Admin | `?page&limit&q` | `{colleges[], total, page}` | `admin_service.ListColleges` | §14.5 SA-2 colleges. Paginated + optional search. |
 | POST | `/admin/colleges/:id/approve` | Admin | — | `College` | `admin_service.ApproveCollege` | §7.2, §14.5 SA-2 |
 | POST | `/admin/colleges/:id/correction` | Admin | `{note}` | `College` | `admin_service.RequestCorrection` | §7.2 |
 | POST | `/admin/colleges/:id/suspend` | Admin | `{reason}` | `College` | `admin_service.SuspendCollege` | §14.5 SA-4 |
 | POST | `/admin/colleges/:id/restore` | Admin | — | `College` | `admin_service.RestoreCollege` | §14.5 SA-4 |
 | POST | `/admin/questions` | Admin | `{toUserEmail?, toCollegeId?, subject, message}` | `Question` | `admin_service.RaiseQuestion` | §14.5 SA-5 |
 | GET | `/admin/questions` | Admin | `?page&limit` | `{questions[], total, page}` | `admin_service.ListQuestions` | Admin questions tab. Paginated. |
 | GET | `/questions/:id` | Student/College/Admin | — | `Question` (with responses) | `question_service.Get` | Target user/college views the question + existing responses |
 | POST | `/questions/:id/responses` | Student/College | `{text}` | `QuestionResponse` | `question_service.Respond` | Target user/college responds to an admin question. Writes to `engagement.question_responses`. |
 | GET | `/admin/audit-log` | Admin | `?page` | `AuditEntry[]` | `admin_service.AuditLog` | §14.5 SA-2 auditlogs |
 | GET | `/support/tickets` | Support/Admin | `?page&limit` | `{tickets[], total, page}` | `support_service.ListTickets` | §14.5 SA-1. Paginated. |
 | POST | `/support/tickets/:id/resolve` | Support/Admin | — | `Ticket` | `support_service.ResolveTicket` | §14.5 SA-1 |
 
 ### 5.10 Legal (`/api/legal`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/legal/terms` | Public | — | `TermsDoc` (current version) | `legal_service.GetTerms` | §14.6 X-3 |
 | GET | `/legal/refund-policy` | Public | — | `TermsDoc` | `legal_service.GetRefundPolicy` | §14.6 X-3 |
 | POST | `/legal/terms` | Admin | `{content}` | `TermsDoc` (new version) | `legal_service.PublishTerms` | §12.7 |
 | POST | `/legal/refund-policy` | Admin | `{content}` | `TermsDoc` | `legal_service.PublishRefundPolicy` | §12.7 |
 
 ### 5.11 Student Profile (`/api/student`)
 
 | Method | Path | Role | Body | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/student/profile` | Student | — | `StudentProfile` (personal + academic + preferences) | `student_service.GetProfile` | §14.3 S-2 |
 | PATCH | `/student/profile/personal` | Student | Personal fields | `StudentProfile` | `student_service.UpdatePersonal` | §14.3 S-2 |

(Showing lines 360-519 of 707. Use offset=520 to continue.)