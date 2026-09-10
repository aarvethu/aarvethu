 // document_service.go — application document pipeline (M1).
 //
 // Business rules from the reference (aarvethu-app-v8.html):
 //   - DEFAULT_DOCS checklist (L63–69): photo, govid, tenth, twelfth required;
 //     tc (Transfer Certificate) optional; plus a required Entrance Exam
 //     Scorecard iff the course has an exam other than "None" (L1118–1119).
 //   - Uploads store to real object storage (AGENTS.md §3.2 — R2/MinIO via the
 //     r2 package's SigV4 path, never mocked when credentials exist).
 //   - Documents are created with status 'uploaded' — never 'verified' at
 //     submit time (L1136–1140).
 //   - Every document VIEW by a college or admin appends to the audit log:
 //     action "Viewed student document: <name>" (L1264, trust rule §12.7).
 //   - No bulk export endpoint — single presigned views only (L1264 footer).
 package admissions
 
 import (
 	"bytes"
 	"context"
 	"fmt"
 	"io"
 	"path"
 	"strings"
 	"time"
 
 	"github.com/jackc/pgx/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	"github.com/aarvethu/server/internal/integration/r2"
 )
 
 // DocChecklistItem mirrors one reference DEFAULT_DOCS entry.
 type DocChecklistItem struct {
 	Key      string `json:"key"`
 	Name     string `json:"name"`
 	Required bool   `json:"required"`
 }
 
 // defaultDocs is the reference DEFAULT_DOCS (L63–69), verbatim.
 var defaultDocs = []DocChecklistItem{
 	{Key: "photo", Name: "Passport photo", Required: true},
 	{Key: "govid", Name: "Government ID", Required: true},
 	{Key: "tenth", Name: "10th Marksheet", Required: true},
 	{Key: "twelfth", Name: "12th Marksheet", Required: true},
 	{Key: "tc", Name: "Transfer Certificate", Required: false},
 }
 
 // MaxDocSize is the per-document upload cap (10MB, matching the global body limit).
 const MaxDocSize = 10 << 20
 
 // allowedDocExts are the permitted upload extensions.
 var allowedDocExts = map[string]bool{
 	".pdf": true, ".png": true, ".jpg": true, ".jpeg": true,
 }
 
 // DocumentService wires the document flow to the repository and object storage.
 type DocumentService struct {
 	repo   *Repository
 	r2     *r2.Service
 	bucket string
 }
 
 // NewDocumentService creates the document service.
 func NewDocumentService(repo *Repository, storage *r2.Service, bucket string) *DocumentService {
 	return &DocumentService{repo: repo, r2: storage, bucket: bucket}
 }
 
 // Checklist returns the document checklist for a course: the reference defaults
 // plus the entrance-exam scorecard iff the course requires an exam (L1118–1119).
 func (s *DocumentService) Checklist(ctx context.Context, tx pgx.Tx, courseID string) ([]DocChecklistItem, error) {
 	exam, err := s.repo.CourseExam(ctx, tx, courseID)
 	if err != nil {
 		return nil, err
 	}
 	list := append([]DocChecklistItem{}, defaultDocs...)
 	if exam != "" && exam != "None" {
 		list = append(list, DocChecklistItem{Key: "scorecard", Name: "Entrance Exam Scorecard", Required: true})
 	}
 	return list, nil
 }
 
 // Upload stores a document for the student's own application.
 // Flow: verify ownership → validate type/size → R2 Put → insert row
 // (status 'uploaded' — never 'verified' at upload, reference L1136–1140).
 // The checklist item (e.g. "10th Marksheet") is stored in Name.
 func (s *DocumentService) Upload(ctx context.Context, tx pgx.Tx, studentEmail, applicationID, checklistName, filename, contentType string, body io.Reader) (*Document, error) {
 	// Ownership: the application must belong to the student (RLS enforces the
 	// read; an explicit check gives a clean 404).
 	owned, err := s.repo.ApplicationOwnedBy(ctx, tx, applicationID, studentEmail)
 	if err != nil {
 		return nil, err
 	}
 	if !owned {
 		return nil, phttp.NewNotFound("application not found")
 	}
 
 	// Validate the extension and size. KeyForDocument expects the extension
 	// WITHOUT its leading dot (it joins with "." itself).
 	ext := strings.TrimPrefix(path.Ext(filename), ".")
 	if ext == "" {
 		ext = strings.TrimPrefix(extFromContentType(contentType), ".")
 	}
 	if !allowedDocExts["."+ext] {
 		return nil, phttp.NewBadRequest("unsupported file type — allowed: pdf, png, jpg, jpeg")
 	}
 	data, err := io.ReadAll(io.LimitReader(body, MaxDocSize+1))
 	if err != nil {
 		return nil, err
 	}
 	if len(data) == 0 {
 		return nil, phttp.NewBadRequest("empty file")
 	}
 	if len(data) > MaxDocSize {
 		return nil, phttp.NewBadRequest("file exceeds 10MB limit")
 	}
 
 	// Insert the row first to get the document id for the object key
 	// (docs/<application_id>/<document_id>.<ext>, r2.KeyForDocument).
 	name := filename
 	if name == "" {
 		name = checklistName + "." + ext
 	}
 	doc, err := s.repo.InsertDocument(ctx, tx, applicationID, checklistName, name, contentType, s.bucket, int64(len(data)))
 	if err != nil {
 		return nil, err
 	}
 
 	key := r2.KeyForDocument(applicationID, doc.ID, ext)
 	if err := s.r2.Put(ctx, key, bytes.NewReader(data), contentType); err != nil {
 		return nil, fmt.Errorf("store document: %w", err)
 	}
 	if err := s.repo.SetDocumentObjectKey(ctx, tx, doc.ID, key); err != nil {
 		return nil, err
 	}
 	doc.R2ObjectKey = key
 	return doc, nil
 }
 
 // ViewURL returns a presigned GET URL (15 min) for a document, after the
 // caller's access is verified. Every college/admin view appends to the audit
 // log: "Viewed student document: <name>" (reference L1264, trust rule §12.7).
 func (s *DocumentService) ViewURL(ctx context.Context, tx pgx.Tx, viewerEmail, viewerRole, documentID string) (string, error) {
 	doc, err := s.repo.GetDocument(ctx, tx, documentID)
 	if err != nil {
 		return "", err
 	}
 	if doc == nil {
 		return "", phttp.NewNotFound("document not found")
 	}
 	if doc.R2ObjectKey == "" {
 		return "", phttp.NewNotFound("document has no stored file")
 	}
 
 	// Audit every view by college/support/admin (students viewing their own
 	// docs are not audit events in the reference — L1264 audits college views).
 	if viewerRole == "college" || viewerRole == "support" || viewerRole == "admin" {
 		if err := s.repo.InsertAuditLog(ctx, tx, viewerEmail, viewerRole,
 			"Viewed student document: "+doc.Name, "document:"+documentID); err != nil {
 			return "", err
 		}
 	}
 
 	return s.r2.PresignGet(ctx, doc.R2ObjectKey, 15*time.Minute)
 }
 
 // ListForApplication returns all documents attached to an application.
 func (s *DocumentService) ListForApplication(ctx context.Context, tx pgx.Tx, applicationID string) ([]Document, error) {
 	return s.repo.ListDocuments(ctx, tx, applicationID)
 }
 
 // extFromContentType maps a content type to a file extension when the
 // filename carries none.
 func extFromContentType(ct string) string {
 	switch ct {
 	case "application/pdf":
 		return ".pdf"
 	case "image/png":
 		return ".png"
 	case "image/jpeg":
 		return ".jpg"
 	}
 	return ""
 }

(End of file - total 182 lines)