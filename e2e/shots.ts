import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "shots";
const pages = process.argv.slice(3);

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: (process.env.SCHEME as "light" | "dark") ?? "light" });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text()));
await page.request.post(`${BASE}/api/login`, { data: { email: "demo@fieldwork.test", password: "fieldwork" }, headers: { "X-Requested-With": "fieldwork" } });
for (const [i, p] of pages.entries()) {
  await page.goto(`${BASE}${p}`);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT}/${i}.png`, fullPage: true });
  console.log(`${OUT}/${i}.png`, p);
}
await browser.close();
