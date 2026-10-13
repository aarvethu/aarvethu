package htmlsanitize

import (
	"strings"
	"testing"
)

// TestSanitizeRemovesActiveContent pins the XSS-critical cases: script/style
// and their contents, event handlers, and dangerous href schemes never reach
// the output. The <scr<script>ipt> case is why a tokenizer, not a regex, is
// used — a naive strip would reassemble live script.
func TestSanitizeRemovesActiveContent(t *testing.T) {
	cases := []struct {
		name string
		in   string
		want string
	}{
		{"script tag and body", `<p>hi</p><script>alert(1)</script>`, `<p>hi</p>`},
		{"nested script tag", `<p>a</p><scr<script>ipt>alert(1)</script>`, `<p>a</p>ipt>alert(1)`},
		{"event handler", `<p onclick="alert(1)">hi</p>`, `<p>hi</p>`},
		{"javascript href", `<a href="javascript:alert(1)">x</a>`, `<a>x</a>`},
		{"data href", `<a href="data:text/html;base64,PHN2Zz4=">x</a>`, `<a>x</a>`},
		{"padded javascript href", `<a href="  java&#9;script:alert(1)">x</a>`, `<a>x</a>`},
		{"iframe", `<p>a</p><iframe src="//evil"></iframe><p>b</p>`, `<p>a</p><p>b</p>`},
		{"style attr", `<p style="background:url(javascript:1)">hi</p>`, `<p>hi</p>`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := Sanitize(tc.in); got != tc.want {
				t.Errorf("Sanitize(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}

// TestSanitizeKeepsFormatting proves the allowlist is not so strict that the
// editor's own output is destroyed: headings, lists, emphasis and links
// survive, and an absolute link is given a safe target.
func TestSanitizeKeepsFormatting(t *testing.T) {
	in := `<h2>Title</h2><p><strong>bold</strong> and <em>italic</em></p>` +
		`<ul><li>one</li><li>two</li></ul>` +
		`<blockquote>quote</blockquote>` +
		`<a href="https://www.dpb.gov.in">Board</a>` +
		`<a href="/privacy">Privacy</a>`
	got := Sanitize(in)
	for _, want := range []string{
		"<h2>Title</h2>",
		"<strong>bold</strong>",
		"<em>italic</em>",
		"<ul><li>one</li><li>two</li></ul>",
		"<blockquote>quote</blockquote>",
		`<a href="https://www.dpb.gov.in" target="_blank" rel="noopener noreferrer">Board</a>`,
		`<a href="/privacy">Privacy</a>`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("Sanitize output missing %q:\n%s", want, got)
		}
	}
}

// TestSanitizeDropsDisallowedTagsButKeepsText proves a wrapper like <div> is
// unwrapped rather than deleted, so a paste from a word processor loses its
// markup but not its words.
func TestSanitizeDropsDisallowedTagsButKeepsText(t *testing.T) {
	got := Sanitize(`<div><span>hello</span> world</div>`)
	if got != "hello world" {
		t.Errorf("Sanitize = %q, want %q", got, "hello world")
	}
}

func TestSafeHref(t *testing.T) {
	allowed := []string{"https://x.com", "http://x.com", "mailto:a@b.com", "/privacy", "#s", "x.com/page"}
	blocked := []string{"javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,x", "vbscript:x", "file:///etc/passwd", ""}
	for _, h := range allowed {
		if !safeHref(h) {
			t.Errorf("safeHref(%q) = false, want true", h)
		}
	}
	for _, h := range blocked {
		if safeHref(h) {
			t.Errorf("safeHref(%q) = true, want false", h)
		}
	}
}

func TestIsHTML(t *testing.T) {
	if !IsHTML(`<h2>Title</h2><p>body</p>`) {
		t.Errorf("IsHTML should be true for HTML content")
	}
	if IsHTML("## Heading\n\nplain body with a < sign") {
		t.Errorf("IsHTML should be false for legacy plain text")
	}
}
