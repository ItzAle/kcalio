"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ fontFamily: "sans-serif", padding: "2rem", background: "#0b0e0b", color: "#f4f7f0" }}>
        <p style={{ fontSize: "1.75rem", fontWeight: 700 }}>KCalio no pudo cargarse. / KCalio could not load.</p>
        <button
          type="button"
          onClick={reset}
          style={{ marginTop: "1rem", background: "#d6ff4a", color: "#10140e", border: 0, borderRadius: "1rem", padding: "0.75rem 1rem", fontWeight: 700 }}
        >
          Reintentar / Retry
        </button>
      </body>
    </html>
  );
}
