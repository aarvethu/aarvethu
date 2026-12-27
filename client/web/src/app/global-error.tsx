"use client";
/* eslint-disable @next/next/no-html-link-for-pages */

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  console.error(error);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#FBF8F1", color: "#1f1a12" }}>
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ maxWidth: 420, textAlign: "center" }}>
            <h1 style={{ fontSize: 20, fontWeight: 600 }}>This page didn't load</h1>
            <p style={{ marginTop: 8, fontSize: 14, color: "#6b6257" }}>
              Something went wrong on our end. You can try refreshing or head back home.
            </p>
            <div style={{ marginTop: 20, display: "flex", gap: 8, justifyContent: "center" }}>
              <button
                onClick={() => reset()}
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  border: 0,
                  background: "#1f1a12",
                  color: "#fff",
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                Try again
              </button>
              <a
                href="/"
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  border: "1px solid #d8cfc0",
                  color: "#1f1a12",
                  fontSize: 14,
                  textDecoration: "none",
                }}
              >
                Go home
              </a>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
