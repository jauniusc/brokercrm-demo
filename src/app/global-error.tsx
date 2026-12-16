"use client";

// Last-resort screen for an error in the root layout itself. It replaces
// the whole document, so it can't rely on globals.css — styles are inline.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="lt">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#eef2fb",
          color: "#070f24",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          padding: 16,
        }}
      >
        <title>Klaida · Broker CRM</title>
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            background: "#fff",
            borderRadius: 16,
            padding: 32,
            textAlign: "center",
            boxShadow: "0 1px 3px rgba(7,15,36,0.08)",
          }}
        >
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Kažkas nepavyko</h1>
          <p style={{ fontSize: 14, opacity: 0.6, margin: "0 0 20px" }}>
            Įvyko netikėta klaida. Pabandykite dar kartą.
          </p>
          {error.digest && (
            <p style={{ fontSize: 11, opacity: 0.35, fontFamily: "monospace" }}>{error.digest}</p>
          )}
          <button
            type="button"
            onClick={() => retry()}
            style={{
              background: "#0d1938",
              color: "#fff",
              border: 0,
              borderRadius: 12,
              padding: "10px 16px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Bandyti dar kartą
          </button>
        </div>
      </body>
    </html>
  );
}
