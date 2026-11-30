import { defineConfig, loadEnv } from "vite";
import { api } from "./server/api.mjs";
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const attach = (server) =>
    server.middlewares.use("/api/gemini", async (req, res) => {
      try {
        const chunks = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          if (size > 8000000) {
            res.statusCode = 413;
            res.end();
            return;
          }
          chunks.push(part);
        }
        const url = "http://" + req.headers.host + "/api/gemini";
        const response = await api(
          new Request(url, {
            method: req.method,
            headers: req.headers,
            body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
          }),
          env,
        );
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } catch {
        res.writeHead(400);
        res.end();
      }
    });
  return {
    build: { outDir: "dist/client" },
    plugins: [
      {
        name: "yaad-api",
        configureServer(server) {
          attach(server);
        },
        configurePreviewServer(server) {
          attach(server);
        },
      },
    ],
  };
});
