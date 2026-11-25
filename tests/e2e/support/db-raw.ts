import { createClient } from "@libsql/client";

/** Сырой запрос к тестовой базе (фикстуры). */
const client = createClient({ url: process.env.E2E_DB_URL! });

export function execute(sql: string, args: (string | number)[] = []) {
  return client.execute({ sql, args });
}
