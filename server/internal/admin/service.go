 // admin service — verification/suspend business rules (M5).
 // Reference logic (L1417–1436, L1470–1471):
 //   Approve: only when partner_status ∈ {submitted, under_verification} →
 //            verified. Audit "College status → verified".
 //   Correct: only when submitted/under_verification → correction_required +
 //            correction_note. Audit (the reference inline path doesn't audit;
 //            we DO, per trust-rule §12.7 — documented).
 //   Suspend/restore: toggle verified ↔ suspended + required reason.
 //            Audit "Suspend/restore: <type>".
 package admin
 
 import (
 	"context"
 
 	"github.com/jackc/pgx/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 )
 
 // Service holds admin business logic.
 type Service struct {
 	repo *Repository
 }
 
 func NewService(repo *Repository) *Service {
 	return &Service{repo: repo}
 }
 
 // VerifyCollege approves a pending college (reference L1470).
 func (s *Service) VerifyCollege(ctx context.Context, tx pgx.Tx, adminEmail, collegeID string) error {
 	status, err := s.repo.GetCollegeStatus(ctx, tx, collegeID)
 	if err != nil {
 		return err
 	}
 	if status != "submitted" && status != "under_verification" {
 		return phttp.NewBadRequest("college must be submitted or under verification to approve")
 	}
 	if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "verified"); err != nil {
 		return err
 	}
 	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "College status → verified", "college:"+collegeID)
 }
 
 // RequestCorrection sets correction_required + note (reference L1471). The
 // college immediately disappears from student search (search filters verified).
 func (s *Service) RequestCorrection(ctx context.Context, tx pgx.Tx, adminEmail, collegeID, note string) error {
 	if note == "" {
 		return phttp.NewBadRequest("correction note is required")
 	}
 	status, err := s.repo.GetCollegeStatus(ctx, tx, collegeID)
 	if err != nil {
 		return err
 	}
 	if status != "submitted" && status != "under_verification" {
 		return phttp.NewBadRequest("college must be submitted or under verification to request correction")
 	}
 	if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "correction_required"); err != nil {
 		return err
 	}
 	if err := s.repo.SetCorrectionNote(ctx, tx, collegeID, note); err != nil {
 		return err
 	}
 	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "College correction requested", "college:"+collegeID)
 }
 
 // SuspendCollege toggles verified ↔ suspended with a required reason
 // (reference L1418–1436).
 func (s *Service) SuspendCollege(ctx context.Context, tx pgx.Tx, adminEmail, collegeID, reason string) error {
 	status, err := s.repo.GetCollegeStatus(ctx, tx, collegeID)
 	if err != nil {
 		return err
 	}
 	if status == "suspended" {
 		// Restore back to verified.
 		if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "verified"); err != nil {
 			return err
 		}
 		_ = s.repo.SetCorrectionNote(ctx, tx, collegeID, "")
 		return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Suspend/restore: college", "college:"+collegeID)
 	}
 	if reason == "" {
 		return phttp.NewBadRequest("suspend reason is required")
 	}
 	if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "suspended"); err != nil {
 		return err
 	}
 	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Suspend/restore: college", "college:"+collegeID)
 }
 
 // SuspendStudent toggles a student's suspension (reference L1420–1424).
 func (s *Service) SuspendStudent(ctx context.Context, tx pgx.Tx, adminEmail, userID string, suspend bool, reason string) error {
 	if suspend && reason == "" {
 		return phttp.NewBadRequest("suspend reason is required")
 	}
 	if err := s.repo.SetStudentSuspended(ctx, tx, userID, suspend, reason); err != nil {
 		return err
 	}
 	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Suspend/restore: student", "user:"+userID)
 }

(End of file - total 99 lines)