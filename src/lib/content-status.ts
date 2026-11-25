import type { QuestionStatus } from "@/lib/db/schema";

/** Какие статусы показывать ученикам. В проде поставь CONTENT_MIN_STATUS=reviewed. */
export function visibleStatuses(): QuestionStatus[] {
  const min = process.env.CONTENT_MIN_STATUS ?? "draft";
  if (min === "published") return ["published"];
  if (min === "reviewed") return ["reviewed", "published"];
  return ["draft", "reviewed", "published"];
}
