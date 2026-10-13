// website-url.ts — the single website-URL shape rule for the client (user-
// directed 2026-10-13). It mirrors the server's normalizeWebsiteURL
// (server/internal/domain/partners/service.go) so the Super-Admin landing-
// partner form never pays a round-trip to discover a URL is unparseable.
//
// Rule (loose mirror of the server, option A):
//   1. trim;
//   2. if the input has a `://` scheme that is not http(s), reject (the server
//      rejects the same class — otherwise `ftp://x.com` would be silently
//      accepted as the nonsense `https://ftp://x.com`);
//   3. prepend `https://` when no http(s) scheme is present;
//   4. parse and require an http(s) protocol with a non-empty host and no
//      whitespace in the authority.
//
// It is a SHAPE check only. The server re-validates authoritatively on every
// write (trust rule §3.4); this exists purely to gate the form inline.

/** Inline error copy for an empty required field. */
export const WEBSITE_REQUIRED_MESSAGE = 'Please enter a website URL';

/** Inline error copy for a malformed / non-http(s) URL. */
export const INVALID_WEBSITE_MESSAGE = 'Please enter a valid website URL (http or https)';

/**
 * normalizeWebsiteInput trims the input and prepends `https://` when no
 * http(s) scheme is present — byte-identical to the server's prepend step so
 * the form can preview what will be saved.
 */
export function normalizeWebsiteInput(raw: string): string {
  const s = (raw ?? '').trim();
  if (!s) return '';
  const lower = s.toLowerCase();
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
    return `https://${s}`;
  }
  return s;
}

/**
 * isWebsiteShape reports whether `raw` normalizes to a valid http(s) URL with
 * a host. Non-strings and blanks are rejected.
 */
export function isWebsiteShape(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s) return false;

  const lower = s.toLowerCase();
  const hasHTTPScheme = lower.startsWith('http://') || lower.startsWith('https://');
  // A non-http(s) scheme with `://` (ftp://, ws://, …) is never a website URL;
  // do not turn it into `https://ftp://…`.
  if (!hasHTTPScheme && lower.includes('://')) return false;

  const normalized = hasHTTPScheme ? s : `https://${s}`;

  let u: URL;
  try {
    u = new URL(normalized);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (!u.hostname) return false;

  // Mirror the server's authority whitespace guard: `new URL` strips a tab in
  // the host, so check the raw authority explicitly.
  const authority = /^https?:\/\/([^/?#]*)/i.exec(normalized);
  if (authority && /[ \t]/.test(authority[1])) return false;

  return true;
}

/**
 * websiteError returns '' when empty (unless `required`), '' when valid, and
 * the shared inline message otherwise. Callers render it on blur.
 */
export function websiteError(value: string, required = false): string {
  const s = (value ?? '').trim();
  if (!s) return required ? WEBSITE_REQUIRED_MESSAGE : '';
  return isWebsiteShape(s) ? '' : INVALID_WEBSITE_MESSAGE;
}