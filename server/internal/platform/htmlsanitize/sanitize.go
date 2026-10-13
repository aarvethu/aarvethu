// Package htmlsanitize is the authoritative sanitizer for admin-authored rich
// text published to public pages (the Site Pages console). Legal and contact
// copy is authored in a Word-like contentEditable canvas, stored as HTML in
// system.terms_documents.content, and rendered to anonymous visitors with
// dangerouslySetInnerHTML — so the stored string is an XSS sink unless it is
// proven safe first.
//
// The rule is a strict allowlist, not a blocklist: only the inline formatting
// and block elements the canvas can produce are emitted; every other tag is
// dropped (keeping its text, except for script/style and other active-content
// containers whose contents are discarded entirely), every attribute except a
// validated href on <a> is removed, and the href scheme is checked (http,
// https, mailto, or a relative/anchor target only — javascript:, data:,
// vbscript: and anything else are dropped).
//
// The parser is golang.org/x/net/html's tokenizer, so tag/attribute parsing
// follows the WHATWG algorithm rather than a regex. That matters: an input like
// <scr<script>ipt> is tokenized as a start tag "scr" plus a start tag "script",
// which a naive regex stripper would reassemble into live script.
package htmlsanitize

import (
	"strings"

	"golang.org/x/net/html"
)

// allowedTags is the closed set the canvas can emit. Everything else is
// dropped as a tag; its text children survive unless the tag is an
// active-content container (see dropContent).
var allowedTags = map[string]bool{
	"p": true, "br": true, "hr": true,
	"h1": true, "h2": true, "h3": true,
	"ul": true, "ol": true, "li": true, "blockquote": true,
	"a": true,
	// b/i/strike are what document.execCommand emits; strong/em/s are the
	// semantic equivalents. Both are kept so an editor round-trip is stable.
	"strong": true, "b": true, "em": true, "i": true,
	"u": true, "s": true, "strike": true,
}

// voidTags never get a closing tag in the serialized output.
var voidTags = map[string]bool{"br": true, "hr": true}

// dropContent tags are removed together with everything inside them. Keeping
// only the text of a <script> would still be wrong (it is not prose), and
// keeping the markup of an <iframe>/<object>/<embed> would embed active
// content.
var dropContent = map[string]bool{
	"script": true, "style": true, "iframe": true, "object": true,
	"embed": true, "head": true, "title": true, "link": true, "meta": true,
	"noscript": true, "template": true, "svg": true, "math": true,
	"frame": true, "frameset": true, "applet": true, "form": true,
}

// dropContentVoid are the dropContent tags that are void/self-closing and so
// have no end tag to balance: they must be dropped without opening a skip
// region, or everything after them would be discarded.
var dropContentVoid = map[string]bool{
	"embed": true, "link": true, "meta": true, "frame": true,
}

// Sanitize returns an HTML fragment containing only allowlisted elements and
// attributes. It is total: any input, valid or malformed, produces a string
// safe to inject with dangerouslySetInnerHTML.
func Sanitize(raw string) string {
	z := html.NewTokenizer(strings.NewReader(raw))
	var b strings.Builder
	// skip counts how many dropContent containers are currently open. While it
	// is non-zero every token (including text) is discarded.
	skip := 0

	for {
		tt := z.Next()
		if tt == html.ErrorToken {
			break
		}
		switch tt {
		case html.TextToken:
			if skip == 0 {
				// Raw returns the text exactly as it appeared, preserving
				// entities. A text token cannot contain a literal '<' (that
				// starts a tag), so it is safe to emit verbatim.
				b.Write(z.Raw())
			}
		case html.StartTagToken, html.SelfClosingTagToken:
			name, hasAttr := z.TagName()
			tag := strings.ToLower(string(name))
			if skip > 0 {
				if dropContent[tag] && !dropContentVoid[tag] {
					skip++
				}
				continue
			}
			if dropContent[tag] {
				if !dropContentVoid[tag] {
					skip = 1
				}
				continue
			}
			if !allowedTags[tag] {
				// Drop the tag, keep its children (so <div>text</div> keeps
				// "text"). Attributes are consumed regardless.
				continue
			}
			if tt == html.SelfClosingTagToken || voidTags[tag] {
				b.WriteString("<" + tag + ">")
				continue
			}
			b.WriteString("<" + tag)
			writeAttrs(&b, tag, z, hasAttr)
			b.WriteString(">")
		case html.EndTagToken:
			name, _ := z.TagName()
			tag := strings.ToLower(string(name))
			if skip > 0 {
				if dropContent[tag] {
					skip--
				}
				continue
			}
			if allowedTags[tag] && !voidTags[tag] {
				b.WriteString("</" + tag + ">")
			}
		default:
			// Comment, doctype, etc. — dropped.
		}
	}
	return b.String()
}

// writeAttrs serializes the allowlisted attributes of the current start tag.
// The tokenizer requires every attribute to be consumed even when it is
// dropped, so this always walks the full set.
func writeAttrs(b *strings.Builder, tag string, z *html.Tokenizer, hasAttr bool) {
	if !hasAttr {
		return
	}
	var href string
	var haveHref bool
	for {
		key, val, more := z.TagAttr()
		k := strings.ToLower(string(key))
		v := string(val)
		if tag == "a" && k == "href" {
			if safeHref(v) {
				href, haveHref = v, true
			}
		}
		if !more {
			break
		}
	}
	if !haveHref {
		return
	}
	b.WriteString(` href="` + html.EscapeString(href) + `"`)
	// An absolute link leaves the site; open it safely. Relative/anchor links
	// stay in the tab.
	if isExternal(href) {
		b.WriteString(` target="_blank" rel="noopener noreferrer"`)
	}
}

// safeHref admits http(s), mailto:, and relative/anchor targets. Everything
// else (javascript:, data:, vbscript:, file:, …) is rejected. Control
// characters and leading whitespace are stripped first so "java\tscript:" and
// " javascript:" cannot slip through.
func safeHref(v string) bool {
	clean := strings.TrimSpace(strings.Map(func(r rune) rune {
		if r < 0x20 && r != '\t' {
			return -1
		}
		return r
	}, v))
	lower := strings.ToLower(clean)
	for _, bad := range []string{"javascript:", "data:", "vbscript:", "file:"} {
		if strings.HasPrefix(lower, bad) {
			return false
		}
	}
	if strings.HasPrefix(lower, "http://") ||
		strings.HasPrefix(lower, "https://") ||
		strings.HasPrefix(lower, "mailto:") {
		return true
	}
	// Relative paths and in-page anchors: no scheme, or an explicit root.
	if strings.HasPrefix(clean, "/") || strings.HasPrefix(clean, "#") {
		return true
	}
	// A bare token with a colon before any slash is a scheme we do not allow.
	if i := strings.IndexAny(clean, ":/?#"); i >= 0 && clean[i] == ':' {
		return false
	}
	// e.g. "example.com/page" — include it, treated as relative.
	return clean != ""
}

func isExternal(href string) bool {
	lower := strings.ToLower(strings.TrimSpace(href))
	return strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://")
}

// IsHTML reports whether content should be treated as rich HTML (rather than
// the legacy plain-text-with-## headings format the original legal rows use).
// It is the same test the client renderer applies. A leading '<' tag is the
// signal; prose that merely contains "<" (e.g. "less than") has no tag.
func IsHTML(content string) bool {
	trimmed := strings.TrimSpace(content)
	return strings.HasPrefix(trimmed, "<") && strings.Contains(trimmed, ">")
}
