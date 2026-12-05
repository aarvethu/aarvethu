import { createFileRoute } from "@tanstack/react-router";

// Same-origin pass-through to the existing AARVETHU API server, replacing the
// Next.js `/api/:path*` rewrite so httpOnly SameSite=Lax auth cookies keep working.
// Without API_URL configured (or when the server is unreachable) it answers with a
// clean 503/502 JSON instead of throwing, so the UI shows its "unavailable" states.
function jsonError(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "X-Robots-Tag": "noindex, nofollow, noarchive" } });
}

async function proxy({ request, params }: { request: Request; params: { _splat?: string } }) {
  const configured = process.env.API_URL;
  if (!configured) return jsonError(503, "API server not configured");
  const base = configured.replace(/\/$/, "");
  const incoming = new URL(request.url);
  const target = `${base}/${params._splat ?? ""}${incoming.search}`;
  if (new URL(target).host === incoming.host) return jsonError(503, "API server misconfigured");

  const headers = new Headers(request.headers);
  headers.delete("host");
  try {
    const res = await fetch(target, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer(),
      redirect: "manual",
    });
    const out = new Headers(res.headers);
    out.delete("content-encoding");
    out.delete("content-length");
    out.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
  } catch (error) {
    console.error("API proxy failed", target, error);
    return jsonError(502, "API server unreachable");
  }
}

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: { GET: proxy, POST: proxy, PUT: proxy, PATCH: proxy, DELETE: proxy, OPTIONS: proxy },
  },
});
