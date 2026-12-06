// Outbound attribution for landing partner tiles (V4.0 §01): every tile link
// carries the AARVETHU UTM triple so a partner can attribute the visit.
export function withUtm(
  raw: string,
  source = "aarvethu",
  medium = "partner_rail",
  campaign = "landing",
  content?: string,
): string {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("utm_source")) url.searchParams.set("utm_source", source);
    if (!url.searchParams.has("utm_medium")) url.searchParams.set("utm_medium", medium);
    if (!url.searchParams.has("utm_campaign")) url.searchParams.set("utm_campaign", campaign);
    if (content && !url.searchParams.has("utm_content")) url.searchParams.set("utm_content", content);
    return url.toString();
  } catch {
    // A malformed partner URL is left exactly as the admin typed it; it is not
    // silently dropped or rewritten.
    return raw;
  }
}
