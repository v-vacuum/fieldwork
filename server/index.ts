import { existsSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import express from "express";
import { createServer as createViteServer } from "vite";
import { app, ready, runJobs } from "./app.ts";

const PORT = Number(process.env.PORT ?? 3000);
const JOB_INTERVAL_MS = 60_000;
const isProd = process.env.NODE_ENV === "production";
const root = path.resolve(import.meta.dirname, "..");

const server = createServer(app);

await ready();

if (isProd) {
  const dist = path.join(root, "dist");
  if (!existsSync(dist)) throw new Error("Run `pnpm build` before `pnpm start`.");
  app.use(express.static(dist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
} else {
  // Sharing the app's server keeps HMR on its port, so several dev servers can run at once.
  const vite = await createViteServer({ root, server: { middlewareMode: true, hmr: { server } }, appType: "spa" });
  app.use(vite.middlewares);
}

const safeJobs = () => runJobs().catch((err) => console.error("Scheduled job failed", err));
await safeJobs();
setInterval(safeJobs, JOB_INTERVAL_MS);

server.listen(PORT, () => console.log(`Fieldwork running at http://localhost:${PORT}`));
