import { existsSync } from "node:fs";
import path from "node:path";
import express from "express";
import { createServer as createViteServer } from "vite";
import { z } from "zod";
import { createSession, destroySession, hashPassword, requireAuth, sessionUser, verifyPassword } from "./auth.ts";
import { migrate, one, query } from "./db.ts";
import { sendDueReminders } from "./email.ts";
import { errorHandler, HttpError, parse } from "./http.ts";
import { refreshStatuses } from "./metrics.ts";
import { seed } from "./seed.ts";
import { ai } from "./routes/ai.ts";
import { campaigns } from "./routes/campaigns.ts";
import { directory } from "./routes/directory.ts";
import { events, respond } from "./routes/events.ts";

const PORT = Number(process.env.PORT ?? 3000);
const JOB_INTERVAL_MS = 60_000;
const isProd = process.env.NODE_ENV === "production";
const root = path.resolve(import.meta.dirname, "..");

await migrate();
// An empty database gets the demo agency so a fresh deploy is usable. Set SEED_DEMO=false to start blank.
if (process.env.SEED_DEMO !== "false" && !(await one("select 1 from agency where id = 1"))) await seed();

const app = express();
app.use(express.json({ limit: "2mb" }));

app.use("/api", (req, _res, next) => {
  const safe = req.method === "GET" || req.method === "HEAD";
  next(safe || req.get("X-Requested-With") === "fieldwork" ? undefined : new HttpError(403, "Missing request header."));
});

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_ATTEMPTS = 20;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
// Checked when the email is unknown so response time doesn't reveal which emails exist.
const DUMMY_HASH = hashPassword("not-a-real-password");

app.post("/api/login", async (req, res) => {
  const key = req.ip ?? "unknown";
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (attempt && attempt.resetAt > now && attempt.count >= LOGIN_MAX_ATTEMPTS) {
    throw new HttpError(429, "Too many sign-in attempts. Try again in a few minutes.");
  }
  loginAttempts.set(key, attempt && attempt.resetAt > now ? { ...attempt, count: attempt.count + 1 } : { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  const body = parse(z.object({ email: z.string().trim().toLowerCase(), password: z.string() }), req.body);
  const user = await one<{ id: number; password_hash: string }>("select id, password_hash from users where email = $1", [
    body.email,
  ]);
  const valid = verifyPassword(body.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !valid) {
    throw new HttpError(401, "Email or password is incorrect.");
  }
  loginAttempts.delete(key);
  await query("delete from sessions where expires_at < now()");
  await createSession(res, user.id);
  res.json({ ok: true });
});

app.post("/api/logout", async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
});

app.get("/api/me", async (req, res) => {
  const user = await sessionUser(req);
  if (!user) throw new HttpError(401, "Sign in to continue.");
  const agency = await one<{ name: string; logo_data_url: string | null }>(
    "select name, logo_data_url from agency where id = 1",
  );
  res.json({ email: user.email, agency });
});

app.use("/api", respond);
app.use("/api", requireAuth, campaigns, events, directory, ai);
app.use("/api", (_req, _res, next) => next(new HttpError(404, "Not found.")));
app.use(errorHandler);

if (isProd) {
  const dist = path.join(root, "dist");
  if (!existsSync(dist)) throw new Error("Run `pnpm build` before `pnpm start`.");
  app.use(express.static(dist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
} else {
  const vite = await createViteServer({ root, server: { middlewareMode: true }, appType: "spa" });
  app.use(vite.middlewares);
}

async function runJobs() {
  try {
    await refreshStatuses();
    await sendDueReminders();
  } catch (err) {
    console.error("Scheduled job failed", err);
  }
}
await runJobs();
setInterval(runJobs, JOB_INTERVAL_MS);

app.listen(PORT, () => console.log(`Fieldwork running at http://localhost:${PORT}`));
