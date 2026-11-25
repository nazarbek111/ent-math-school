import type { FullConfig } from "@playwright/test";
import { startMockAi } from "./mock-ai";

const AI_PORT = 4399;

/** Мок ИИ живёт всё время прогона; сервер Next ходит к нему по AI_BASE_URL. */
export default async function globalSetup(_config: FullConfig) {
  const server = await startMockAi(AI_PORT);
  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
}
