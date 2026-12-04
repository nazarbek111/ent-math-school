import { copyFileSync } from "node:fs";
import path from "node:path";

/**
 * Шаблон пустой базы с актуальной схемой. Собирается один раз перед всеми тестами (global-setup.ts),
 * а каждый DB-тест копирует его, вместо того чтобы гонять drizzle-kit push заново (несколько секунд на файл).
 */
export const SCHEMA_TEMPLATE = path.resolve(import.meta.dirname, "..", "..", "test-results", "schema-template.db");

/** Кладёт в file свежую копию шаблона. Возвращает путь (для DATABASE_URL — с префиксом file:). */
export function freshSchemaDb(file: string): string {
  copyFileSync(SCHEMA_TEMPLATE, file);
  return file;
}
