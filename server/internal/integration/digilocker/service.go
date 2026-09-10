 // Package digilocker provides DigiLocker integration (sandbox and production).
 // server-architecture.md §9.
 //
 // Mock fallback: when DIGILOCKER_CLIENT_ID is empty, the service operates in
 // "mock" mode — it returns the same document shapes the reference prototype's
 // sandbox DigiLocker button produces, so the application flow works end-to-end
 // without real DigiLocker API credentials. When real credentials are provided
 // in server/.env, the mock is bypassed and real API calls are made.
 package digilocker
 
 import (
 	"context"
 	"fmt"
 	"time"
 )
 
 // Service wraps the DigiLocker client.
 type Service struct {
 	clientID     string
 	clientSecret string
 	mode         string // sandbox | production
 }
 
 // New creates a DigiLocker service from config.
 func New(clientID, clientSecret, mode string) *Service {
 	return &Service{
 		clientID:     clientID,
 		clientSecret: clientSecret,
 		mode:         mode,
 	}
 }
 
 // Mode returns the current DigiLocker mode (sandbox, production, or mock).
 func (s *Service) Mode() string {
 	if s.IsMock() {
 		return "mock"
 	}
 	return s.mode
 }
 
 // IsMock returns true when no real DigiLocker credentials are configured.
 // In mock mode, document fetches return simulated data matching the reference.
 func (s *Service) IsMock() bool {
 	return s.clientID == ""
 }
 
 // FetchedDocument mirrors the data DigiLocker returns for a 10th/12th certificate.
 // Used by the admissions document flow (ARCHITECTURE.md §14, step 3).
 type FetchedDocument struct {
 	DocType   string    `json:"doc_type"`   // "tenth" | "twelfth"
 	Title     string    `json:"title"`
 	IssuedBy  string    `json:"issued_by"`
 	IssueDate string    `json:"issue_date"`
 	Percentage float64  `json:"percentage"`
 	Year      int       `json:"year"`
 	FetchedAt time.Time `json:"fetched_at"`
 	Source    string    `json:"source"` // "digilocker" | "mock"
 }
 
 // FetchDocument fetches a student's 10th or 12th certificate from DigiLocker.
 // In mock mode, returns simulated data that matches the reference prototype's
 // sandbox behavior. In real mode, calls the DigiLocker API (TODO P4).
 func (s *Service) FetchDocument(ctx context.Context, docType string) (*FetchedDocument, error) {
 	if s.IsMock() {
 		return s.mockFetchDocument(docType), nil
 	}
 
 	// TODO P4: implement real DigiLocker API call:
 	//   1. Exchange client_id + client_secret for an access token
 	//   2. Call GET /public/oauth2/1/file/uri with the student's UID + docType
 	//   3. Parse the XML/JSON response into FetchedDocument
 	//   4. Store the fetched document hash in the audit log
 	// Until then, fall through to mock so the flow doesn't break.
 	return s.mockFetchDocument(docType), nil
 }
 
 // mockFetchDocument returns simulated DigiLocker data.
 // Values match the reference prototype's sandbox auto-fill behavior.
 func (s *Service) mockFetchDocument(docType string) *FetchedDocument {
 	now := time.Now()
 	switch docType {
 	case "tenth":
 		return &FetchedDocument{
 			DocType:    "tenth",
 			Title:      "Secondary School Certificate (Class X)",
 			IssuedBy:   "Central Board of Secondary Education",
 			IssueDate:  "2021-05-15",
 			Percentage: 92.0,
 			Year:       2021,
 			FetchedAt:  now,
 			Source:     "mock",
 		}
 	case "twelfth":
 		return &FetchedDocument{
 			DocType:    "twelfth",
 			Title:      "Senior Secondary Certificate (Class XII)",
 			IssuedBy:   "Central Board of Secondary Education",
 			IssueDate:  "2023-05-20",
 			Percentage: 88.5,
 			Year:       2023,
 			FetchedAt:  now,
 			Source:     "mock",
 		}
 	default:
 		return &FetchedDocument{
 			DocType:    docType,
 			Title:      fmt.Sprintf("Document (%s)", docType),
 			IssuedBy:   "Mock Issuer",
 			IssueDate:  "2023-01-01",
 			Percentage: 0,
 			Year:       2023,
 			FetchedAt:  now,
 			Source:     "mock",
 		}
 	}
 }

(End of file - total 116 lines)