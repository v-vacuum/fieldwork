/**
 * Captures annotated screenshots for the user-journey guide. Run against a freshly seeded
 * server: `pnpm seed && npx tsx e2e/guide.ts <outdir>`. Red boxes mark what to click or read.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { type Locator, type Page, chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "guide";
const CSV = path.resolve(import.meta.dirname, "../public/events-template.csv");

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
const index: { file: string; note: string }[] = [];

const pending: { target: Locator; label: string }[] = [];

/** Queues an annotation; snap() draws them all after the page has stopped scrolling. */
function mark(target: Locator, label: string) {
  pending.push({ target, label });
  return Promise.resolve();
}

async function drawMarks() {
  if (pending.length > 0) await pending[0].target.scrollIntoViewIfNeeded();
  for (const { target, label } of pending.splice(0)) {
    const box = await target.boundingBox();
    if (!box) throw new Error(`No box for ${label}`);
    await target.evaluate(
      (el, { box, label }) => {
        const host = el.closest("dialog") ?? document.body;
        const frame = document.createElement("div");
        frame.className = "guide-mark";
        Object.assign(frame.style, {
          position: "fixed",
          left: `${box.x - 5}px`,
          top: `${box.y - 5}px`,
          width: `${box.width + 10}px`,
          height: `${box.height + 10}px`,
          border: "3px solid #e5484d",
          borderRadius: "6px",
          pointerEvents: "none",
          zIndex: "2147483647",
        });
        const tag = document.createElement("div");
        tag.className = "guide-mark";
        tag.textContent = label;
        const above = box.y > 34;
        Object.assign(tag.style, {
          position: "fixed",
          left: `${Math.max(4, Math.min(box.x - 5, window.innerWidth - 300))}px`,
          top: above ? `${box.y - 32}px` : `${box.y + box.height + 9}px`,
          background: "#e5484d",
          color: "#fff",
          font: "600 13px system-ui, sans-serif",
          padding: "3px 8px",
          borderRadius: "4px",
          pointerEvents: "none",
          zIndex: "2147483647",
          whiteSpace: "nowrap",
        });
        host.append(frame, tag);
      },
      { box, label },
    );
  }
}

const clearMarks = () => page.evaluate(() => document.querySelectorAll(".guide-mark").forEach((n) => n.remove()));

async function snap(file: string, note: string, opts: { full?: boolean } = {}) {
  await drawMarks();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/${file}.jpg`, type: "jpeg", quality: 82, fullPage: opts.full ?? false });
  index.push({ file: `${file}.jpg`, note });
  console.log("shot", file);
  await clearMarks();
}

const go = async (p: string) => {
  await page.goto(`${BASE}${p}`);
  await page.waitForLoadState("networkidle");
};
const dialog = () => page.locator("dialog[open]");
const get = async <T>(p: string) => (await (await page.request.get(`${BASE}/api${p}`)).json()) as T;

// ---------- 9.1 Set up a campaign ----------
await go("/");
await mark(page.getByRole("heading", { name: "How Fieldwork works" }), "Read: the five steps");
await mark(page.getByRole("link", { name: "Start a new campaign" }), "Click to start a campaign");
await snap("j1-1-overview", "Overview with the getting-started guide");

await go("/campaigns/new");
await page.getByLabel("Client", { exact: true }).selectOption("new");
await page.getByLabel("Client name", { exact: true }).fill("Northwind Kombucha");
await page.getByLabel("Contact name", { exact: true }).fill("Maya Lindqvist");
await page.getByLabel("Contact email", { exact: true }).fill("maya@northwind.example");
await page.getByLabel("Campaign name", { exact: true }).fill("Winter Kombucha Sampling");
await page.getByLabel("Start date", { exact: true }).fill("2027-01-08");
await page.getByLabel("End date", { exact: true }).fill("2027-01-31");
await page.getByLabel("Client pays (CAD)", { exact: true }).fill("36000");
await page.getByLabel("Cost budget (CAD)", { exact: true }).fill("24000");
await page.getByLabel("Primary goal", { exact: true }).selectOption("samples");
await page.getByLabel("Planned events", { exact: true }).fill("30");
await mark(page.getByLabel("Client", { exact: true }), "Pick a client, or “+ New client”");
await mark(page.getByLabel("Primary goal", { exact: true }), "Sets the headline KPI");
await mark(page.getByRole("button", { name: "Create and add events" }), "Click");
await snap("j1-2-new-campaign", "One form creates the client and the campaign", { full: true });
await page.getByRole("button", { name: "Create and add events" }).click();
await dialog().getByRole("heading", { name: "Import events from CSV" }).waitFor();
await dialog().getByLabel("CSV file", { exact: true }).setInputFiles(CSV);
await dialog().getByText("ready to import").waitFor();
await mark(dialog().getByLabel("CSV file", { exact: true }), "Choose the events CSV");
await mark(dialog().getByText(/Split the campaign cost budget/), "Split budget evenly");
await mark(dialog().getByRole("button", { name: /Import 30 events/ }), "Click");
await snap("j1-3-import", "CSV import preview with even budget split");
await dialog().getByRole("button", { name: /Import 30 events/ }).click();
await page.locator(".toast").first().waitFor();
await page.waitForLoadState("networkidle");
const campaignId = Number(new URL(page.url()).pathname.split("/").pop());
await mark(page.locator(".workflow"), "Progress: step 1 done, next step shown");
await mark(page.getByRole("heading", { name: "Events (30)" }), "30 events, all Unscheduled");
await snap("j1-4-campaign-created", "Campaign page after import");

// ---------- 9.2 Book and confirm ----------
await mark(page.locator(".workflow-next").getByRole("button"), "Click: one action for every event");
await snap("j2-1-next-booking", "The Next action sends booking requests");
await page.locator(".workflow-next").getByRole("button").click();
await dialog().getByRole("heading", { name: "Send booking requests" }).waitFor();
await mark(dialog().getByRole("button", { name: /Send 30 requests/ }), "Click");
await snap("j2-2-booking-dialog", "Confirm sending 30 booking requests");
await dialog().getByRole("button", { name: /Send 30 requests/ }).click();
await page.locator(".toast").first().waitFor();
await page.waitForLoadState("networkidle");

type Email = { subject: string; html: string };
const emails = await get<Email[]>("/emails");
const ours = emails.filter((m) => m.subject.includes("Northwind"));
const tokenOf = (m: Email) => /respond\/([\w-]+)\?answer=confirm/.exec(m.html)![1];
await go("/settings");
await page.getByLabel("Search", { exact: true }).fill("Northwind");
await page.locator("table .link-button").first().click();
await dialog().locator(".email-preview").waitFor();
await mark(dialog().locator(".email-preview a", { hasText: "Confirm" }), "Location contact clicks Confirm or Decline");
await snap("j2-3-email", "The booking email each location contact receives (Settings → Email outbox)");
await page.keyboard.press("Escape");

const anon = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const confirmToken = tokenOf(ours[0]);
const declineToken = tokenOf(ours[1]);
await anon.goto(`${BASE}/respond/${confirmToken}?answer=confirm`);
await anon.getByRole("button", { name: "Confirm booking" }).waitFor();
/** Same annotation as mark(), for the separate browser a location contact would use. */
const markOn = async (p: Page, l: Locator, label: string) => {
  await l.scrollIntoViewIfNeeded();
  const box = await l.boundingBox();
  await p.evaluate(
    ({ box, label }) => {
      const f = document.createElement("div");
      f.className = "guide-mark";
      Object.assign(f.style, { position: "fixed", left: `${box!.x - 5}px`, top: `${box!.y - 5}px`, width: `${box!.width + 10}px`, height: `${box!.height + 10}px`, border: "3px solid #e5484d", borderRadius: "6px", zIndex: "99999", pointerEvents: "none" });
      const t = document.createElement("div");
      t.className = "guide-mark";
      t.textContent = label;
      Object.assign(t.style, { position: "fixed", left: `${box!.x - 5}px`, top: `${box!.y + box!.height + 9}px`, background: "#e5484d", color: "#fff", font: "600 13px system-ui", padding: "3px 8px", borderRadius: "4px", zIndex: "99999", whiteSpace: "nowrap", pointerEvents: "none" });
      document.body.append(f, t);
    },
    { box, label },
  );
};
await markOn(anon, anon.getByRole("button", { name: "Confirm booking" }), "No sign-in needed: one click confirms");
await anon.screenshot({ path: `${OUT}/j2-4-respond-confirm.jpg`, type: "jpeg", quality: 82 });
index.push({ file: "j2-4-respond-confirm.jpg", note: "Public confirm page" });
await anon.getByRole("button", { name: "Confirm booking" }).click();
await anon.getByText("You confirmed this booking").waitFor();
await anon.screenshot({ path: `${OUT}/j2-5-respond-confirmed.jpg`, type: "jpeg", quality: 82 });
index.push({ file: "j2-5-respond-confirmed.jpg", note: "After confirming" });

await anon.goto(`${BASE}/respond/${declineToken}?answer=decline`);
await anon.getByLabel("Reason (optional)", { exact: true }).fill("We have a store reset that week. Could you do the 20th?");
await markOn(anon, anon.getByRole("button", { name: "Decline booking" }), "Decline with an optional reason");
await anon.screenshot({ path: `${OUT}/j2-6-respond-decline.jpg`, type: "jpeg", quality: 82 });
index.push({ file: "j2-6-respond-decline.jpg", note: "Public decline page" });
await anon.getByRole("button", { name: "Decline booking" }).click();
await anon.getByText("You declined this booking").waitFor();
await anon.close();

await go("/");
await page.getByRole("button", { name: "Hide" }).click();
const declinedItem = page.locator(".list-link", { hasText: "Declined" }).filter({ hasText: "Northwind" }).first();
await mark(page.getByRole("heading", { name: /Needs attention/ }), "Read: what needs a decision");
await mark(declinedItem, "Declined, with the contact’s reason. Click to fix");
await snap("j2-7-attention", "Declined and unanswered requests surface on the Overview");
await declinedItem.click();
await dialog().getByRole("heading", { name: "Details" }).waitFor();
await page.waitForLoadState("networkidle");
await dialog().getByLabel("Date", { exact: true }).fill("2027-01-20");
await mark(dialog().locator("dl.kv").first(), "Status, contact and the decline reason");
await mark(dialog().getByLabel("Date", { exact: true }), "Pick a new date");
await mark(dialog().getByRole("button", { name: "Save details" }), "Saving sends a new request");
await snap("j2-8-reschedule", "Rescheduling a declined event from its side panel");
await dialog().getByRole("button", { name: "Save details" }).click();
await page.locator(".toast").first().waitFor();
await page.keyboard.press("Escape");

// ---------- 9.3 Staff events ----------
await go("/");
const noStaff = page.locator(".list-link", { hasText: "Confirmed, no staff" }).filter({ hasText: "Northwind" }).first();
await mark(noStaff, "Click: confirmed event with no staff");
await snap("j3-1-no-staff", "Overview lists confirmed events that still need staff");
await noStaff.click();
await dialog().getByRole("heading", { name: "Staff (0)" }).waitFor();
await page.waitForLoadState("networkidle");
await dialog().getByLabel("Assign staff", { exact: true }).selectOption({ index: 1 });
await dialog().getByLabel("Hours", { exact: true }).fill("5");
await mark(dialog().getByLabel("Assign staff", { exact: true }), "Choose a staff member (rate shown)");
await mark(dialog().getByRole("button", { name: "Assign" }), "Click");
await snap("j3-2-assign", "Assigning staff with scheduled hours");
await dialog().getByRole("button", { name: "Assign" }).click();
await dialog().getByRole("heading", { name: "Staff (1)" }).waitFor();
await page.waitForTimeout(500);
await mark(dialog().getByRole("heading", { name: "Cost" }).locator("xpath=../.."), "Labour cost is added to the event automatically");
await snap("j3-3-labour-cost", "Labour cost against the event budget");
await page.keyboard.press("Escape");

await go("/staff");
await mark(page.getByText(/Overlaps/).first(), "Double-booking warning");
await snap("j3-4-staff-page", "Staff page: roster, rates, upcoming shifts and conflicts", { full: true });

// ---------- 9.4 Inventory and close-out ----------
await go(`/campaigns/${campaignId}?tab=inventory`);
await page.getByLabel("New item", { exact: true }).fill("Kombucha cans");
await page.getByRole("button", { name: "Add item" }).click();
await page.getByRole("heading", { name: "Quantity sent per event" }).waitFor();
const sent = page.getByRole("spinbutton", { name: /Kombucha cans sent to/ });
for (let i = 0; i < 4; i++) await sent.nth(i).fill(String(96 + i * 12));
await mark(page.getByLabel("New item", { exact: true }), "Define items once per campaign");
await mark(sent.first(), "Quantity sent, before each event");
await mark(page.getByRole("button", { name: "Save quantities" }), "Click");
await snap("j4-1-inventory", "Inventory tab: what goes out to each event");
await page.getByRole("button", { name: "Save quantities" }).click();
await page.locator(".toast").first().waitFor();

await go("/");
const waiting = page.locator(".list-link", { hasText: "waiting for results" });
await mark(waiting, "Click: events whose date has passed");
await snap("j4-2-needs-results", "Events move to “Needs results” automatically after they end");
await waiting.click();
await page.setViewportSize({ width: 2200, height: 760 });
await page.getByRole("heading", { name: "Close out events" }).waitFor();
await page.waitForLoadState("networkidle");
const grid = page.locator("table.table-sticky").first();
const row = grid.locator("tbody tr").first();
await row.locator('input[data-col="travel"]').fill("45");
await row.locator('input[data-col="materials"]').fill("80");
const leftInputs = row.locator('input[data-col^="i"]');
for (let i = 0; i < (await leftInputs.count()); i++) await leftInputs.nth(i).fill("10");
await row.locator('input[data-col="interactions"]').fill("310");
await row.locator('input[data-col="samples"]').fill("260");
await row.locator('input[data-col="leads"]').fill("12");
await row.locator('input[data-col="notes"]').fill("Steady traffic after 2pm");
await mark(row.locator("td").nth(1), "Actual hours (blank = as scheduled)");
await mark(row.locator('input[data-col="travel"]'), "Expenses by category");
await mark(row.getByRole("button", { name: "Save" }), "Enter or click to save the row");
await snap("j4-3-closeout", "Close-out grid: one row per event, keyboard friendly");
await row.getByRole("button", { name: "Save" }).click();
await page.getByText("Saved").first().waitFor();
await mark(page.getByText("Saved").first(), "Row saved, event is Complete");
await snap("j4-4-closeout-saved", "Saved rows stay in place so you keep your position");
await page.setViewportSize({ width: 1280, height: 800 });

// ---------- 9.5 Monitor a campaign ----------
await go("/campaigns/1");
await mark(page.locator(".stats"), "Completion, confirmation rate, budget used, headline KPI, margin");
await snap("j5-1-campaign-kpis", "Campaign header and KPI strip");
await go("/campaigns/1?tab=budget");
await mark(page.getByRole("heading", { name: "Cost by category" }), "Highest cost categories first");
await mark(page.getByRole("heading", { name: /Events over budget/ }), "Events over budget");
await snap("j5-2-budget", "Budget tab", { full: true });
await go("/campaigns/1?tab=performance");
await mark(page.getByRole("heading", { name: "By location" }), "Locations ranked best to worst");
await snap("j5-3-performance", "Performance tab", { full: true });

// ---------- 9.6 Client report ----------
await go("/campaigns/1");
await mark(page.getByRole("button", { name: "Generate report" }), "Click");
await snap("j6-1-generate", "Generate report from the campaign header");
await go("/campaigns/1?tab=report");
await mark(page.getByRole("button", { name: "Export PDF" }), "Save as PDF to send to the client");
await mark(page.getByRole("link", { name: /Export event data/ }), "Event-level CSV");
await snap("j6-2-report", "Report preview");
await page.emulateMedia({ media: "print" });
await page.screenshot({ path: `${OUT}/j6-3-report-print.jpg`, type: "jpeg", quality: 82, fullPage: true });
index.push({ file: "j6-3-report-print.jpg", note: "What prints: the client report only" });
await page.emulateMedia({ media: "screen" });

// ---------- 9.7 Review profitability ----------
await go("/");
await mark(page.getByRole("heading", { name: "Campaigns", exact: true }).locator("xpath=../.."), "Lowest margin first");
await snap("j7-1-campaigns-table", "Overview campaigns table");
await page.getByRole("heading", { name: "Profit margin by client" }).scrollIntoViewIfNeeded();
await mark(page.locator(".chart"), "Margin by client");
await snap("j7-2-margin-chart", "Profit margin by client");
await go("/campaigns/2?tab=budget");
await mark(page.locator(".stats").first(), "Where the cost went");
await snap("j7-3-low-margin", "Low-margin campaign, budget tab");

// ---------- P1 and supporting screens ----------
await go("/campaigns");
await page.getByLabel("Compare Campus Snack Tour", { exact: true }).check();
await page.getByLabel("Compare Fall Retail Sampling", { exact: true }).check();
await mark(page.getByRole("button", { name: /Compare/ }), "Select two or more, then Compare");
await mark(page.getByLabel("Client", { exact: true }), "Client filter");
await snap("p1-1-campaigns", "Campaigns list with client filter and compare");
await page.getByRole("button", { name: /Compare/ }).click();
await page.getByRole("heading", { name: "Compare campaigns" }).waitFor();
await snap("p1-2-compare", "Side-by-side campaign comparison", { full: true });

await go("/campaigns/1");
await page.getByRole("button", { name: "Duplicate" }).click();
await dialog().getByLabel("New start date", { exact: true }).fill("2027-04-05");
await mark(dialog().getByLabel("New start date", { exact: true }), "Every event shifts by the same number of days");
await snap("p1-3-duplicate", "Duplicate a campaign");
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "Ask a question" }).click();
await dialog().getByRole("heading", { name: "Ask a question" }).waitFor();
await mark(dialog().locator(".notice, .stack-sm").first(), "Plain-English questions, read-only");
await snap("p1-4-ask", "AI question panel (turned on with an Anthropic API key)");
await page.keyboard.press("Escape");

await go("/events");
await mark(page.getByLabel("Status", { exact: true }), "Filter by status, client, campaign, location and dates");
await snap("s-1-events", "Events page: every event across campaigns");
await go("/locations/1");
await snap("s-2-location", "Location page: contact, upcoming and past events, results", { full: true });
await go("/settings");
await mark(page.getByRole("button", { name: "Reset demo data" }), "Shared demo: reset for everyone");
await mark(page.getByLabel("Logo", { exact: true }), "Agency logo for reports");
await snap("s-3-settings", "Settings: demo reset, agency details, logo, email outbox");

writeFileSync(`${OUT}/index.json`, JSON.stringify({ campaignId, index }, null, 2));
await browser.close();
