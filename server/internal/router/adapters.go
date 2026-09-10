package router

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/admin"
	"github.com/aarvethu/server/internal/domain/catalog"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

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
		return nil, err
	}
	if detail == nil {
		return nil, phttp.NewNotFound("college not found")
	}

	completion := a.portal.ComputeCompletion(detail)
	arv := a.portal.ComputeARV(detail, completion.Percent)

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
