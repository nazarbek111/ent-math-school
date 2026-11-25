/**
 * Вывод готовой HTML-разметки (формулы уже отрендерены на сервере через mathToHtml).
 * Без серверных импортов — можно использовать и в клиентских компонентах.
 */
export function RichText({ html, className, as: Tag = "span" }: { html: string; className?: string; as?: "span" | "div" | "p" | "h1" | "h2" }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
