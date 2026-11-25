/** `npm run report -- 14` — отчёт по пилоту за N дней (по умолчанию 14). Только чтение базы. */
import { createClient } from "@libsql/client";
import { buildReport, formatReport } from "./report-lib";

const days = Number(process.argv[2] ?? 14);
if (!Number.isInteger(days) || days < 1 || days > 365) {
  console.error("Число дней — целое от 1 до 365, например: npm run report -- 14");
  process.exit(1);
}
const url = process.env.DATABASE_URL ?? "file:local.db";
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
buildReport(client, days)
  .then((r) => console.log(formatReport(r)))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => client.close());
