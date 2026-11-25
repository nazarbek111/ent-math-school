import http from "node:http";

/** Мок OpenAI-совместимого API: всегда отвечает одним коротким разбором. Ключ не проверяет. */
export function startMockAi(port: number): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/v1/chat/completions") {
      req.resume();
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "МОК-РАЗБОР: проверь формулу и знаки." } }] }));
      });
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
