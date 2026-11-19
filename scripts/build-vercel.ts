/**
 * Builds the app in Vercel's Build Output API format (.vercel/output): the Vite site as static
 * files plus one Node function that serves every /api route. Run by `pnpm build:vercel`.
 */
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, ".vercel/output");
const fn = path.join(out, "functions/api.func");

/** Reminders go out once a day; 15:00 UTC is 8–9am in Mountain time. */
const REMINDER_CRON = "0 15 * * *";

await rm(out, { recursive: true, force: true });

await viteBuild({ root, logLevel: "warn" });
await mkdir(out, { recursive: true });
await cp(path.join(root, "dist"), path.join(out, "static"), { recursive: true });

await esbuild({
  entryPoints: [path.join(root, "server/vercel.ts")],
  outfile: path.join(fn, "index.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  // pg probes for an optional native driver that isn't installed.
  external: ["pg-native"],
  // Bundled CommonJS dependencies (express, pg) still call require().
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "warning",
});

await writeFile(
  path.join(fn, ".vc-config.json"),
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", maxDuration: 60 }, null, 2),
);

await writeFile(
  path.join(out, "config.json"),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "/api/(.*)", dest: "/api" },
        { handle: "filesystem" },
        { src: "/(.*)", dest: "/index.html" },
      ],
      crons: [{ path: "/api/cron/jobs", schedule: REMINDER_CRON }],
    },
    null,
    2,
  ),
);

console.log("Built .vercel/output");
