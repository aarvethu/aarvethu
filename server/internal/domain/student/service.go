 // Package student — service layer.
 // Business logic for the student domain: profile reads/updates and
 // saved_colleges / compare_list management.
 // Single mutation path: handler → service (validate) → repository (persist).
 package student
 
 import (
 	"context"
 	"errors"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	"github.com/jackc/pgx/v5"
 )
 
// Service holds the business logic for the student domain.
type Service struct {
	repo *Repository
	// kyc is the object-storage surface for KYC documents. May be nil in a
	// deployment without configured storage; KYC upload then returns a clear
	// 400 rather than panicking (mirrors the college media service).
	kyc KYCStore
}

func NewService(repo *Repository, kyc KYCStore) *Service {
	return &Service{repo: repo, kyc: kyc}
}
 
 // GetProfile returns the current user's full profile plus their saved and compare lists.
func (s *Service) GetProfile(ctx context.Context, tx pgx.Tx, userID string) (*StudentProfile, []string, []string, error) {
 	prof, err := s.repo.GetProfile(ctx, tx, userID)
 	if err != nil {
 		return nil, nil, nil, err
 	}
 	saved, err := s.repo.GetSavedColleges(ctx, tx, userID)
 	if err != nil {
 		return nil, nil, nil, err
 	}
 	compare, err := s.repo.GetCompareList(ctx, tx, userID)
 	if err != nil {
 		return nil, nil, nil, err
 	}
 	return prof, saved, compare, nil
 }
 
// UpdatePersonal updates the current user's personal info.
func (s *Service) UpdatePersonal(ctx context.Context, tx pgx.Tx, userID string, p PersonalInfo) error {
	for field, v := range map[string]string{
		"gender": p.Gender, "address": p.Address, "state": p.State,
		"district": p.District, "city": p.City, "pin": p.Pin,
	} {
		if len(v) > 100 {
			return phttp.NewBadRequest(field + " must be at most 100 characters")
		}
	}
	if err := s.repo.UpdatePersonal(ctx, tx, userID, p); err != nil {
		return err
	}
	return nil
}
 
 // UpdateAcademic updates the current user's academic info.
 func (s *Service) UpdateAcademic(ctx context.Context, tx pgx.Tx, userID string, a AcademicInfo) error {
 	if err := s.repo.UpdateAcademic(ctx, tx, userID, a); err != nil {
 		return err
 	}
 	return nil
 }
 
 // UpdatePreferences updates the current user's preferences.
 func (s *Service) UpdatePreferences(ctx context.Context, tx pgx.Tx, userID string, p PreferenceInfo) error {
 	if err := s.repo.UpdatePreferences(ctx, tx, userID, p); err != nil {
 		return err
 	}
 	return nil
 }
 
 // SaveCollege adds (toggle) a college to the user's saved list.
 func (s *Service) SaveCollege(ctx context.Context, tx pgx.Tx, userID, collegeID string) error {
 	if err := s.repo.CheckCollege(ctx, tx, collegeID); err != nil {
 		if errors.Is(err, ErrNotFound) {
 			return phttp.NewNotFound("college not found")
 		}
 		return phttp.NewBadRequest("invalid college_id")
 	}
 	return s.repo.AddSavedCollege(ctx, tx, userID, collegeID)
 }
 
 // UnsaveCollege removes a college from the user's saved list.
 func (s *Service) UnsaveCollege(ctx context.Context, tx pgx.Tx, userID, collegeID string) error {
 	removed, err := s.repo.RemoveSavedCollege(ctx, tx, userID, collegeID)
 	if err != nil {
 		return err
 	}
 	if !removed {
 		return phttp.NewNotFound("saved college not found")
 	}
 	return nil
 }
 
 // AddCompare adds a college to the compare list, enforcing the cap of 5.
 // The database trigger fn_compare_max5 (§012) is the authoritative cap; the
 // app-level check below plus the trigger both surface a 400 when full.
 func (s *Service) AddCompare(ctx context.Context, tx pgx.Tx, userID, collegeID string) error {
 	if err := s.repo.CheckCollege(ctx, tx, collegeID); err != nil {
 		if errors.Is(err, ErrNotFound) {
 			return phttp.NewNotFound("college not found")
 		}
 		return phttp.NewBadRequest("invalid college_id")
 	}
 	// Idempotent re-add of an already-compared college is allowed and doesn't count against the cap.
 	exists, err := s.repo.HasCompare(ctx, tx, userID, collegeID)
 	if err != nil {
 		return err
 	}
 	if !exists {
 		count, err := s.repo.CountCompare(ctx, tx, userID)
 		if err != nil {
 			return err
 		}
 		if count >= CompareCap {
 			return phttp.NewBadRequest("compare list is full: you can compare up to 5 colleges at a time")
 		}
 	}
 	if err := s.repo.AddCompare(ctx, tx, userID, collegeID); err != nil {
 		if errors.Is(err, ErrCompareFull) {
 			return phttp.NewBadRequest("compare list is full: you can compare up to 5 colleges at a time")
 		}
 		return err
 	}
 	return nil
 }
 
// RemoveCompare removes a college from the compare list.
func (s *Service) RemoveCompare(ctx context.Context, tx pgx.Tx, userID, collegeID string) error {
	removed, err := s.repo.RemoveCompare(ctx, tx, userID, collegeID)
	if err != nil {
		return err
	}
	if !removed {
		return phttp.NewNotFound("compare list entry not found")
	}
	return nil
}

// ImportantDates returns the admin-curated reference calendar (read-only; no
// mutation, so the single-path rules are untouched).
func (s *Service) ImportantDates(ctx context.Context, tx pgx.Tx) ([]ImportantDate, error) {
	return s.repo.ListImportantDates(ctx, tx)
}
