import express from "express";
import type { AgencyContext, AppConfig } from "../shared/api.ts";
import { migrate, one, pool } from "./db.ts";
import { sendDueReminders } from "./email.ts";
import { errorHandler, HttpError } from "./http.ts";
import { refreshStatuses } from "./metrics.ts";
import { ai } from "./routes/ai.ts";
import { campaigns } from "./routes/campaigns.ts";
import { directory } from "./routes/directory.ts";
import { events, respond } from "./routes/events.ts";
import { seed } from "./seed.ts";

/** Any constant works; it only has to be the same for every instance sharing the database. */
const BOOT_LOCK_KEY = 4_217_001;

let booted: Promise<void> | undefined;

/**
 * Applies the schema and, on an empty database, loads the demo agency. Serverless instances
 * can boot at the same time, so the work runs under a Postgres advisory lock.
 * Set SEED_DEMO=false to start blank.
 */
export function ready() {
  booted ??= (async () => {
    const client = await pool.connect();
    try {
      await client.query("select pg_advisory_lock($1)", [BOOT_LOCK_KEY]);
      await migrate();
      if (process.env.SEED_DEMO !== "false" && !(await one("select 1 from agency where id = 1"))) await seed();
    } finally {
      await client.query("select pg_advisory_unlock($1)", [BOOT_LOCK_KEY]);
      client.release();
    }
  })().catch((err) => {
    booted = undefined;
    throw err;
  });
  return booted;
}

export async function runJobs() {
  await refreshStatuses();
  await sendDueReminders();
}

export const app = express();
app.use(express.json({ limit: "2mb" }));

app.use("/api", (_req, _res, next) => {
  ready().then(() => next(), next);
});

app.use("/api", (req, _res, next) => {
  const safe = req.method === "GET" || req.method === "HEAD";
  next(safe || req.get("X-Requested-With") === "fieldwork" ? undefined : new HttpError(403, "Missing request header."));
});

app.get("/api/agency", async (_req, res) => {
  res.json(
    await one<AgencyContext>(
      "select name, timezone, logo_data_url, to_char(now() at time zone timezone, 'YYYY-MM-DD') as today from agency where id = 1",
    ),
  );
});

/** Settings the browser needs at runtime. Only public values belong here. */
app.get("/api/config", (_req, res) => {
  const config: AppConfig = { google_client_id: process.env.GOOGLE_CLIENT_ID?.trim() || null };
  res.json(config);
});

/** Puts the shared demo workspace back to its starting state. */
app.post("/api/demo/reset", async (_req, res) => {
  await seed();
  res.json({ ok: true });
});

/** Vercel Cron calls this daily; it authenticates with CRON_SECRET when one is set. */
app.get("/api/cron/jobs", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.get("Authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Unauthorized.");
  await runJobs();
  res.json({ ok: true });
});

app.use("/api", respond, campaigns, events, directory, ai);
app.use("/api", (_req, _res, next) => next(new HttpError(404, "Not found.")));
app.use(errorHandler);
