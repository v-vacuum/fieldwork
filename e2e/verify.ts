import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "verify";
const HEADERS = { "X-Requested-With": "fieldwork" };

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await page.request.post(`${BASE}/api/login`, { data: { email: "demo@fieldwork.test", password: "fieldwork" }, headers: HEADERS });
const get = async <T>(p: string) => (await (await page.request.get(`${BASE}/api${p}`)).json()) as T;
const check = (label: string, ok: boolean, detail = "") => console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);

type Ev = { id: number; campaign_id: number; status: string; location_name: string; metrics: { labourCost: number; staffCount: number } };

// Staffing: assign to a confirmed event with no staff, from the overview attention item.
const events = await get<Ev[]>("/events?status=confirmed");
const target = events.find((e) => e.metrics.staffCount === 0)!;
await page.goto(`${BASE}/campaigns/${target.campaign_id}?event=${target.id}`);
const panel = page.locator("dialog[open]");
await panel.getByRole("heading", { name: "Staff (0)" }).waitFor();
check("panel shows the requested event", (await panel.locator("h2").first().innerText()) === target.location_name);
const option = await panel.getByLabel("Assign staff").locator("option").nth(1).innerText();
await panel.getByLabel("Assign staff").selectOption({ index: 1 });
await panel.getByLabel("Hours", { exact: true }).fill("4");
await panel.getByRole("button", { name: "Assign" }).click();
await panel.getByRole("heading", { name: "Staff (1)" }).waitFor();
const after = await get<Ev>(`/events/${target.id}`);
const rate = Number(/\$(\d+)/.exec(option)![1]);
check("labour cost added to event", after.metrics.labourCost === 4 * rate, `${after.metrics.labourCost} vs ${4 * rate}`);
await page.screenshot({ path: `${OUT}/staffed.png` });
await page.keyboard.press("Escape");

// Close-out: the only row in a campaign group stays visible as saved.
await page.goto(`${BASE}/events?status=needs_results`);
const grids = page.locator("table.table-sticky");
await grids.first().waitFor();
const groupCount = await grids.count();
const lastGrid = grids.last();
const rowsInLast = await lastGrid.locator("tbody tr").count();
const required = lastGrid.locator("th", { hasText: "*" });
const header = (await required.innerText()).replace(" *", "").trim();
const headers = await lastGrid.locator("thead th").allInnerTexts();
const col = headers.findIndex((h) => h.startsWith(header));
await lastGrid.locator("tbody tr").first().locator("td").nth(col).locator("input").fill("42");
await lastGrid.locator("tbody tr").first().locator("td").nth(col).locator("input").press("Enter");
await page.getByText("Saved").first().waitFor();
await page.waitForTimeout(800);
check(
  "saved last-group row stays on screen",
  (await page.locator("table.table-sticky").count()) === groupCount && (await page.getByText("Saved").count()) >= 1,
  `groups ${groupCount}, rows in group ${rowsInLast}`,
);
check("focus did not drop to body", await page.evaluate(() => document.activeElement !== document.body));
await page.screenshot({ path: `${OUT}/closeout.png`, fullPage: true });

// Arrow keys never change a grid value.
const firstInput = page.locator("table.table-sticky input:not(:disabled)").first();
if (await firstInput.count()) {
  await firstInput.fill("6");
  await firstInput.press("ArrowUp");
  check("ArrowUp leaves value alone", (await firstInput.inputValue()) === "6");
}

// Print never includes internal KPIs.
await page.goto(`${BASE}/campaigns/1?tab=report`);
await page.getByRole("button", { name: "Export PDF" }).waitFor();
await page.emulateMedia({ media: "print", colorScheme: "dark" });
const printed = await page.locator("body").innerText();
check("print excludes margin", !/margin/i.test(printed));
check("print excludes client pays", !/client pays/i.test(printed));
await page.screenshot({ path: `${OUT}/print.png`, fullPage: true });
await page.emulateMedia({ media: "screen", colorScheme: "light" });

// Public respond flow in a logged-out context.
const token = (await get<{ html: string }[]>("/emails")).map((m) => /respond\/([\w-]+)\?answer=confirm/.exec(m.html)?.[1]).find(Boolean);
const anon = await (await browser.newContext()).newPage();
await anon.goto(`${BASE}/respond/${token}?answer=confirm`);
await anon.locator("main h1").waitFor();
const confirmBtn = anon.getByRole("button", { name: "Confirm booking" });
if (await confirmBtn.count()) {
  await confirmBtn.click();
  await anon.getByText("You confirmed this booking").waitFor();
  check("contact can confirm without login", true);
  check("confirm button gone after confirming", (await anon.getByRole("button", { name: "Confirm booking" }).count()) === 0);
} else {
  check("respond page usable", false, await anon.locator("main").innerText());
}

// Bad input is a 400, not a 500.
const bad = await page.request.get(`${BASE}/api/events?from=2026-13-45`);
check("invalid date filter is 400", bad.status() === 400, String(bad.status()));
const noHeader = await page.request.post(`${BASE}/api/events/1/confirm`);
check("writes without header are rejected", noHeader.status() === 403, String(noHeader.status()));

// Mobile: no sideways page scroll.
await page.setViewportSize({ width: 375, height: 800 });
for (const p of ["/", "/campaigns/1", "/events", "/staff", "/events?status=needs_results"]) {
  await page.goto(`${BASE}${p}`);
  await page.waitForLoadState("networkidle");
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(`no horizontal scroll at 375 on ${p}`, w <= 375, `${w}px`);
}
await page.goto(`${BASE}/`);
await page.screenshot({ path: `${OUT}/mobile.png` });

await browser.close();
