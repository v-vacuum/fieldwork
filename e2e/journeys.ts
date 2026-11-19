import { type Browser, type BrowserContext, type Page, chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.env.OUT ?? resolve("e2e/out");
const STATE = `${OUT}/state.json`;
const CSV = resolve("public/events-template.csv");
const steps = process.argv.slice(2);

mkdirSync(OUT, { recursive: true });
const state: Record<string, unknown> = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {};
const saveState = () => writeFileSync(STATE, JSON.stringify(state, null, 2));

const log = (...a: unknown[]) => console.log(...a);
let shotN = 0;

function watch(page: Page, tag: string) {
  page.on("pageerror", (e) => log(`[${tag}] PAGE ERROR`, e.message));
  page.on("console", (m) => m.type() === "error" && log(`[${tag}] CONSOLE`, m.text()));
  page.on("response", (r) => r.status() >= 400 && log(`[${tag}] HTTP ${r.status()} ${r.request().method()} ${r.url()}`));
}

async function shot(page: Page, name: string, fullPage = true) {
  const p = `${OUT}/${String(++shotN).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: p, fullPage });
  log("SHOT", p);
}

async function open(browser: Browser): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page, "app");
  await page.goto(BASE);
  await page.getByRole("heading", { name: "Overview" }).waitFor();
  return { ctx, page };
}

const toast = async (page: Page) => {
  const t = page.locator(".toast, [role=status]").first();
  try {
    await t.waitFor({ timeout: 3000 });
    return (await t.innerText()).trim();
  } catch {
    return "(no toast)";
  }
};

const apiGet = async (page: Page, path: string) => (await page.request.get(`${BASE}/api${path}`)).json();

const STEPS: Record<string, (page: Page, browser: Browser) => Promise<void>> = {
  async create(page) {
    const t0 = Date.now();
    await page.getByRole("link", { name: "Campaigns" }).click();
    await page.getByRole("link", { name: "New campaign", exact: true }).click();
    await page.getByLabel("Client", { exact: true }).selectOption({ label: "+ New client" });
    await page.getByLabel("Client name").fill("Northwind Kombucha");
    await page.getByLabel("Contact name").fill("Sam Ortega");
    await page.getByLabel("Contact email").fill("sam@northwind.example.com");
    await page.getByLabel("Campaign name").fill("Winter Kombucha Sampling");
    await page.getByLabel("Start date").fill("2027-01-08");
    await page.getByLabel("End date").fill("2027-01-31");
    await page.getByLabel("Client pays (CAD)").fill("36000");
    await page.getByLabel("Cost budget (CAD)").fill("24000");
    await page.getByLabel("Primary goal").selectOption("samples");
    await page.getByLabel("Planned events").fill("30");
    await page.getByLabel("Status", { exact: true }).selectOption("active");
    await shot(page, "new-campaign-form");
    await page.getByRole("button", { name: "Create and add events" }).click();
    await page.getByRole("heading", { name: "Import events from CSV" }).waitFor();
    state.campaignId = Number(new URL(page.url()).pathname.split("/").pop());
    saveState();
    await page.getByLabel("CSV file").setInputFiles(CSV);
    await page.getByText(/events\s+ready to import/).waitFor();
    await shot(page, "import-preview", false);
    const split = page.getByLabel(/Split the campaign cost budget/);
    log("split checked by default:", await split.isChecked());
    await page.getByRole("button", { name: /Import \d+ events/ }).click();
    log("toast:", await toast(page));
    await page.getByRole("heading", { name: /Events \(30\)/ }).waitFor();
    await shot(page, "campaign-after-import");
    log("create+import seconds:", (Date.now() - t0) / 1000);
    const c = await apiGet(page, `/campaigns/${state.campaignId}`);
    const statuses = c.events.reduce((m: Record<string, number>, e: { status: string }) => ((m[e.status] = (m[e.status] ?? 0) + 1), m), {});
    log("statuses:", statuses, "budgets:", [...new Set(c.events.map((e: { cost_budget: number }) => e.cost_budget))]);
  },

  async book(page, browser) {
    const id = state.campaignId;
    await page.goto(`${BASE}/campaigns/${id}`);
    await page.getByRole("button", { name: "Send booking requests" }).click();
    await shot(page, "booking-dialog", false);
    await page.getByRole("button", { name: /^Send \d+ requests?/ }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(500);
    await shot(page, "after-booking");

    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("heading", { name: "Email outbox" }).waitFor();
    await shot(page, "settings-outbox");
    const emails = await apiGet(page, "/emails");
    const ours = emails.filter((m: { subject: string; event_id?: number }) => /Northwind|Winter Kombucha/i.test(m.subject + JSON.stringify(m)));
    log("emails total", emails.length, "ours", ours.length, "first subject", ours[0]?.subject, Object.keys(emails[0] ?? {}));
    await page.getByRole("button", { name: ours[0].subject }).first().click();
    await page.waitForTimeout(300);
    await shot(page, "email-preview", false);
    const dialog = page.locator("dialog[open]");
    const links = await dialog.locator("a").evaluateAll((as) => as.map((a) => [a.textContent?.trim(), (a as HTMLAnchorElement).href]));
    log("email links:", links);
    const confirmHref = links.find(([, h]) => /answer=confirm/.test(h ?? ""))?.[1];
    const declineHref = links.find(([, h]) => /answer=decline/.test(h ?? ""))?.[1];
    state.confirmHref = confirmHref;
    state.declineHref = declineHref;

    // Location contact: fresh browser context
    const pub = await browser.newContext({ viewport: { width: 420, height: 860 } });
    const pp = await pub.newPage();
    watch(pp, "public");
    await pp.goto(confirmHref!);
    await pp.getByRole("button", { name: "Confirm booking" }).waitFor();
    await shot(pp, "respond-confirm");
    await pp.getByRole("button", { name: "Confirm booking" }).click();
    await pp.getByText(/You confirmed this booking/).waitFor();
    await shot(pp, "respond-confirmed");

    // Decline a different event: pick a second email
    const second = ours.find((m: { subject: string; html: string }) => m.html !== ours[0].html && /answer=decline/.test(m.html));
    const declineLink = /href="([^"]*answer=decline[^"]*)"/.exec(second.html)?.[1]?.replace(/&amp;/g, "&");
    log("decline link", declineLink, "subject", second.subject, "to", second.to_address);
    await pp.goto(declineLink!);
    await pp.getByLabel("Reason (optional)").fill("We have a store reset that week, try the 20th?");
    await shot(pp, "respond-decline-form");
    await pp.getByRole("button", { name: "Decline booking" }).click();
    await pp.getByText(/You declined this booking/).waitFor();
    await shot(pp, "respond-declined");
    // Link reuse after answering
    await pp.goto(confirmHref!);
    await pp.waitForTimeout(500);
    await shot(pp, "respond-confirm-revisit");
    // Bogus token
    await pp.goto(`${BASE}/respond/not-a-real-token?answer=confirm`);
    await pp.waitForTimeout(800);
    await shot(pp, "respond-bad-token");
    await pub.close();

    await page.goto(`${BASE}/campaigns/${id}`);
    await page.waitForLoadState("networkidle");
    await shot(page, "campaign-after-responses");
    const c = await apiGet(page, `/campaigns/${id}`);
    const conf = c.events.filter((e: { status: string }) => e.status === "confirmed");
    const decl = c.events.filter((e: { status: string }) => e.status === "declined");
    log(
      "confirmed:",
      conf.map((e: Record<string, unknown>) => [e.id, e.location_name, e.date, e.confirmed_at, e.responded_at]),
      "declined:",
      decl.map((e: Record<string, unknown>) => [e.id, e.location_name, e.date, e.decline_reason, e.responded_at]),
    );
    state.confirmedId = conf[0]?.id;
    state.declinedId = decl[0]?.id;
    saveState();

    await page.getByRole("link", { name: "Overview" }).click();
    await page.getByRole("heading", { name: /Needs attention/ }).waitFor();
    await shot(page, "overview-after-decline");
    const ov = await apiGet(page, "/overview");
    log(
      "attention:",
      ov.attention.map((a: { kind: string; title: string; detail: string }) => `${a.kind}: ${a.title} | ${a.detail}`),
    );
  },

  async reschedule(page) {
    const id = state.campaignId;
    const ev = state.declinedId;
    await page.goto(`${BASE}/`);
    const item = page.locator(".list-link", { hasText: "Declined" }).filter({ hasText: "Winter Kombucha" }).first();
    await item.click();
    await page.locator("dialog[open]").getByRole("heading", { name: "Booking" }).waitFor();
    await shot(page, "declined-panel", false);
    const panel = page.locator("dialog[open]");
    const before = (await apiGet(page, `/events/${ev}`)).emails.length;
    await panel.getByLabel("Date").fill("2027-01-20");
    await shot(page, "declined-panel-date-changed", false);
    await panel.getByRole("button", { name: "Save details" }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(600);
    const after = await apiGet(page, `/events/${ev}`);
    log("rescheduled status", after.status, "date", after.date, "emails before/after", before, after.emails.length, after.emails.map((m: { subject: string }) => m.subject));
    await panel.getByRole("heading", { name: "Booking" }).scrollIntoViewIfNeeded();
    await shot(page, "declined-panel-after-reschedule", false);
    await panel.getByRole("button", { name: "Close" }).first().click();

    // Mark confirmed manually on another requested event
    const c = await apiGet(page, `/campaigns/${id}`);
    const req = c.events.filter((e: { status: string }) => e.status === "requested");
    const target = req[2];
    state.manualConfirmedId = target.id;
    saveState();
    await page.goto(`${BASE}/campaigns/${id}?event=${target.id}`);
    const p2 = page.locator("dialog[open]");
    await p2.getByRole("button", { name: "Mark confirmed" }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(500);
    await shot(page, "manual-confirmed-panel", false);
    const ev2 = await apiGet(page, `/events/${target.id}`);
    log("manual confirm:", ev2.status, ev2.confirmed_at, ev2.responded_at);

    // .ics
    const [dl] = await Promise.all([page.waitForEvent("download"), p2.getByRole("link", { name: "Add to calendar" }).click()]);
    const path = `${OUT}/event.ics`;
    await dl.saveAs(path);
    log("ics filename", dl.suggestedFilename(), "\n" + readFileSync(path, "utf8"));
  },
};

Object.assign(STEPS, {
  async staff(page: Page) {
    const id = state.campaignId;
    await page.goto(`${BASE}/`);
    const item = page.locator(".list-link", { hasText: "Confirmed, no staff" }).filter({ hasText: "Northgate Grocer Cochrane" }).first();
    await item.click();
    const panel = page.locator("dialog[open]");
    await panel.getByRole("heading", { name: /Staff \(0\)/ }).waitFor();
    await panel.getByLabel("Assign staff").selectOption({ label: "Casey Nguyen · $28/h" });
    log("default hours:", await panel.getByLabel("Hours", { exact: true }).inputValue());
    await panel.getByRole("button", { name: "Assign" }).click();
    await panel.getByRole("heading", { name: /Staff \(1\)/ }).waitFor();
    await panel.getByLabel("Assign staff").selectOption({ label: "Quinn Patel · $22/h" });
    await panel.getByLabel("Hours", { exact: true }).fill("4");
    await panel.getByRole("button", { name: "Assign" }).click();
    await panel.getByRole("heading", { name: /Staff \(2\)/ }).waitFor();
    await page.waitForTimeout(400);
    await panel.getByRole("heading", { name: "Cost" }).scrollIntoViewIfNeeded();
    await shot(page, "staff-assigned-panel", false);
    const ev = await apiGet(page, `/events/${state.confirmedId}`);
    log("labour cost", ev.metrics.labourCost, "expected", 5 * 28 + 4 * 22, "cost/budget", ev.metrics.cost, ev.cost_budget);
    await panel.getByRole("button", { name: "Close" }).first().click();
    await page.waitForTimeout(300);
    await page.goto(`${BASE}/`);
    await page.waitForLoadState("networkidle");
    const still = await page.locator(".list-link", { hasText: "Confirmed, no staff" }).filter({ hasText: "Winter Kombucha" }).count();
    log("no-staff item still on overview:", still);

    // Double-book: Jan 8 Kensington 11-16 and Inglewood 13-18
    const c = await apiGet(page, `/campaigns/${id}`);
    const jan8 = c.events.filter((e: { date: string }) => e.date === "2027-01-08");
    for (const [i, e] of jan8.entries()) {
      await page.goto(`${BASE}/campaigns/${id}?event=${e.id}`);
      const p = page.locator("dialog[open]");
      const avery = await p.getByLabel("Assign staff").locator("option", { hasText: "Avery Chen" }).getAttribute("value");
      await p.getByLabel("Assign staff").selectOption(avery!);
      await p.getByRole("button", { name: "Assign" }).click();
      await p.getByRole("heading", { name: /Staff \(1\)/ }).waitFor();
      await page.waitForTimeout(500);
      await p.getByRole("heading", { name: /Staff/ }).scrollIntoViewIfNeeded();
      await shot(page, `double-book-${i}`, false);
      log("toast/visible text:", (await p.locator(".stack-tight .bold, [role=alert]").allInnerTexts()).join(" | "));
    }
    // Reopen first to see if the warning shows there too
    await page.goto(`${BASE}/campaigns/${id}?event=${jan8[0].id}`);
    const p = page.locator("dialog[open]");
    await p.getByRole("heading", { name: /Staff \(1\)/ }).waitFor();
    log("first event warning:", (await p.locator(".stack-tight .bold").allInnerTexts()).join(" | "));
    await page.goto(`${BASE}/`);
    await page.waitForLoadState("networkidle");
    const ov = await apiGet(page, "/overview");
    log("double_booked items:", ov.attention.filter((a: { kind: string }) => a.kind === "double_booked").map((a: { title: string }) => a.title));
    await page.goto(`${BASE}/staff`);
    await page.waitForLoadState("networkidle");
    await shot(page, "staff-page");
  },

  async inventory(page: Page) {
    const id = state.campaignId;
    await page.goto(`${BASE}/campaigns/${id}?tab=inventory`);
    await page.getByLabel("New item").fill("Kombucha cans");
    await page.getByRole("button", { name: "Add item" }).click();
    await page.getByRole("heading", { name: "Quantity sent per event" }).waitFor();
    const inputs = page.getByRole("spinbutton", { name: /Kombucha cans sent to/ });
    log("inventory inputs:", await inputs.count());
    for (let i = 0; i < 3; i++) await inputs.nth(i).fill(String(120 + i * 10));
    await shot(page, "inventory-tab-draft");
    await page.getByRole("button", { name: "Save quantities" }).click();
    log("toast:", await toast(page));
    // Negative sent
    await inputs.nth(3).fill("-5");
    log("save disabled for negative:", await page.getByRole("button", { name: "Save quantities" }).isDisabled());
    log("negative sent alert:", await page.locator("[role=alert]").allInnerTexts());
    await shot(page, "inventory-negative");
    const recs = (await apiGet(page, `/campaigns/${id}`)).records;
    log("records:", recs.map((r: Record<string, unknown>) => `${r.event_id}:${r.quantity_sent}`));
    // Fix up negative
    await inputs.nth(3).fill("0");
    await page.getByRole("button", { name: "Save quantities" }).click();
    await page.waitForTimeout(400);

    // Seeded campaign 1: bump sent for a needs-results event
    await page.goto(`${BASE}/campaigns/1?tab=inventory`);
    const cups = page.getByRole("spinbutton", { name: /Sample cups sent to Riverbend Market Inglewood on 2026-11-14/ });
    await cups.fill("100");
    await page.getByRole("button", { name: "Save quantities" }).click();
    log("toast:", await toast(page));
    await shot(page, "inventory-campaign1");
  },

  async closeout(page: Page) {
    await page.goto(`${BASE}/`);
    await page.locator(".list-link", { hasText: "waiting for results" }).click();
    await page.getByRole("heading", { name: "Close out events" }).waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "closeout-grid");
    const grid1 = page.locator("table#grid-1");
    // Row 0: try negative and missing goal (samples)
    const first = grid1.locator('input[data-row="0"]').first();
    await first.focus();
    log("focused first col:", await first.getAttribute("data-col"));
    await page.keyboard.press("Tab");
    await page.keyboard.type("-20");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    log("row0 negative + missing goal:", await grid1.locator("[role=alert]").allInnerTexts());
    await shot(page, "closeout-validation", false);
    // Quantity left > sent
    const left = grid1.getByRole("textbox", { name: /^Sample cups left, Riverbend Market Inglewood/ });
    await left.fill("500");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    log("left>sent:", await grid1.locator("[role=alert]").allInnerTexts());
    // Fix row 0 using keyboard: travel back to valid, fill results
    const travel = grid1.locator('input[data-row="0"][data-col="travel"]');
    await travel.fill("40");
    await left.fill("12");
    const samples0 = grid1.locator('input[data-row="0"][data-col="samples"]');
    await samples0.focus();
    await page.keyboard.type("210");
    await page.keyboard.press("Tab");
    await page.keyboard.type("15");
    // decimals in count
    await grid1.locator('input[data-row="0"][data-col="interactions"]').fill("350.5");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    log("decimal interactions:", await grid1.locator("[role=alert]").allInnerTexts());
    await grid1.locator('input[data-row="0"][data-col="interactions"]').fill("350");
    await grid1.locator('input[data-row="0"][data-col="interactions"]').press("Enter");
    await page.waitForTimeout(800);
    const focused = await page.evaluate(() => {
      const a = document.activeElement as HTMLInputElement;
      return `${a?.tagName} row=${a?.dataset.row} col=${a?.dataset.col}`;
    });
    log("focus after save:", focused);
    // Row 1 via arrows: ArrowDown from samples of row 0 is disabled; use focus row1 samples directly via arrow from row1 travel
    await page.keyboard.type("25");
    for (const k of ["ArrowDown", "ArrowUp", "ArrowDown"]) await page.keyboard.press(k);
    const f2 = await page.evaluate(() => {
      const a = document.activeElement as HTMLInputElement;
      return `${a?.tagName} row=${a?.dataset.row} col=${a?.dataset.col} value=${a?.value}`;
    });
    log("focus after arrows:", f2);
    const samples1 = grid1.locator('input[data-row="1"][data-col="samples"]');
    await samples1.fill("180");
    await samples1.press("Enter");
    await page.waitForTimeout(800);
    const samples2 = grid1.locator('input[data-row="2"][data-col="samples"]');
    await samples2.fill("0");
    await samples2.press("Enter");
    await page.waitForTimeout(800);
    // Campaign 3 (leads)
    const grid3 = page.locator("table#grid-3");
    const leads = grid3.locator('input[data-row="0"][data-col="leads"]');
    await leads.fill("44");
    await leads.press("Enter");
    await page.waitForTimeout(800);
    await shot(page, "closeout-after-saves");
    const evs = await Promise.all([16, 17, 18, 46].map((i) => apiGet(page, `/events/${i}`)));
    log(
      "statuses:",
      evs.map((e) => `${e.id}:${e.status} res=${JSON.stringify(e.results)} cost=${e.metrics.cost} headline=${e.metrics.headline}`),
    );
    await page.reload();
    await page.waitForLoadState("networkidle");
    await shot(page, "closeout-after-reload");
  },
});

Object.assign(STEPS, {
  async closeout2(page: Page) {
    await page.goto(`${BASE}/events?status=needs_results`);
    await page.waitForLoadState("networkidle");
    const rowsText = async () => (await page.locator("tbody tr").allInnerTexts()).map((t) => t.split("\n")[0] + (t.includes("Saved") ? " [Saved]" : ""));
    log("rows before:", await rowsText());
    const s0 = page.locator('table#grid-1 input[data-row="0"][data-col="samples"]');
    await s0.click();
    await page.keyboard.type("90");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1200);
    log("rows after:", await rowsText());
    log("focus:", await page.evaluate(() => { const a = document.activeElement as HTMLInputElement; return `${a.tagName} ${a.getAttribute("aria-label")}`; }));
    await shot(page, "closeout-after-enter", false);
    // ArrowDown within remaining grid 3 (single row) and Tab order check
    const l0 = page.locator('table#grid-3 input[data-row="0"][data-col="interactions"]');
    await l0.click();
    await page.keyboard.type("120");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    log("after 3 tabs:", await page.evaluate(() => document.activeElement?.getAttribute("aria-label")));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(600);
    log("alert:", await page.locator("table#grid-3 [role=alert]").allInnerTexts());
    await page.locator('table#grid-3 input[data-row="0"][data-col="leads"]').fill("44");
    await page.locator('table#grid-3 input[data-row="0"][data-col="leads"]').press("Enter");
    await page.waitForTimeout(1200);
    log("rows end:", await rowsText());
    await shot(page, "closeout-end");
    await page.goto(`${BASE}/campaigns/1?event=16`);
    await page.locator("dialog[open]").getByRole("heading", { name: "Results" }).waitFor();
    await shot(page, "complete-event-panel", false);
    await page.locator("dialog[open]").getByRole("heading", { name: "Inventory" }).scrollIntoViewIfNeeded();
    await shot(page, "complete-event-panel-inv", false);
  },
});

const LOGO = "/private/tmp/claude-501/-Users-viviv-Desktop/dd687b08-fe8f-4835-96b2-da57edd57e00/scratchpad/logo.svg";

Object.assign(STEPS, {
  async monitor(page: Page) {
    await page.goto(`${BASE}/campaigns/1`);
    await page.waitForLoadState("networkidle");
    await shot(page, "c1-events", false);
    const c = await apiGet(page, "/campaigns/1");
    const m = c.metrics;
    const live = c.events.filter((e: { status: string }) => e.status !== "cancelled");
    const cost = live.reduce((s: number, e: { metrics: { cost: number } }) => s + e.metrics.cost, 0);
    const comp = live.filter((e: { status: string }) => e.status === "complete");
    const compCost = comp.reduce((s: number, e: { metrics: { cost: number } }) => s + e.metrics.cost, 0);
    const samples = comp.reduce((s: number, e: { results: { samples: number } | null }) => s + (e.results?.samples ?? 0), 0);
    log("HAND: cost", cost, "util", cost / c.cost_budget, "cps", compCost / samples, "margin", (c.client_pays - cost) / c.client_pays, "completion", comp.length / c.planned_event_count);
    log("APP:  cost", m.cost, "util", m.budgetUtilization, "cps", m.costPerSample, "margin", m.profitMargin, "completion", m.completion, "conf", m.confirmedEver, m.requestedEver);
    const kpis = await page.locator(".stat, [class*=stat]").allInnerTexts();
    log("KPI strip:", kpis.slice(0, 6).map((k) => k.replace(/\n/g, " | ")));
    // one event by hand
    const e = await apiGet(page, "/events/16");
    const lab = e.assignments.reduce((s: number, a: { actual_hours: number | null; scheduled_hours: number; hourly_rate: number }) => s + (a.actual_hours ?? a.scheduled_hours) * a.hourly_rate, 0);
    const exp = e.expenses.reduce((s: number, x: { amount: number }) => s + x.amount, 0);
    log("EVENT16 hand cost", lab + exp, "app", e.metrics.cost, "cps hand", (lab + exp) / e.results.samples, "app", e.metrics.costPerSample, "util", e.metrics.budgetUtilization, (lab + exp) / e.cost_budget);
    await page.getByRole("link", { name: "Budget", exact: true }).click();
    await page.waitForTimeout(400);
    await shot(page, "c1-budget");
    await page.getByRole("link", { name: "Performance", exact: true }).click();
    await page.waitForTimeout(400);
    await shot(page, "c1-performance");
    log("perf order:", c.performance.map((p: { location_name: string; headline: number | null; complete: number }) => `${p.location_name}:${p.headline?.toFixed(2)}(${p.complete})`).join(", "));
    // campaign 2 (completed, over budget)
    await page.goto(`${BASE}/campaigns/2?tab=budget`);
    await page.waitForLoadState("networkidle");
    await shot(page, "c2-budget");
  },

  async report(page: Page) {
    await page.goto(`${BASE}/campaigns/1`);
    await page.getByRole("button", { name: "Generate report" }).click();
    await page.locator("article.report").waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "c1-report");
    const t = await page.locator("article.report").innerText();
    for (const w of ["38,000", "38000", "Client pays", "margin", "Margin", "/h", "$24", "rate", "profit", "Profit"]) if (t.includes(w)) log("REPORT LEAK?", w);
    const best = await page.locator("section", { hasText: "Best locations" }).locator("tbody tr").allInnerTexts();
    const worst = await page.locator("section", { hasText: "Lowest performing" }).locator("tbody tr").allInnerTexts();
    log("best:", best.map((x) => x.replace(/\s+/g, " ")), "worst:", worst.map((x) => x.replace(/\s+/g, " ")));
    const href = await page.getByRole("link", { name: /Export event data/ }).getAttribute("href");
    const r = await page.request.get(`${BASE}${href}`);
    const body = await r.text();
    log("CSV", r.status(), r.headers()["content-type"], r.headers()["content-disposition"], "\n" + body.split("\n").slice(0, 4).join("\n"), "\nrows", body.split("\n").length - 1);
    writeFileSync(`${OUT}/export.csv`, body);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Export event data/ }).click()]);
    log("download filename", dl.suggestedFilename());
    log("Export PDF button:", await page.getByRole("button", { name: "Export PDF" }).count());
    await page.emulateMedia({ media: "print" });
    await shot(page, "c1-report-print");
    await page.emulateMedia({ media: "screen" });
    // anonymous access to CSV
    const anonB = await chromium.launch({ channel: "chrome" });
    const ar = await (await anonB.newContext()).request.get(`${BASE}${href}`);
    log("anon CSV status", ar.status());
    await anonB.close();
  },

  async owner(page: Page) {
    await page.goto(`${BASE}/`);
    await page.waitForLoadState("networkidle");
    const ov = await apiGet(page, "/overview");
    log("overview order:", ov.campaigns.map((c: { name: string; metrics: { profitMargin: number | null } }) => `${c.name}:${c.metrics.profitMargin?.toFixed(3)}`));
    log("agency kpis", ov.kpis, "clientMargins", ov.clientMargins);
    const all = await apiGet(page, "/campaigns");
    const act = all.filter((c: { status: string }) => c.status !== "draft");
    const cost = act.reduce((s: number, c: { metrics: { cost: number } }) => s + c.metrics.cost, 0);
    const bud = act.reduce((s: number, c: { cost_budget: number }) => s + c.cost_budget, 0);
    const pays = act.reduce((s: number, c: { client_pays: number }) => s + c.client_pays, 0);
    log("HAND agency util", cost / bud, "margin", (pays - cost) / pays);
    await page.locator("table").first().getByRole("link").first().click();
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Budget", exact: true }).click();
    await page.waitForTimeout(400);
    await shot(page, "lowest-margin-budget");
  },

  async p1(page: Page) {
    const id = state.campaignId;
    // Duplicate
    await page.goto(`${BASE}/campaigns/${id}`);
    await page.getByRole("button", { name: "Duplicate" }).click();
    await page.locator("dialog[open]").getByLabel("New start date").fill("2027-03-01");
    await page.locator("dialog[open]").getByRole("button", { name: "Duplicate" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith(`/campaigns/${id}`));
    log("toast:", await toast(page));
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await shot(page, "duplicated");
    const dupId = Number(new URL(page.url()).pathname.split("/").pop());
    const dup = await apiGet(page, `/campaigns/${dupId}`);
    log("dup", dupId, dup.name, dup.status, dup.start_date, dup.end_date, "events", dup.events.length, [...new Set(dup.events.map((e: { status: string }) => e.status))], "items", dup.items.length, "assignments?", dup.events.reduce((s: number, e: { metrics: { staffCount: number } }) => s + e.metrics.staffCount, 0));
    state.dupId = dupId;
    saveState();
    // Compare
    await page.getByRole("link", { name: "Campaigns" }).click();
    await page.getByLabel("Compare Fall Retail Sampling").check();
    await page.getByLabel("Compare Holiday Pop-ups").check();
    await page.getByLabel("Compare Campus Snack Tour").check();
    await shot(page, "campaigns-selected", false);
    await page.getByRole("button", { name: /Compare/ }).click();
    await page.waitForLoadState("networkidle");
    await shot(page, "compare");
    // Logo
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByLabel("Logo").setInputFiles(LOGO);
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Save settings" }).click();
    log("toast:", await toast(page));
    await shot(page, "settings-logo", false);
    await page.goto(`${BASE}/campaigns/1?tab=report`);
    await page.waitForLoadState("networkidle");
    await shot(page, "report-with-logo", false);
    log("report logo imgs:", await page.locator("article.report img").count());
    // AI panel
    await page.getByRole("button", { name: "Ask a question" }).click();
    await page.waitForTimeout(800);
    await shot(page, "ai-panel", false);
    log("ai panel text:", (await page.locator("dialog[open]").innerText()).replace(/\n+/g, " | "));
  },

  async compare(page: Page) {
    await page.goto(`${BASE}/campaigns`);
    await page.getByLabel("Compare Fall Retail Sampling").check();
    await page.getByLabel("Compare Holiday Pop-ups").check();
    await page.getByLabel("Compare Campus Snack Tour").check();
    await page.getByRole("button", { name: "Compare (3)" }).click();
    await page.getByRole("heading", { name: "Compare campaigns" }).waitFor();
    await page.waitForLoadState("networkidle");
    log("url", page.url());
    await shot(page, "compare-page");
    await page.goto(`${BASE}/compare?ids=1`);
    await page.waitForLoadState("networkidle");
    log("compare 1 id:", await page.locator("main").innerText());
  },

  async filters(page: Page) {
    for (const delay of [1500, 0]) {
      await page.goto(`${BASE}/events?status=confirmed&client=5&campaign=1`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Clear filters" }).click();
      await page.waitForTimeout(delay);
      log(delay, "after clear url:", page.url());
      await page.getByLabel("Location").selectOption({ label: "Prairie Fresh Kensington" });
      await page.waitForTimeout(delay);
      log(delay, "after location url:", page.url());
      await page.getByLabel("From").fill("2026-11-01");
      await page.waitForTimeout(delay);
      await page.getByLabel("To").fill("2027-01-10");
      await page.waitForTimeout(delay + 500);
      log(delay, "final url:", page.url(), await page.locator("p.small.muted").first().innerText());
    }
    // typing a date via keyboard, like a user
    await page.goto(`${BASE}/events`);
    await page.getByLabel("From").click();
    await page.keyboard.type("11012026", { delay: 120 });
    await page.waitForTimeout(1000);
    log("typed from url:", page.url(), await page.locator("p.small.muted").first().innerText());
    await shot(page, "events-typed-date", false);
  },

  async extra(page: Page) {
    await page.goto(`${BASE}/campaigns/3?tab=report`);
    await page.locator("article.report").waitFor();
    await page.waitForLoadState("networkidle");
    await page.locator("section", { hasText: "Best locations" }).last().scrollIntoViewIfNeeded();
    await shot(page, "c3-report-bestworst", false);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ["/", "/campaigns/1", "/events", "/events?status=needs_results", "/staff", "/settings", "/campaigns/1?tab=report", "/locations"]) {
      await page.goto(BASE + path);
      await page.waitForLoadState("networkidle");
      const r = await page.evaluate(() => {
        const over = [...document.querySelectorAll("body *")].filter((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.right <= window.innerWidth + 1) return false;
          for (let a = el.parentElement; a; a = a.parentElement) {
            const ox = getComputedStyle(a).overflowX;
            if (ox === "auto" || ox === "scroll" || ox === "hidden") return false;
          }
          return true;
        }).slice(0, 4).map((el) => `${el.tagName}.${el.className}:${el.textContent?.slice(0, 30)}`);
        return { overflow: document.documentElement.scrollWidth - window.innerWidth, over };
      });
      log("MOBILE", path, JSON.stringify(r));
    }
    await page.goto(BASE + "/");
    await page.waitForLoadState("networkidle");
    await shot(page, "mobile-overview", false);
    await page.setViewportSize({ width: 1440, height: 900 });
  },

  async misc(page: Page) {
    const id = state.campaignId;
    await page.goto(`${BASE}/campaigns/${id}`);
    await page.waitForLoadState("networkidle");
    const before = (await apiGet(page, `/campaigns/${id}`)).metrics;
    await page.getByRole("button", { name: "Edit" }).click();
    const d = page.locator("dialog[open]");
    await d.getByLabel("Client pays (CAD)").fill("30000");
    await d.getByLabel("Cost budget (CAD)").fill("30000");
    await d.getByLabel("Planned events").fill("25");
    await shot(page, "edit-campaign", false);
    await d.getByRole("button", { name: "Save" }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(500);
    const after = (await apiGet(page, `/campaigns/${id}`)).metrics;
    log("before", before.budgetUtilization, before.profitMargin, before.plannedEvents, "after", after.budgetUtilization, after.profitMargin, after.plannedEvents, "cost", after.cost);
    await shot(page, "after-edit", false);
    // split budget
    await page.getByRole("button", { name: "Split budget evenly" }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(500);
    const c = await apiGet(page, `/campaigns/${id}`);
    log("budgets after split", [...new Set(c.events.map((e: { cost_budget: number }) => e.cost_budget))]);
    // invalid edit: end before start
    await page.getByRole("button", { name: "Edit" }).click();
    await d.getByLabel("End date").fill("2026-01-01");
    await d.getByRole("button", { name: "Save" }).click();
    await page.waitForTimeout(500);
    log("invalid end date alert:", await d.locator("[role=alert], .field-error").allInnerTexts(), "dialog open?", await d.count());
    await shot(page, "edit-invalid-date", false);
    await page.keyboard.press("Escape");
    // Cancel / restore
    const target = c.events.find((e: { status: string }) => e.status === "requested");
    await page.goto(`${BASE}/campaigns/${id}?event=${target.id}`);
    const p = page.locator("dialog[open]");
    await p.getByRole("button", { name: "Cancel event" }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(500);
    await shot(page, "cancelled-panel", false);
    const ce = await apiGet(page, `/events/${target.id}`);
    log("cancelled", ce.status, "emails", ce.emails.map((m: { subject: string }) => m.subject));
    await p.getByRole("button", { name: "Restore event" }).click();
    log("toast:", await toast(page));
    await page.waitForTimeout(500);
    const re = await apiGet(page, `/events/${target.id}`);
    log("restored", re.status, re.requested_at);
    // Events filters
    await page.goto(`${BASE}/events`);
    await page.waitForLoadState("networkidle");
    await shot(page, "events-all", false);
    const count = async () => (await page.locator("p.small.muted").first().innerText());
    log("all:", await count());
    await page.getByLabel("Status").selectOption("confirmed");
    await page.waitForLoadState("networkidle");
    log("confirmed:", await count());
    await page.getByLabel("Client").selectOption({ label: "Northwind Kombucha" });
    await page.waitForLoadState("networkidle");
    log("confirmed+Northwind:", await count());
    await page.getByLabel("Campaign").selectOption({ label: "Fall Retail Sampling" });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    log("confirmed+Northwind+Fall Retail (contradictory):", await count());
    await shot(page, "events-contradictory", false);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page.getByLabel("Location").selectOption({ label: "Prairie Fresh Kensington" });
    await page.getByLabel("From").fill("2026-11-01");
    await page.getByLabel("To").fill("2027-01-10");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    log("Kensington Nov1-Jan10:", await count(), (await page.locator("tbody tr").allInnerTexts()).map((t) => t.replace(/\s+/g, " ")));
    await shot(page, "events-location-date", false);
    await page.getByLabel("Status").selectOption("needs_results");
    await page.waitForTimeout(500);
    await shot(page, "events-needs-results-filter", false);
    // Locations
    await page.goto(`${BASE}/locations`);
    await page.waitForLoadState("networkidle");
    await shot(page, "locations");
    await page.getByRole("link", { name: "Prairie Fresh Kensington" }).first().click();
    await page.waitForLoadState("networkidle");
    await shot(page, "location-detail");
    // Mobile overview
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/campaigns/1`);
    await page.waitForLoadState("networkidle");
    await shot(page, "mobile-campaign", false);
    log("horizontal overflow:", await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
    await page.setViewportSize({ width: 1440, height: 900 });
  },
});

const browser = await chromium.launch({ channel: "chrome" });
try {
  const { page } = await open(browser);
  for (const s of steps) {
    log(`\n=== ${s} ===`);
    await STEPS[s](page, browser);
  }
} finally {
  await browser.close();
}
