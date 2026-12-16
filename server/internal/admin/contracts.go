// admin/contracts.go — agreed per-college contract terms (AY 2027–28,
// Founding 100 grandfathering, migration 119).
//
// "Existing Founding 100 partners retain their agreed contractual benefits":
// catalog.college_contract_terms holds the money terms one college partner
// agreed, and every college-aware money reader resolves the contract first
// and pricing_master second (a NULL field means "use the platform price").
// Nothing is re-priced retroactively — a contract only changes what the NEXT
// transaction resolves.
//
// Routes (mounted under /api):
//
//	GET    /admin/partner-contracts          admin/support read
//	PUT    /admin/partner-contracts/{id}     super admin write (audited)
//	DELETE /admin/partner-contracts/{id}     super admin clear (audited)
package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// defaultContractRef is the campaign the grandfathering records.
const defaultContractRef = "FOUNDING-100"

// ContractTerms is one college's agreed money terms. A nil charge (or an
// empty price map) means the platform price in pricing_master applies.
type ContractTerms struct {
	CollegeID                string         `json:"college_id"`
	CollegeName              string         `json:"college_name"`
	ContractRef              string         `json:"contract_ref"`
	ApplicationServiceCharge *int           `json:"application_service_charge"`
	ConfirmedAdmissionCharge *int           `json:"confirmed_admission_charge"`
	MinCreditPurchase        *int           `json:"min_credit_purchase"`
	AdClickPrices            map[string]int `json:"ad_click_prices,omitempty"`
	SettlementDays           map[string]int `json:"settlement_days,omitempty"`
	EffectiveFrom            string         `json:"effective_from"`
	EffectiveTo              string         `json:"effective_to,omitempty"`
	Note                     string         `json:"note,omitempty"`
	Active                   bool           `json:"active"`
	UpdatedAt                string         `json:"updated_at,omitempty"`
}

// ContractTermsRequest is the PUT /admin/partner-contracts/{id} body.
type ContractTermsRequest struct {
	ContractRef              string         `json:"contract_ref"`
	ApplicationServiceCharge *int           `json:"application_service_charge"`
	ConfirmedAdmissionCharge *int           `json:"confirmed_admission_charge"`
	MinCreditPurchase        *int           `json:"min_credit_purchase"`
	AdClickPrices            map[string]int `json:"ad_click_prices"`
	SettlementDays           map[string]int `json:"settlement_days"`
	EffectiveFrom            string         `json:"effective_from"`
	EffectiveTo              string         `json:"effective_to"`
	Note                     string         `json:"note"`
}

// NormalizeContractRequest trims and validates a contract PUT so a malformed
// request is rejected with a field message before the SQL function runs (the
// function re-validates the money types as defence in depth). today is
// YYYY-MM-DD; an empty effective_from defaults to it, so a contract saved
// today is active today.
func NormalizeContractRequest(in ContractTermsRequest, today string) (ContractTermsRequest, string) {
	norm := ContractTermsRequest{
		ContractRef:              strings.TrimSpace(in.ContractRef),
		ApplicationServiceCharge: in.ApplicationServiceCharge,
		ConfirmedAdmissionCharge: in.ConfirmedAdmissionCharge,
		MinCreditPurchase:        in.MinCreditPurchase,
		EffectiveFrom:            strings.TrimSpace(in.EffectiveFrom),
		EffectiveTo:              strings.TrimSpace(in.EffectiveTo),
		Note:                     strings.TrimSpace(in.Note),
	}
	if norm.ContractRef == "" {
		norm.ContractRef = defaultContractRef
	}
	if n := len([]rune(norm.ContractRef)); n < 2 || n > 60 {
		return norm, "Contract reference must be 2–60 characters."
	}
	for _, c := range []struct {
		label string
		value *int
	}{
		{"Application service charge", norm.ApplicationServiceCharge},
		{"Confirmed admission charge", norm.ConfirmedAdmissionCharge},
		{"Minimum credit purchase", norm.MinCreditPurchase},
	} {
		if c.value != nil && *c.value < 0 {
			return norm, c.label + " must be zero or more."
		}
	}
	for _, p := range adPlacementOrder {
		if v, ok := in.AdClickPrices[p]; ok && v < 0 {
			return norm, "Click prices must be zero or more."
		}
	}
	for p := range in.AdClickPrices {
		known := false
		for _, k := range adPlacementOrder {
			if k == p {
				known = true
				break
			}
		}
		if !known {
			return norm, "Unknown advertisement placement: " + p + "."
		}
	}
	for _, d := range settlementFeeOrder {
		if v, ok := in.SettlementDays[d]; ok && v < 0 {
			return norm, "Settlement days must be zero or more."
		}
	}
	for d := range in.SettlementDays {
		known := false
		for _, k := range settlementFeeOrder {
			if k == d {
				known = true
				break
			}
		}
		if !known {
			return norm, "Unknown settlement window: " + d + "."
		}
	}
	if len(in.AdClickPrices) > 0 {
		norm.AdClickPrices = in.AdClickPrices
	}
	if len(in.SettlementDays) > 0 {
		norm.SettlementDays = in.SettlementDays
	}
	if norm.EffectiveFrom == "" {
		norm.EffectiveFrom = today
	}
	from, err := time.Parse("2006-01-02", norm.EffectiveFrom)
	if err != nil {
		return norm, "Effective from must be YYYY-MM-DD."
	}
	if norm.EffectiveTo != "" {
		to, err := time.Parse("2006-01-02", norm.EffectiveTo)
		if err != nil {
			return norm, "Effective to must be YYYY-MM-DD or empty."
		}
		if to.Before(from) {
			return norm, "Effective to must be on or after effective from."
		}
	}
	if len([]rune(norm.Note)) > 500 {
		return norm, "Note must be 500 characters or fewer."
	}
	norm.EffectiveFrom = from.Format("2006-01-02")
	return norm, ""
}

// ListPartnerContracts reads every agreed contract with its college name.
func (r *Repository) ListPartnerContracts(ctx context.Context, tx pgx.Tx) ([]ContractTerms, error) {
	rows, err := tx.Query(ctx, `
		SELECT t.college_id::text, COALESCE(c.name, ''), t.contract_ref,
		       t.application_service_charge, t.confirmed_admission_charge,
		       t.min_credit_purchase,
		       COALESCE(t.ad_click_prices, '{}'::jsonb),
		       COALESCE(t.settlement_days, '{}'::jsonb),
		       t.effective_from::text, COALESCE(t.effective_to::text, ''),
		       t.note,
		       (CURRENT_DATE >= t.effective_from
		        AND (t.effective_to IS NULL OR CURRENT_DATE <= t.effective_to)),
		       t.updated_at::text
		FROM catalog.college_contract_terms t
		LEFT JOIN catalog.colleges c ON c.id = t.college_id
		ORDER BY (CURRENT_DATE >= t.effective_from
		          AND (t.effective_to IS NULL OR CURRENT_DATE <= t.effective_to)) DESC,
		         COALESCE(c.name, '')
		LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ContractTerms{}
	for rows.Next() {
		var t ContractTerms
		if err := rows.Scan(&t.CollegeID, &t.CollegeName, &t.ContractRef,
			&t.ApplicationServiceCharge, &t.ConfirmedAdmissionCharge,
			&t.MinCreditPurchase, &t.AdClickPrices, &t.SettlementDays,
			&t.EffectiveFrom, &t.EffectiveTo, &t.Note, &t.Active,
			&t.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// SetPartnerContract writes one college's agreed terms through the SECURITY
// DEFINER function (super admin only, validated a second time in SQL).
func (r *Repository) SetPartnerContract(ctx context.Context, tx pgx.Tx, collegeID string, in ContractTermsRequest) error {
	prices, err := json.Marshal(in.AdClickPrices)
	if err != nil {
		return err
	}
	days, err := json.Marshal(in.SettlementDays)
	if err != nil {
		return err
	}
	var pricesArg, daysArg any
	if len(in.AdClickPrices) > 0 {
		pricesArg = string(prices)
	}
	if len(in.SettlementDays) > 0 {
		daysArg = string(days)
	}
	var toArg any
	if in.EffectiveTo != "" {
		toArg = in.EffectiveTo
	}
	_, err = tx.Exec(ctx, `
		SELECT catalog.fn_college_contract_terms_set(
			$1::uuid, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::date, $9::date, $10)`,
		collegeID, in.ContractRef, in.ApplicationServiceCharge,
		in.ConfirmedAdmissionCharge, in.MinCreditPurchase,
		nullableString(pricesArg), nullableString(daysArg),
		in.EffectiveFrom, toArg, in.Note)
	return err
}

// ClearPartnerContract removes one college's agreed terms.
func (r *Repository) ClearPartnerContract(ctx context.Context, tx pgx.Tx, collegeID string) (bool, error) {
	var removed bool
	err := tx.QueryRow(ctx,
		`SELECT catalog.fn_college_contract_terms_clear($1::uuid)`, collegeID).Scan(&removed)
	return removed, err
}

// nullableString turns an absent JSON argument into SQL NULL.
func nullableString(v any) any {
	s, ok := v.(string)
	if !ok || s == "" {
		return nil
	}
	return s
}

// contractError maps the SQL function's error codes to the API errors the
// console expects (never a bare 500 for a rule the user can fix).
func contractError(err error) error {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return err
	}
	switch pgErr.Code {
	case "22023":
		return phttp.NewBadRequest(pgErr.Message)
	case "P0002":
		return phttp.NewNotFound("college not found")
	case "42501":
		return phttp.NewForbidden("super admin role required")
	}
	return err
}

// GetPartnerContracts handles GET /admin/partner-contracts.
func (h *Handler) GetPartnerContracts(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	list, err := h.repo.ListPartnerContracts(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"contracts": list})
}

// PutPartnerContract handles PUT /admin/partner-contracts/{collegeId}.
func (h *Handler) PutPartnerContract(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	collegeID := chi.URLParam(r, "id")
	if !phttp.ValidUUID(collegeID) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	var in ContractTermsRequest
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	norm, problem := NormalizeContractRequest(in, time.Now().UTC().Format("2006-01-02"))
	if problem != "" {
		phttp.Error(w, http.StatusBadRequest, problem)
		return
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	if err := h.repo.SetPartnerContract(r.Context(), tx, collegeID, norm); err != nil {
		phttp.WriteError(w, contractError(err))
		return
	}
	h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Partner contract terms saved: "+norm.ContractRef,
		"catalog.college_contract_terms:"+collegeID)
	phttp.JSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"message": fmt.Sprintf("Contract terms saved (%s). New transactions use them.", norm.ContractRef),
	})
}

// DeletePartnerContract handles DELETE /admin/partner-contracts/{collegeId}.
func (h *Handler) DeletePartnerContract(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	collegeID := chi.URLParam(r, "id")
	if !phttp.ValidUUID(collegeID) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	removed, err := h.repo.ClearPartnerContract(r.Context(), tx, collegeID)
	if err != nil {
		phttp.WriteError(w, contractError(err))
		return
	}
	if !removed {
		phttp.Error(w, http.StatusNotFound, "no contract terms for this college")
		return
	}
	h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Partner contract terms cleared",
		"catalog.college_contract_terms:"+collegeID)
	phttp.JSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"message": "Contract terms cleared. Platform prices apply from the next transaction.",
	})
}
