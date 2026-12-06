package router

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/admin"
	"github.com/aarvethu/server/internal/domain/catalog"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/aarvethu/server/internal/platform/realtime"
)

// chatAuthorizer implements realtime.Authorizer: it answers whether a WS
// identity may subscribe to a chat topic by running a short RLS-scoped
// transaction against engagement.chats. Because RLS policies are enforced, the
// query returns only chats the user can see — the WHERE clause is belt-and-
// suspenders on top of the RLS-enforced trust (server-architecture §4.2).
type chatAuthorizer struct {
	pool             *pgxpool.Pool
	statementTimeout time.Duration
}

func (a *chatAuthorizer) CanSubscribeChat(ctx context.Context, id realtime.Identity, chatID string) bool {
	// Reconstruct the auth context from the ticket identity so SetRLSConfig can
	// scope the transaction as the user (same config RLS uses for REST).
	rctx := context.WithValue(ctx, pmw.CtxKey.UserID, id.UserID)
	rctx = context.WithValue(rctx, pmw.CtxKey.UserEmail, id.Email)
	rctx = context.WithValue(rctx, pmw.CtxKey.Role, id.Role)
	rctx = context.WithValue(rctx, pmw.CtxKey.CollegeID, id.CollegeID)

	conn, err := a.pool.Acquire(rctx)
	if err != nil {
		return false
	}
	defer conn.Release()

	tx, err := conn.BeginTx(rctx, pgx.TxOptions{})
	if err != nil {
		return false
	}
	defer tx.Rollback(rctx)

	if err := pmw.SetRLSConfig(rctx, tx, a.statementTimeout); err != nil {
		return false
	}

	var ok bool
	err = tx.QueryRow(rctx, `
		SELECT EXISTS(
			SELECT 1 FROM engagement.chats
			WHERE id = $1::uuid
			  AND (student_email = $2 OR college_id = $3)
		)`, chatID, id.Email, id.CollegeID).Scan(&ok)
	if err != nil {
		return false
	}
	return ok
}

// portalAdapter adapts the catalog domain to the admin PortalProvider so the
// Super Admin console can show completion/ARV for any college (including
// non-verified submitted profiles, which the admin must inspect).
//
// It is defined in the composition root (server-architecture.md §3.5) because
// it wires the admin and catalog domains together — the admin package never
// depends on catalog, and vice versa.
type portalAdapter struct {
	repo   *catalog.Repository
	portal *catalog.PortalService
}

// CollegeDetail implements admin.PortalProvider. It loads the college by any
// status, then delegates to the catalog PortalService for completion and ARV —
// the single source of truth for the reference formulas (no duplication).
func (a *portalAdapter) CollegeDetail(ctx context.Context, tx pgx.Tx, collegeID string) (*admin.CollegeDetailView, error) {
	detail, err := a.repo.GetCollegeByIDAnyStatus(ctx, tx, collegeID)
	if err != nil {
		if errors.Is(err, catalog.ErrNotFound) {
			return nil, phttp.NewNotFound("college not found")
		}
		return nil, err
	}
	if detail == nil {
		return nil, phttp.NewNotFound("college not found")
	}

	completion := a.portal.ComputeCompletion(detail)
	arv := a.portal.ComputeARV(ctx, tx, detail, completion.Percent)

	college := map[string]interface{}{
		"id":               detail.ID,
		"name":             detail.Name,
		"partner_status":   detail.PartnerStatus,
		"institution_type": detail.InstitutionType,
		"ownership":        detail.Ownership,
		"city":             detail.City,
		"state":            detail.State,
		"official_email":   detail.OfficialEmail,
		"official_phone":   detail.OfficialPhone,
		"course_count":     len(detail.Courses),
	}

	if detail.Representative != nil {
		college["rep_name"] = detail.Representative.Name
		college["rep_designation"] = detail.Representative.Designation
	} else {
		college["rep_name"] = ""
		college["rep_designation"] = ""
	}

	if detail.Legal != nil {
		college["legal_naac"] = detail.Legal.NAAC
		college["legal_aishe"] = detail.Legal.Aishe
		college["legal_aicte"] = detail.Legal.AICTE
	} else {
		college["legal_naac"] = ""
		college["legal_aishe"] = ""
		college["legal_aicte"] = ""
	}

	// Confidential bank details — exposed in the admin college detail modal
	// (Super Admin only, reference L1495–1497).
	if detail.BankDetails != nil {
		college["bank_account_name"] = detail.BankDetails.AccountName
		college["bank_account_number"] = detail.BankDetails.AccountNumber
		college["bank_ifsc"] = detail.BankDetails.IFSC
	} else {
		college["bank_account_name"] = ""
		college["bank_account_number"] = ""
		college["bank_ifsc"] = ""
	}

	return &admin.CollegeDetailView{
		College: college,
		ARV: admin.ARVView{
			Score: arv.Score,
			Level: arv.Level.Name,
		},
		Completion: admin.CompletionView{
			Percent: completion.Percent,
		},
	}, nil
}

// CollegeCompletion implements admin.PortalProvider — the completion percent
// plus the reference missing-section labels, computed by the catalog
// PortalService (single source of truth for the 12 checks).
func (a *portalAdapter) CollegeCompletion(ctx context.Context, tx pgx.Tx, collegeID string) (*admin.CompletionSummary, error) {
	detail, err := a.repo.GetCollegeByIDAnyStatus(ctx, tx, collegeID)
	if err != nil {
		if errors.Is(err, catalog.ErrNotFound) {
			return nil, phttp.NewNotFound("college not found")
		}
		return nil, err
	}
	if detail == nil {
		return nil, phttp.NewNotFound("college not found")
	}
	completion := a.portal.ComputeCompletion(detail)
	return &admin.CompletionSummary{
		Percent: completion.Percent,
		Missing: completion.MissingSections,
	}, nil
}

// CollegeCompletions implements the admin table's bulk completion path. The
// repository loads only the fields needed by the completion contract in one
// query; PortalService remains the sole owner of the 13-check formula.
func (a *portalAdapter) CollegeCompletions(ctx context.Context, tx pgx.Tx, collegeIDs []string) (map[string]int, error) {
	details, err := a.repo.ListCollegeCompletionDetails(ctx, tx, collegeIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]int, len(details))
	for id, detail := range details {
		out[id] = a.portal.ComputeCompletion(detail).Percent
	}
	return out, nil
}

// CollegeCompletionSummaries implements admin.PortalProvider. It reuses the
// same one-query bulk loader as CollegeCompletions and the catalog
// PortalService's completion formula, returning the missing-section labels
// the data-quality panel needs — one query for N colleges instead of N full
// portal graphs.
func (a *portalAdapter) CollegeCompletionSummaries(ctx context.Context, tx pgx.Tx, collegeIDs []string) (map[string]*admin.CompletionSummary, error) {
	details, err := a.repo.ListCollegeCompletionDetails(ctx, tx, collegeIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]*admin.CompletionSummary, len(details))
	for id, detail := range details {
		completion := a.portal.ComputeCompletion(detail)
		out[id] = &admin.CompletionSummary{
			Percent: completion.Percent,
			Missing: completion.MissingSections,
		}
	}
	return out, nil
}
