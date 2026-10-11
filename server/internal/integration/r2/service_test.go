package r2

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestParseS3Error(t *testing.T) {
	code, msg := parseS3Error([]byte(`<?xml version="1.0"?><Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>`))
	if code != "AccessDenied" || msg != "Access Denied" {
		t.Fatalf("parseS3Error = (%q,%q), want (AccessDenied, Access Denied)", code, msg)
	}
	if c, _ := parseS3Error([]byte("not xml")); c != "" {
		t.Fatalf("non-XML code = %q, want empty", c)
	}
}

func TestPutAccessDeniedIsSentinel(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`<Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>`))
	}))
	defer srv.Close()

	s := New("acct", "aarvethu-documents", "ak", "sk", srv.URL)
	err := s.Put(context.Background(), "partners/logo.webp", bytes.NewReader([]byte("x")), "image/webp")
	if !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("Put err = %v, want ErrAccessDenied", err)
	}
	for _, want := range []string{"status=403", "code=AccessDenied", "bucket=aarvethu-documents", "key=partners/logo.webp"} {
		if !strings.Contains(err.Error(), want) {
			t.Fatalf("error %q missing %q", err.Error(), want)
		}
	}
}

func TestHeadBucketNotFound(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
	}))
	defer srv.Close()

	s := New("acct", "missing", "ak", "sk", srv.URL)
	if err := s.HeadBucket(context.Background()); !errors.Is(err, ErrBucketNotFound) {
		t.Fatalf("HeadBucket err = %v, want ErrBucketNotFound", err)
	}
}

func TestHeadBucketAccessDenied(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`<Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>`))
	}))
	defer srv.Close()

	s := New("acct", "bucket", "ak", "sk", srv.URL)
	if err := s.HeadBucket(context.Background()); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("HeadBucket err = %v, want ErrAccessDenied", err)
	}
}

func TestHeadBucketOK(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	s := New("acct", "bucket", "ak", "sk", srv.URL)
	if err := s.HeadBucket(context.Background()); err != nil {
		t.Fatalf("HeadBucket err = %v, want nil", err)
	}
}

func TestHeadBucketMock(t *testing.T) {
	s := New("", "", "", "", "")
	if err := s.HeadBucket(context.Background()); !errors.Is(err, ErrNoCredentials) {
		t.Fatalf("mock HeadBucket err = %v, want ErrNoCredentials", err)
	}
}
