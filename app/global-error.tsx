"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="es">
      <head>
        <style>{`
          :root { color-scheme: light dark; }
          body {
            font-family: sans-serif;
            padding: 2rem;
            background: #f3f6ef;
            color: #121612;
          }
          button {
            margin-top: 1rem;
            background: #c6ef2d;
            color: #121612;
            border: 0;
            border-radius: 1rem;
            padding: 0.75rem 1rem;
            font-weight: 700;
          }
          @media (prefers-color-scheme: dark) {
            body { background: #0b0e0b; color: #f4f7f0; }
            button { background: #d6ff4a; color: #10140e; }
          }
        `}</style>
      </head>
      <body>
        <p style={{ fontSize: "1.75rem", fontWeight: 700 }}>FATFIT no pudo cargarse. / FATFIT could not load.</p>
        <button type="button" onClick={reset}>
          Reintentar / Retry
        </button>
      </body>
    </html>
  );
}
