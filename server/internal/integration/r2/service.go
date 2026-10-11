// Package r2 provides Cloudflare R2 object storage operations.
// Uses the AWS S3-compatible API (R2 is S3-compatible). Signing is done with
// AWS Signature Version 4 using only the standard library (no external SDK),
// so the package has zero extra dependencies.
//
// Used by the college media pipeline. Owns no domain data.
// server-architecture.md §8.
//
// Dev mode: when credentials are empty, the service reports mock mode via
// IsMock() and returns ErrNoCredentials so callers can degrade gracefully
// (AGENTS.md §3.2 documented dev fallback — the ONLY allowed mock surface,
// time-boxed to credential acquisition). When real R2 credentials are present
// (account ID + access/secret key), ALL operations perform real signed S3
// calls against R2.
package r2

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

// Service wraps the R2 S3-compatible client.
type Service struct {
	accountID  string
	bucket     string
	accessKey  string
	secretKey  string
	endpoint   string // base URL (path-style); empty → default R2 endpoint
	httpClient *http.Client
}

// New creates an R2 service from config.
func New(accountID, bucket, accessKey, secretKey, endpoint string) *Service {
	return &Service{
		accountID:  accountID,
		bucket:     bucket,
		accessKey:  accessKey,
		secretKey:  secretKey,
		endpoint:   endpoint,
		httpClient: &http.Client{Timeout: 30 * time.Second},
	}
}

// IsMock reports whether R2 credentials are missing (dev fallback active).
func (s *Service) IsMock() bool {
	return s.accountID == "" || s.accessKey == "" || s.secretKey == ""
}

// ErrNoCredentials is returned when R2 credentials are not configured (dev).
var ErrNoCredentials = fmt.Errorf("r2: credentials not configured (R2 dev fallback)")

// ErrAccessDenied wraps an R2/S3 403 AccessDenied: the signature verified but
// the credential is not authorized (read-only token, wrong bucket scope,
// expired token, or wrong account ID). It is a sentinel so callers can match
// with errors.Is without importing the S3 error shape.
var ErrAccessDenied = errors.New("r2: access denied")

// ErrBucketNotFound wraps a 404 from HeadBucket (the configured bucket does not
// exist in the account the credential resolves to).
var ErrBucketNotFound = errors.New("r2: bucket not found")

// s3Error is the S3-compatible XML error body returned by R2.
type s3Error struct {
	Code    string `xml:"Code"`
	Message string `xml:"Message"`
}

// parseS3Error extracts the S3 error code/message from a response body. R2
// returns AccessDenied/SignatureDoesNotMatch/etc. in <Code>; a HEAD response
// has no body, in which case the caller relies on the status code alone.
func parseS3Error(body []byte) (code, message string) {
	var e s3Error
	if err := xml.Unmarshal(body, &e); err != nil {
		return "", strings.TrimSpace(string(body))
	}
	return e.Code, e.Message
}

// opError builds one self-diagnosing R2 operation error carrying the HTTP
// status, S3 error code and the non-secret object coordinates (host/bucket/key)
// so a single Render log line pinpoints the misconfiguration. It never includes
// credentials. AccessDenied/401/403 map to ErrAccessDenied.
func (s *Service) opError(op, key string, status int, body []byte) error {
	code, message := parseS3Error(body)
	if code == "" {
		code = http.StatusText(status)
	}
	detail := fmt.Sprintf("status=%d code=%s host=%s bucket=%s key=%s: %s",
		status, code, s.hostOf(), s.bucket, key, message)
	if code == "AccessDenied" || status == http.StatusForbidden || status == http.StatusUnauthorized {
		return fmt.Errorf("r2 %s: %w (%s)", op, ErrAccessDenied, detail)
	}
	return fmt.Errorf("r2 %s failed (%s)", op, detail)
}

// HeadBucket performs a non-mutating signed HEAD on the bucket root. It exists
// so a boot preflight can surface a misconfigured credential in one log line
// instead of an opaque upload failure. 403 → ErrAccessDenied, 404 →
// ErrBucketNotFound.
func (s *Service) HeadBucket(ctx context.Context) error {
	if s.IsMock() {
		return ErrNoCredentials
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodHead, s.baseURL(), nil)
	if err != nil {
		return err
	}
	req.Host = s.hostOf()
	payloadHash := sha256hex(nil)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	if err := s.sign(req, payloadHash); err != nil {
		return err
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("r2 head bucket: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
		if resp.StatusCode == http.StatusNotFound {
			return fmt.Errorf("r2 head bucket: %w (bucket=%s host=%s)", ErrBucketNotFound, s.bucket, s.hostOf())
		}
		return s.opError("head bucket", "", resp.StatusCode, b)
	}
	return nil
}

// ProbeWrite performs a real signed PUT of a 1-byte throwaway object followed
// by a DELETE, proving the credential is authorized to WRITE the configured
// bucket. HeadBucket only reads, so a read-only token or a bucket-scope
// mismatch logs "preflight ok" while every upload 403s; this closes that blind
// spot. On any failure it returns the existing self-diagnosing opError (403 →
// ErrAccessDenied). Used by the boot preflight only.
func (s *Service) ProbeWrite(ctx context.Context) error {
	if s.IsMock() {
		return ErrNoCredentials
	}
	const key = "_preflight/probe.txt"
	if err := s.Put(ctx, key, bytes.NewReader([]byte{0}), "text/plain"); err != nil {
		return err
	}
	return s.Delete(ctx, key)
}

// baseURL returns the path-style S3 endpoint root (R2 default).
func (s *Service) baseURL() string {
	if s.endpoint != "" {
		return strings.TrimRight(s.endpoint, "/")
	}
	return fmt.Sprintf("https://%s.r2.cloudflarestorage.com/%s", s.accountID, s.bucket)
}

// objectPath returns the escaped object key path (without leading slash).
func (s *Service) objectPath(key string) string {
	segments := strings.Split(key, "/")
	for i, seg := range segments {
		segments[i] = url.PathEscape(seg)
	}
	return strings.Join(segments, "/")
}

// hostOf returns the host portion of the base URL for signing.
func (s *Service) hostOf() string {
	u, err := url.Parse(s.baseURL())
	if err != nil {
		return ""
	}
	return u.Host
}

// Put uploads an object to R2 with content type via a real signed S3 PUT.
func (s *Service) Put(ctx context.Context, key string, body io.Reader, contentType string) error {
	if s.IsMock() {
		return ErrNoCredentials
	}
	data, err := io.ReadAll(body)
	if err != nil {
		return err
	}
	path := "/" + s.objectPath(key)
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, s.baseURL()+path, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Host = s.hostOf()
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	payloadHash := sha256hex(data)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	if err := s.sign(req, payloadHash); err != nil {
		return err
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("r2 put: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
		return s.opError("put", key, resp.StatusCode, b)
	}
	return nil
}

// Delete removes one object from the configured bucket.
func (s *Service) Delete(ctx context.Context, key string) error {
	if s.IsMock() {
		return ErrNoCredentials
	}
	path := "/" + s.objectPath(key)
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, s.baseURL()+path, nil)
	if err != nil {
		return err
	}
	req.Host = s.hostOf()
	payloadHash := sha256hex(nil)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	if err := s.sign(req, payloadHash); err != nil {
		return err
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("r2 delete: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 && resp.StatusCode != http.StatusNotFound {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
		return s.opError("delete", key, resp.StatusCode, b)
	}
	return nil
}

// Get downloads one object and returns its bytes and response content type.
// It exists for explicit maintenance utilities such as legacy-key reorganization;
// request-serving code should continue to use PresignGet.
func (s *Service) Get(ctx context.Context, key string) ([]byte, string, error) {
	if s.IsMock() {
		return nil, "", ErrNoCredentials
	}
	path := "/" + s.objectPath(key)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.baseURL()+path, nil)
	if err != nil {
		return nil, "", err
	}
	req.Host = s.hostOf()
	payloadHash := sha256hex(nil)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	if err := s.sign(req, payloadHash); err != nil {
		return nil, "", err
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, "", fmt.Errorf("r2 get: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
		return nil, "", s.opError("get", key, resp.StatusCode, b)
	}
	data, err := io.ReadAll(resp.Body)
	return data, resp.Header.Get("Content-Type"), err
}

// PresignGet returns a presigned GET URL for an object, valid for the given
// expiry (default 15 min matching server-architecture.md §8.3).
func (s *Service) PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error) {
	// Local static paths ("/images/...") and absolute URLs (seed stock photos,
	// externally hosted media) are already displayable: return them unchanged so
	// a real-credential deployment never signs them into a dead link.
	if strings.HasPrefix(key, "/") || strings.HasPrefix(key, "http://") || strings.HasPrefix(key, "https://") {
		return key, nil
	}
	if s.IsMock() {
		return "", ErrNoCredentials
	}
	if expiry <= 0 {
		expiry = 15 * time.Minute
	}

	objPath := "/" + s.objectPath(key)
	u, err := url.Parse(s.baseURL() + objPath)
	if err != nil {
		return "", err
	}
	host := u.Host

	// The canonical path must be the FULL request path — including the bucket
	// segment when the endpoint embeds it (path-style, e.g. MinIO
	// http://host:9000/<bucket>) — otherwise the signature never matches the
	// actual request URL. EscapedPath preserves per-segment URI encoding.
	canonicalPath := u.EscapedPath()

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")

	credentialScope := fmt.Sprintf("%s/us-east-1/s3/aws4_request", dateStamp)

	// Canonical query — SigV4 query params, sorted (url.Values.Encode sorts).
	q := url.Values{}
	q.Set("X-Amz-Algorithm", "AWS4-HMAC-SHA256")
	q.Set("X-Amz-Credential", s.accessKey+"/"+credentialScope)
	q.Set("X-Amz-Date", amzDate)
	q.Set("X-Amz-Expires", fmt.Sprintf("%d", int(expiry.Seconds())))
	q.Set("X-Amz-SignedHeaders", "host")

	canonicalQuery := q.Encode()
	canonicalHeaders := "host:" + host + "\n"

	canonicalRequest := strings.Join([]string{
		http.MethodGet,
		canonicalPath,
		canonicalQuery,
		canonicalHeaders,
		"host",
		"UNSIGNED-PAYLOAD",
	}, "\n")

	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256hex([]byte(canonicalRequest)),
	}, "\n")

	signingKey := getSignatureKey(s.secretKey, dateStamp, "us-east-1", "s3")
	signature := hex.EncodeToString(hmacSHA256(signingKey, []byte(stringToSign)))

	q.Set("X-Amz-Signature", signature)
	u.RawQuery = q.Encode()
	return u.String(), nil
}

// sign signs an arbitrary request with SigV4 (used by Put).
func (s *Service) sign(req *http.Request, payloadHash string) error {
	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")

	req.Header.Set("x-amz-date", amzDate)

	// Collect header names (lowercase), including host.
	set := map[string]bool{"host": true}
	for name := range req.Header {
		set[strings.ToLower(name)] = true
	}
	var hdrs []string
	for h := range set {
		hdrs = append(hdrs, h)
	}
	sort.Strings(hdrs)

	var parts []string
	for _, h := range hdrs {
		if h == "host" {
			parts = append(parts, "host:"+req.Host)
		} else {
			parts = append(parts, h+":"+strings.TrimSpace(req.Header.Get(h)))
		}
	}
	signedHeaders := strings.Join(hdrs, ";")
	canonicalHeaders := strings.Join(parts, "\n") + "\n"

	credentialScope := fmt.Sprintf("%s/us-east-1/s3/aws4_request", dateStamp)

	canonicalRequest := strings.Join([]string{
		req.Method,
		req.URL.Path,
		"",
		canonicalHeaders,
		signedHeaders,
		payloadHash,
	}, "\n")

	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256hex([]byte(canonicalRequest)),
	}, "\n")

	signingKey := getSignatureKey(s.secretKey, dateStamp, "us-east-1", "s3")
	signature := hex.EncodeToString(hmacSHA256(signingKey, []byte(stringToSign)))

	req.Header.Set("Authorization",
		fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
			s.accessKey, credentialScope, signedHeaders, signature))
	return nil
}

func sha256hex(b []byte) string {
	h := sha256.Sum256(b)
	return hex.EncodeToString(h[:])
}

func hmacSHA256(key, data []byte) []byte {
	h := hmac.New(sha256.New, key)
	_, _ = h.Write(data)
	return h.Sum(nil)
}

func getSignatureKey(secret, dateStamp, region, service string) []byte {
	kDate := hmacSHA256([]byte("AWS4"+secret), []byte(dateStamp))
	kRegion := hmacSHA256(kDate, []byte(region))
	kService := hmacSHA256(kRegion, []byte(service))
	return hmacSHA256(kService, []byte("aws4_request"))
}
