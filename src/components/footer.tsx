/** Подвал. На витрине школы (main[data-wide]) он шире — правило в globals.css. */
export function Footer({ text }: { text: string }) {
  return <footer className="site-footer mx-auto max-w-3xl px-4 pt-8 pb-28 text-sm text-muted sm:pb-10">{text}</footer>;
}
