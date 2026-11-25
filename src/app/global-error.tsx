"use client";

/** Ошибка в корневом layout: своих стилей и i18n тут нет — оба языка прямо в тексте. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ru">
      <body style={{ fontFamily: "sans-serif", padding: "3rem 1rem", background: "#f2f4f7", color: "#1a2233" }}>
        <main style={{ maxWidth: "36rem", margin: "0 auto" }}>
          <p style={{ fontSize: "3rem", margin: 0, color: "#596276" }}>500</p>
          <h1 style={{ fontSize: "1.75rem" }}>Что-то пошло не так / Бірдеңе дұрыс болмады</h1>
          <p>Попробуйте ещё раз. / Қайта көріңіз.</p>
          <button type="button" onClick={() => reset()} style={{ padding: "0.6rem 1.2rem", borderRadius: "0.5rem", border: 0, background: "#2f4fa0", color: "#fff" }}>
            Попробовать снова / Қайта көру
          </button>
        </main>
      </body>
    </html>
  );
}
