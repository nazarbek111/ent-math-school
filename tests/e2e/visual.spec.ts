import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { BASE, registerStudent, setLang, setTheme, uniqEmail } from "./support/flows";

/**
 * Скриншоты и доступность: ключевые страницы × 360px и 1280px × светлая/тёмная × ru/kz.
 * Скриншоты — в test-results/screens (в git не попадают). Проверяем: нет горизонтальной прокрутки на телефоне,
 * нет серьёзных и критичных нарушений axe.
 */
const VIEWPORTS = [
  { name: "360", width: 360, height: 740 },
  { name: "1280", width: 1280, height: 900 },
];
const THEMES = ["light", "dark"] as const;
const LANGS = ["ru", "kz"] as const;
const PAGES = [
  { url: "/", slug: "home" },
  { url: "/school", slug: "school" },
  { url: "/plans", slug: "plans" },
  { url: "/exam", slug: "exam" },
  { url: "/login", slug: "login" },
  { url: "/me", slug: "me" },
  { url: "/no-such-page-404", slug: "404" },
];
const SCREENS = path.resolve("test-results", "screens");

let context: BrowserContext;

test.describe("скриншоты, тема, язык, доступность", () => {
  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    const page = await context.newPage();
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("visual"));
    await page.close();
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("все комбинации: переполнения нет, axe без серьёзных нарушений", async () => {
    test.setTimeout(15 * 60_000);
    const page: Page = await context.newPage();
    // Проверяем конечное состояние экрана: анимации появления (прозрачность в процессе) не должны путать axe
    await page.emulateMedia({ reducedMotion: "reduce" });
    const problems: string[] = [];

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const theme of THEMES) {
        await setTheme(context, theme);
        for (const lang of LANGS) {
          await setLang(context, lang);
          for (const p of PAGES) {
            const tag = `${p.slug} ${vp.name} ${theme} ${lang}`;
            await page.goto(`${BASE}${p.url}`, { waitUntil: "load" });
            await page.screenshot({ path: path.join(SCREENS, `${p.slug}-${vp.name}-${theme}-${lang}.png`), fullPage: true });

            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            if (overflow > 0) problems.push(`${tag}: горизонтальная прокрутка на ${overflow}px`);

            const r = await new AxeBuilder({ page }).analyze();
            for (const v of r.violations.filter((x) => x.impact === "serious" || x.impact === "critical")) {
              problems.push(`${tag}: ${v.impact} ${v.id} (${v.nodes.length}) ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
            }
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
