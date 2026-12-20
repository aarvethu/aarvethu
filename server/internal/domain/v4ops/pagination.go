package v4ops

import (
	"encoding/base64"
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	defaultPageLimit = 30
	maxPageLimit     = 100
)

var cursorUUIDRe = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

type pageParams struct {
	limit  int
	cursor string
}

func parsePageParams(r *http.Request) (pageParams, error) {
	p := pageParams{limit: defaultPageLimit}
	q := r.URL.Query()
	if raw := strings.TrimSpace(q.Get("limit")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > maxPageLimit {
			return p, errors.New("limit must be an integer between 1 and 100")
		}
		p.limit = n
	}
	if raw := strings.TrimSpace(q.Get("cursor")); raw != "" {
		if _, _, err := decodePageCursor(raw); err != nil {
			return p, errors.New("cursor is invalid")
		}
		p.cursor = raw
	}
	return p, nil
}

func encodePageCursor(createdAt time.Time, id string) string {
	raw := createdAt.UTC().Format(time.RFC3339Nano) + "|" + id
	return base64.RawURLEncoding.EncodeToString([]byte(raw))
}

func cursorBounds(cursor string) (*time.Time, *string, error) {
	if cursor == "" {
		return nil, nil, nil
	}
	t, id, err := decodePageCursor(cursor)
	if err != nil {
		return nil, nil, err
	}
	return &t, &id, nil
}

func decodePageCursor(cursor string) (time.Time, string, error) {
	b, err := base64.RawURLEncoding.DecodeString(cursor)
	if err != nil {
		return time.Time{}, "", err
	}
	parts := strings.SplitN(string(b), "|", 2)
	if len(parts) != 2 || !cursorUUIDRe.MatchString(parts[1]) {
		return time.Time{}, "", errors.New("malformed cursor")
	}
	t, err := time.Parse(time.RFC3339Nano, parts[0])
	if err != nil {
		return time.Time{}, "", err
	}
	return t, parts[1], nil
}
