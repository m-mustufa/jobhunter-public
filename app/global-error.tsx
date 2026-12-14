"use client";

/** Last resort: the root layout itself failed. It must bring its own <html> and <body>. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#0a0f1c", color: "#e6ebf5", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#8a97b3", maxWidth: 360 }}>JobHunter could not load. Please try again.</p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 16, padding: "10px 20px", borderRadius: 8, border: 0, background: "#f2b13c", color: "#0a0f1c", fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
          {error.digest && <p style={{ color: "#5d6a85", fontSize: 12, marginTop: 24 }}>Reference: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
