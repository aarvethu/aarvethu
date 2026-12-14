package catalog

// streetview.go — Campus 360° field validation (migration 114).
//
// The public profile renders one of three things, in this order:
//  1. street_view_embed_url — a Google Maps Embed URL the college pasted in,
//     either as the bare URL or as a full <iframe src="…"> snippet;
//  2. street_view_pano_id / campus_latitude+campus_longitude — rendered by the
//     client with NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
//  3. nothing (the tab is hidden).
//
// Only Google's Embed endpoint is accepted. This is a security boundary, not a
// convenience: the value is rendered inside an <iframe src>, so accepting an
// arbitrary URL would let a partner point the visitor's browser at any origin
// (phishing inside our chrome) or smuggle markup through the attribute. The DB
// CHECK constraint in 114 is the outer wall; this returns the friendly 400.

import (
	"net/url"
	"regexp"
	"strconv"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

var (
	// streetViewPanoShape bounds the opaque Google panorama token.
	streetViewPanoShape = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)
	// iframeSrcAttr pulls the src out of a pasted <iframe …> snippet.
	iframeSrcAttr = regexp.MustCompile(`(?is)<iframe\b[^>]*\bsrc\s*=\s*["']([^"']*)["']`)
)

const streetViewEmbedHost = "www.google.com"
const streetViewEmbedPrefix = "/maps/embed"

// normalizeStreetView validates the Campus 360° keys present in a patch and
// rewrites them to their canonical form (or SQL NULL). Absent keys are left
// alone so a partial patch never clears the stored values.
func normalizeStreetView(fields map[string]interface{}) error {
	if v, ok := fields["street_view_embed_url"]; ok {
		s, isString := v.(string)
		if v != nil && !isString {
			return phttp.NewBadRequest("street_view_embed_url must be a string")
		}
		s = strings.TrimSpace(s)
		if s == "" {
			fields["street_view_embed_url"] = nil
		} else {
			norm, err := normalizeEmbedURL(s)
			if err != nil {
				return err
			}
			fields["street_view_embed_url"] = norm
		}
	}

	if v, ok := fields["street_view_pano_id"]; ok {
		s, isString := v.(string)
		if v != nil && !isString {
			return phttp.NewBadRequest("street_view_pano_id must be a string")
		}
		s = strings.TrimSpace(s)
		if s == "" {
			fields["street_view_pano_id"] = nil
		} else if !streetViewPanoShape.MatchString(s) {
			return phttp.NewBadRequest("Panorama ID may only contain letters, digits, hyphens and underscores")
		} else {
			fields["street_view_pano_id"] = s
		}
	}

	if v, ok := fields["street_view_heading"]; ok {
		if v == nil || (isStringValue(v) && strings.TrimSpace(v.(string)) == "") {
			fields["street_view_heading"] = int16(0)
		} else {
			n, valid := toIntStrict(v)
			if !valid || n < 0 || n > 360 {
				return phttp.NewBadRequest("street_view_heading must be between 0 and 360")
			}
			fields["street_view_heading"] = int16(n)
		}
	}

	if v, ok := fields["street_view_pitch"]; ok {
		if v == nil || (isStringValue(v) && strings.TrimSpace(v.(string)) == "") {
			fields["street_view_pitch"] = int16(0)
		} else {
			n, valid := toIntStrict(v)
			if !valid || n < -90 || n > 90 {
				return phttp.NewBadRequest("street_view_pitch must be between -90 and 90")
			}
			fields["street_view_pitch"] = int16(n)
		}
	}

	latRaw, latSet := fields["campus_latitude"]
	lngRaw, lngSet := fields["campus_longitude"]
	if latSet != lngSet {
		return phttp.NewBadRequest("campus_latitude and campus_longitude must be set together")
	}
	if latSet {
		lat, err := parseCoordinate(latRaw, "campus_latitude", 90)
		if err != nil {
			return err
		}
		lng, err := parseCoordinate(lngRaw, "campus_longitude", 180)
		if err != nil {
			return err
		}
		if (lat == nil) != (lng == nil) {
			return phttp.NewBadRequest("campus_latitude and campus_longitude must be set together")
		}
		fields["campus_latitude"] = lat
		fields["campus_longitude"] = lng
	}
	return nil
}

func isStringValue(v interface{}) bool {
	_, ok := v.(string)
	return ok
}

// parseCoordinate parses a latitude/longitude value into a nullable float64.
// A nil result means the field was cleared (nil or an empty string).
func parseCoordinate(v interface{}, key string, bound float64) (*float64, error) {
	if v == nil {
		return nil, nil
	}
	if s, isString := v.(string); isString && strings.TrimSpace(s) == "" {
		return nil, nil
	}
	f, ok := toFloatStrict(v)
	if !ok {
		return nil, phttp.NewBadRequest(key + " must be a number")
	}
	if f < -bound || f > bound {
		return nil, phttp.NewBadRequest(key + " must be between -" + strconv.Itoa(int(bound)) + " and " + strconv.Itoa(int(bound)))
	}
	return &f, nil
}

// normalizeEmbedURL accepts a bare Google Maps Embed URL or an <iframe> snippet
// embedding one, and returns the canonical URL. Anything else — another host,
// http, a javascript: URL, stray markup — is rejected.
func normalizeEmbedURL(raw string) (string, error) {
	if strings.Contains(strings.ToLower(raw), "<script") {
		return "", phttp.NewBadRequest("Paste only the Google Maps embed URL or its iframe code")
	}
	u, err := url.Parse(extractEmbedSrc(raw))
	if err != nil || u.Scheme != "https" || u.User != nil {
		return "", phttp.NewBadRequest("Paste a Google Maps embed URL starting with https://www.google.com/maps/embed")
	}
	if u.Host != streetViewEmbedHost {
		return "", phttp.NewBadRequest("Only Google Maps embed URLs (www.google.com) are allowed")
	}
	if !strings.HasPrefix(u.Path, streetViewEmbedPrefix) {
		return "", phttp.NewBadRequest("Paste a Google Maps embed URL starting with https://www.google.com/maps/embed")
	}
	canonical := "https://" + streetViewEmbedHost + u.Path
	if u.RawQuery != "" {
		canonical += "?" + u.RawQuery
	}
	if len(canonical) > 2048 {
		return "", phttp.NewBadRequest("The embed URL is too long")
	}
	return canonical, nil
}

// extractEmbedSrc returns the src of a pasted <iframe …> snippet, or the input
// unchanged when it is already a bare URL.
func extractEmbedSrc(raw string) string {
	if !strings.Contains(raw, "<") {
		return raw
	}
	if m := iframeSrcAttr.FindStringSubmatch(raw); len(m) == 2 {
		return strings.TrimSpace(m[1])
	}
	return raw
}
