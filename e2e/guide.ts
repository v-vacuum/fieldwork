/**
 * Captures annotated screenshots for the user-journey guide. Run against a freshly seeded
 * server: `pnpm seed && npx tsx e2e/guide.ts <outdir>`. Red boxes mark only what a reader would miss or
 * misread without help, never a button or heading whose label already says what it does.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { type Locator, type Page, chromium } from "playwright-core";
import type { Theme } from "../src/theme.ts";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "guide";
const CSV = path.resolve(import.meta.dirname, "../public/events-template.csv");
const VIEWPORT = { width: 1280, height: 800 };
const THEME_KEY = "fieldwork-theme";
/** Long enough for popups and dialogs to finish their enter animation. */
const SETTLE_MS = 400;
const JPEG = { type: "jpeg", quality: 82 } as const;
const HIDE_TOASTS = "[data-sonner-toaster] { visibility: hidden !important; }";

const browser = await chromium.launch({ channel: "chrome" });

async function newPage(theme: Theme) {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await ctx.addInitScript(([key, value]) => localStorage.setItem(key, value), [THEME_KEY, theme] as const);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  return p;
}

const page = await newPage("light");
const index: { file: string; note: string; marks: string[] }[] = [];

type Placement = "above" | "below" | "right";
/** "text" frames just the target's text, for table cells and blocks much wider than what they say. */
type Fit = "box" | "text";
const pending: { target: Locator; label: string; place: Placement; fit: Fit }[] = [];

/** Queues an annotation; snap() draws them all after the page has stopped scrolling. */
function mark(target: Locator, label: string, place: Placement = "above", fit: Fit = "box") {
  pending.push({ target, label, place, fit });
}

const textBox = (el: Element) => {
  const range = document.createRange();
  range.selectNodeContents(el);
  const { x, y, width, height } = range.getBoundingClientRect();
  return { x, y, width, height };
};

/** Draws a red frame and label in document coordinates, so full-page shots line up too. */
async function drawMark(p: Page, target: Locator, label: string, place: Placement, fit: Fit) {
  const box = fit === "text" ? await target.evaluate(textBox) : await target.boundingBox();
  if (!box) throw new Error(`No box for ${label}`);
  await p.evaluate(
    ({ box, label, place }) => {
      const x = box.x + window.scrollX;
      const y = box.y + window.scrollY;
      const frame = document.createElement("div");
      frame.className = "guide-mark";
      Object.assign(frame.style, {
        position: "absolute",
        left: `${x - 5}px`,
        top: `${y - 5}px`,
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
      const above = place === "above" && box.y > 34;
      Object.assign(tag.style, {
        position: "absolute",
        top: place === "right" ? `${y + box.height / 2 - 11}px` : above ? `${y - 32}px` : `${y + box.height + 9}px`,
        background: "#e5484d",
        color: "#fff",
        font: "600 13px system-ui, sans-serif",
        padding: "3px 8px",
        borderRadius: "4px",
        pointerEvents: "none",
        zIndex: "2147483647",
        whiteSpace: "nowrap",
      });
      document.body.append(frame, tag);
      // Wide boxes are usually fields, so their tag goes on the right, clear of the field's label.
      const width = document.documentElement.clientWidth;
      const left =
        place === "right" ? x + box.width + 12 : box.width > tag.offsetWidth ? x + box.width + 5 - tag.offsetWidth : x - 5;
      tag.style.left = `${Math.max(4, Math.min(left, width - 4 - tag.offsetWidth))}px`;
    },
    { box, label, place },
  );
}

async function shoot(p: Page, file: string, note: string, opts: { full?: boolean } = {}) {
  if (opts.full) await p.evaluate(() => window.scrollTo(0, 0));
  else for (const { target } of pending) await target.scrollIntoViewIfNeeded();
  await p.waitForTimeout(SETTLE_MS);
  const marks = pending.splice(0);
  for (const { target, label, place, fit } of marks) await drawMark(p, target, label, place, fit);
  // Toasts from the previous step would cover whatever sits in the bottom-right corner.
  await p.screenshot({ path: `${OUT}/${file}.jpg`, ...JPEG, fullPage: opts.full ?? false, style: HIDE_TOASTS });
  index.push({ file: `${file}.jpg`, note, marks: marks.map((m) => m.label) });
  console.log("shot", file);
  await p.evaluate(() => document.querySelectorAll(".guide-mark").forEach((n) => n.remove()));
}

const snap = (file: string, note: string, opts?: { full?: boolean }) => shoot(page, file, note, opts);

const go = async (p: string, on: Page = page) => {
  await on.goto(`${BASE}${p}`);
  await on.waitForLoadState("networkidle");
};
const dialog = () => page.getByRole("dialog");
const awaitToast = () => page.locator("[data-sonner-toast]").first().waitFor();
const get = async <T>(p: string) => (await (await page.request.get(`${BASE}/api${p}`)).json()) as T;
const pick = async (combobox: Locator, option: string | RegExp) => {
  await combobox.click();
  await page.getByRole("option", { name: option }).first().click();
};
const tile = (name: string) => page.getByRole("region", { name: new RegExp(`^${name}`) });

// ---------- 9.1 Set up a campaign ----------
await go("/");
mark(tile("Needs attention").getByRole("heading").first(), "The tile scrolls: more groups below", "right");
await snap("j1-1-overview", "The Overview is a grid of tiles: Needs attention, Next 7 days, four agency figures, Campaigns and Margin by client.");

await go("/campaigns/new");
await page.getByLabel("Name", { exact: true }).fill("Winter Kombucha Sampling");
await pick(page.getByRole("combobox", { name: "Client" }), "New client");
await page.getByLabel("Client name", { exact: true }).fill("Northwind Kombucha");
await page.getByLabel("Contact name", { exact: true }).fill("Maya Lindqvist");
await page.getByLabel("Contact email", { exact: true }).fill("maya@northwind.example");
await page.getByLabel("Start date", { exact: true }).fill("2027-01-08");
await page.keyboard.press("Tab");
await page.getByLabel("End date", { exact: true }).fill("2027-01-31");
await page.keyboard.press("Tab");
await page.getByLabel("Planned events", { exact: true }).fill("30");
await pick(page.getByRole("combobox", { name: "Primary goal" }), /^Samples/);
await page.getByLabel("Client pays (CAD)", { exact: true }).fill("36000");
await page.getByLabel("Cost budget (CAD)", { exact: true }).fill("24000");
mark(page.getByRole("combobox", { name: "Primary goal" }), "Decides the campaign’s headline KPI");
mark(page.locator(".camp-form-margin"), "Recalculates as you type", "right", "text");
await snap("j1-2-new-campaign", "The New campaign form creates the client inline and groups the campaign, schedule, targets and money.", {
  full: true,
});
await page.getByRole("button", { name: "Create and add events" }).click();
await dialog().getByRole("heading", { name: "Import events from CSV" }).waitFor();
await dialog().getByLabel("CSV file", { exact: true }).setInputFiles(CSV);
await dialog().getByText("ready to import").waitFor();
mark(dialog().getByText(/A row matching an existing store/), "Overwrites a known store’s contact", "below");
await snap("j1-3-import", "Creating the campaign opens the CSV import, which previews the rows and can split the cost budget across them.");
await dialog().getByRole("button", { name: /Import 30 events/ }).click();
await awaitToast();
await page.waitForLoadState("networkidle");
const campaignId = Number(new URL(page.url()).pathname.split("/").pop());
const nextAction = page.locator(".camp-lead-actions").getByRole("button").first();
mark(page.getByText("Draft", { exact: true }).first(), "Turns Active once requests go out", "below");
await snap("j1-4-campaign-created", "After the import, the campaign page shows a Next card and a five-step progress strip with Add events done.");

// ---------- 9.2 Book and confirm ----------
await snap("j2-1-next-booking", "The Next card’s button sends a booking request for every unscheduled event at once.");
await nextAction.click();
await dialog().getByRole("heading", { name: "Send booking requests" }).waitFor();
await snap("j2-2-booking-dialog", "A confirmation dialog lists the 30 stores and dates before the requests go out.");
// The import's toast can still be up here, so wait for the requests themselves rather than a toast.
const requestsSent = page.waitForResponse((r) => r.url().endsWith("/booking-requests") && r.ok());
await dialog().getByRole("button", { name: /Send 30 requests/ }).click();
await requestsSent;
await page.waitForLoadState("networkidle");

type Email = { subject: string; html: string };
const emails = await get<Email[]>("/emails");
const ours = emails.filter((m) => m.subject.includes("Northwind"));
const tokenOf = (m: Email) => /respond\/([\w-]+)\?answer=confirm/.exec(m.html)![1];
await go("/settings");
await page.getByRole("searchbox", { name: "Search emails" }).fill("Northwind");
await page.getByRole("region", { name: "Emails" }).getByRole("button", { name: /Northwind/ }).first().click();
await dialog().locator(".email-preview").waitFor();
mark(dialog().locator(".email-preview").getByText(/calendar invite is attached/), "Comes with an .ics invite", "right");
await snap("j2-3-email", "This is the booking email a store contact receives, opened from the Settings email outbox.");
await page.keyboard.press("Escape");

const anon = await newPage("light");
const confirmToken = tokenOf(ours[0]);
const declineToken = tokenOf(ours[1]);
await go(`/respond/${confirmToken}?answer=confirm`, anon);
await anon.getByRole("button", { name: "Confirm booking" }).waitFor();
await shoot(anon, "j2-4-respond-confirm", "The email link opens a public page with the booking details and a Confirm booking button.");
await anon.getByRole("button", { name: "Confirm booking" }).click();
await anon.getByText("You confirmed this booking").waitFor();
await shoot(anon, "j2-5-respond-confirmed", "After confirming, the page thanks the contact and still lets them change their answer.");

await go(`/respond/${declineToken}?answer=decline`, anon);
await anon.getByLabel("Reason (optional)", { exact: true }).fill("We have a store reset that week. Could you do the 20th?");
mark(anon.getByLabel("Reason (optional)", { exact: true }), "Shown to the agency word for word", "right");
await shoot(anon, "j2-6-respond-decline", "The decline link opens the same page with an optional reason box.");
await anon.getByRole("button", { name: "Decline booking" }).click();
await anon.getByText("You declined this booking").waitFor();
await anon.context().close();

await go("/");
const attention = tile("Needs attention");
const declinedItem = attention.getByRole("link").filter({ hasText: "Could you do the 20th" }).first();
mark(declinedItem.getByText(/Could you do the 20th/), "The store’s decline reason", "below");
await snap("j2-7-attention", "Needs attention groups declined and unanswered requests, each with its next action.");
await declinedItem.click();
const panel = dialog();
await panel.locator(".panel-next").waitFor();
await page.waitForLoadState("networkidle");
await panel.getByLabel("Date", { exact: true }).fill("2027-01-20");
await page.keyboard.press("Tab");
mark(panel.getByText(/Saving emails the store/), "Saving re-sends the booking request");
await snap("j2-8-reschedule", "The declined event’s side panel shows who declined and why, above the date, store and budget fields.");
await panel.getByRole("button", { name: "Save and send request" }).click();
await awaitToast();
await page.keyboard.press("Escape");

// ---------- 9.3 Staff events ----------
await go("/");
const noStaffGroup = page.getByRole("region", { name: /^Confirmed, no staff/ });
const noStaff = noStaffGroup.getByRole("link").filter({ hasText: "Winter Kombucha" }).first();
await noStaffGroup.waitFor();
if (!(await noStaff.isVisible())) await attention.getByRole("button", { name: /^Assign staff/ }).click();
await noStaff.scrollIntoViewIfNeeded();
await snap("j3-1-no-staff", "Needs attention also lists confirmed events that still have no staff.");
await noStaff.click();
await panel.getByRole("heading", { name: "No one is assigned" }).waitFor();
await page.waitForLoadState("networkidle");
const staffPicker = panel.getByRole("combobox", { name: "Assign staff" });
await staffPicker.click();
const firstStaff = page.getByRole("option").first();
await firstStaff.waitFor();
mark(page.getByRole("option").last().getByText(/\/h/), "Rate, plus “already booked then” on a clash", "below");
await snap("j3-2-assign", "The confirmed event’s side panel opens its Staff section with a staff picker and scheduled hours.");
await firstStaff.click();
await panel.getByLabel("Hours", { exact: true }).fill("5");
await panel.getByRole("button", { name: "Assign", exact: true }).click();
await panel.getByText("Confirmed and staffed").waitFor();
await page.waitForLoadState("networkidle");
const costFact = panel.locator(".panel-fact").filter({ has: page.locator("dt", { hasText: "Cost" }) });
mark(costFact, "Now includes labour: 5 h × $24");
await snap("j3-3-labour-cost", "With staff assigned, the next step reads “Confirmed and staffed” and the event’s cost includes the labour.");

const addToCalendar = panel.getByRole("button", { name: "Add to calendar" });
await addToCalendar.click();
const calendarMenu = page.getByRole("menu");
await calendarMenu.waitFor();
await snap("n-4-add-to-calendar", "Confirmed events have an Add to calendar menu with Google Calendar, Google Calendar with Meet, Outlook.com and .ics.");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

await go("/staff");
await snap("j3-4-staff-page", "The Staff page lists the team with rates, then every upcoming shift with overlaps flagged.", { full: true });

// ---------- 9.4 Inventory and close-out ----------
await go(`/campaigns/${campaignId}?tab=inventory`);
await page.getByLabel("New item", { exact: true }).fill("Kombucha cans");
await page.getByRole("button", { name: "Add item" }).click();
await page.getByRole("heading", { name: "Quantity sent per event" }).waitFor();
const sent = page.getByRole("textbox", { name: /Kombucha cans sent to/ });
for (let i = 0; i < 4; i++) await sent.nth(i).fill(String(96 + i * 12));
mark(page.getByRole("form", { name: "Quick fill inventory" }), "Sets one quantity on every event");
await snap("j4-1-inventory", "The Inventory tab defines the campaign’s items and records how many go out to each event.");
await page.getByRole("button", { name: "Save quantities" }).click();
await awaitToast();

await go("/");
const waiting = attention.getByRole("link", { name: /waiting for results/ });
mark(waiting, "Past events land here on their own", "below");
await snap("j4-2-needs-results", "Needs attention links to events whose date has passed and still need results.");
await waiting.click();
await page.getByRole("heading", { name: "Close out", exact: true }).waitFor();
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
// The last row has nothing under it, so its labels cover no other cell.
const lastRow = grid.locator("tbody tr").last();
mark(lastRow.locator("td").nth(1).locator("input").first(), "Blank = planned hours", "below");
mark(lastRow.getByText(/^of \d+$/).first(), "Stock that was sent", "below");
await snap("j4-3-closeout", "The Close out page is a grid with one row per past event for hours, expenses, inventory left, results and notes.");
await row.getByRole("button", { name: "Save" }).click();
await row.getByText("Saved").waitFor();
await row.getByText("Saved").scrollIntoViewIfNeeded();
mark(row.getByText("Saved"), "The event is now Complete");
await snap("j4-4-closeout-saved", "A saved row stays in place, greyed out and marked Saved, so you keep your position in the grid.");

// ---------- 9.5 Monitor a campaign ----------
await go("/campaigns/1");
mark(page.getByText(/vs \d+% planned/).locator(".."), "Counts only the costs so far", "below", "text");
await snap("j5-1-campaign-kpis", "The campaign header shows status, client, dates and goal above a strip of five KPIs.");
await go("/campaigns/1?tab=budget");
const costTable = page.getByRole("table").filter({ hasText: "Share of cost" });
mark(costTable.getByRole("columnheader", { name: "Share of budget" }), "Of the $25,000 budget", "above", "text");
mark(costTable.getByRole("columnheader", { name: "Share of cost" }), "Of the $8,843 spent", "right", "text");
await snap("j5-2-budget", "The Budget tab shows what is left to spend, the labour share, cost by category and events over budget.", { full: true });
await go("/campaigns/1?tab=performance");
mark(page.getByRole("columnheader", { name: "Cost per sample" }), "Ranked by this: the goal’s KPI");
await snap("j5-3-performance", "The Performance tab totals the results and ranks every store.", { full: true });

// ---------- 9.6 Client report ----------
await go("/campaigns/1");
await snap("j6-1-generate", "The Report link in the campaign header, or the Report tab, opens the client report.");
await go("/campaigns/1?tab=report");
await snap("j6-2-report", "The Report tab previews a client-safe report, with fees, margin and staff rates hidden, and exports it as PDF or CSV.");
await page.emulateMedia({ media: "print" });
await page.screenshot({ path: `${OUT}/j6-3-report-print.jpg`, ...JPEG, fullPage: true });
index.push({ file: "j6-3-report-print.jpg", note: "Export PDF prints only the client report, without the app’s navigation or controls.", marks: [] });
await page.emulateMedia({ media: "screen" });

// ---------- 9.7 Review profitability ----------
await go("/");
const newCampaignRow = tile("Campaigns").getByRole("link").filter({ hasText: "Winter Kombucha" });
mark(newCampaignRow, "100% = no costs yet", "below");
await snap("j7-1-campaigns-table", "The Overview’s Campaigns tile lists each campaign with its status, events done, budget used and margin.", {
  full: true,
});
mark(tile("Margin by client").getByText(/^\$[\d,]+ of \$[\d,]+$/).last(), "Margin in dollars, of what the client pays", "below");
await snap("j7-2-margin-chart", "The Margin by client tile charts each client’s margin, lowest first.", { full: true });
await go("/campaigns/2?tab=budget");
await snap("j7-3-low-margin", "A low-margin campaign’s Budget tab shows it over its cost budget and which categories the money went to.");

// ---------- P1 and supporting screens ----------
await go("/campaigns");
await page.getByRole("checkbox", { name: "Select Campus Snack Tour" }).check();
await page.getByRole("checkbox", { name: "Select Fall Retail Sampling" }).check();
const compare = page.getByRole("button", { name: /^Compare/ });
mark(page.getByRole("button", { name: "Filters" }), "Client, status and date filters", "right");
await snap("p1-1-campaigns", "The Campaigns list has search and filters, and ticking rows opens a selection bar with Compare.");
await compare.click();
await page.getByRole("heading", { name: "Compare campaigns" }).waitFor();
await page.waitForLoadState("networkidle");
mark(page.getByRole("row", { name: /^Primary goal/ }), "Different goals: compare each on its own KPI", "below");
await snap("p1-2-compare", "Compare campaigns lines up the selected campaigns side by side: progress, money, results and unit cost.", { full: true });

await go("/campaigns/1");
await page.getByRole("button", { name: "Campaign actions" }).click();
await page.getByRole("menuitem", { name: "Duplicate campaign" }).click();
await dialog().getByLabel("New start date", { exact: true }).fill("2027-04-05");
await page.keyboard.press("Tab");
mark(dialog().getByText(/^Events move \d+ days later$/), "Every event shifts by this gap", "right");
await snap("p1-3-duplicate", "Duplicate campaign, in the campaign’s ⋯ menu, copies the events into a new draft from a new start date.");
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "Ask a question" }).click();
await dialog().getByRole("heading", { name: "Ask a question" }).waitFor();
await page.waitForLoadState("networkidle");
await snap("p1-4-ask", "The Ask a question panel answers from campaign data, and stays off until an Anthropic API key is added.");
await page.keyboard.press("Escape");

await go("/events");
await page.getByRole("heading", { name: "Calendar", exact: true }).waitFor();
await page.getByRole("group", { name: "View" }).getByRole("button", { name: "List" }).click();
mark(page.getByRole("link", { name: /^Close out/ }), "The close-out grid lives here", "below");
await snap("s-1-events", "The Calendar’s List view, which replaced the Events page, shows every event across campaigns.");

await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Month" }).click();
mark(page.locator('.cal-event[data-status="complete"]').filter({ hasText: "Holiday" }).last().locator("svg"), "✓✓ = complete", "right");
mark(page.getByRole("group", { name: "Campaigns" }), "Click a campaign to hide it");
await snap("n-1-calendar-month", "In the Calendar month view, each chip shows the time, campaign, store and a status icon in its status colour.");
await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Week" }).click();
await page.getByRole("button", { name: "Next week" }).click();
await page.waitForLoadState("networkidle");
mark(page.locator('.cal-event[data-standing="open"]').first(), "Dashed = not requested yet", "below");
mark(page.locator('.cal-event[data-standing="off"]').first(), "Struck through = declined", "below");
await snap("n-2-calendar-week", "The Calendar week view lays events out by day and time, so overlaps and gaps stand out.");

await go("/stores");
await page.getByRole("region", { name: "Map of stores" }).waitFor();
await page.waitForTimeout(2000);
mark(page.getByRole("group", { name: "Show only" }), "A filter toggle, not a label", "right");
mark(page.getByRole("button", { name: /approximate spot/ }).first(), "Dotted = approximate location");
await snap("n-3-stores-map", "Stores, which replaced Locations, lists every store and its next event beside a map of pins and clusters.");
await go("/stores/1");
await page.waitForTimeout(2000);
mark(page.getByText("/interaction").first(), "Unit follows each campaign’s goal", "below");
await snap("s-2-location", "A store page shows the address, contact, a small map, totals, and upcoming and past events.", { full: true });

// Reminders go out on a timer, so run the jobs now rather than hope one has fired since the reset.
await page.request.get(`${BASE}/api/cron/jobs`);
await go("/settings");
// The outbox lists every email, so a search keeps the full-page shot to a readable length.
await page.getByRole("searchbox", { name: "Search emails" }).fill("Reminder");
await page.waitForFunction(() => {
  const rows = [...document.querySelectorAll("main table tbody tr")];
  return rows.length > 0 && rows.every((r) => r.textContent?.includes("Reminder"));
});
mark(page.getByText("Not sent (demo)").first(), "Demo mode never sends email");
mark(page.getByRole("button", { name: "Reset demo data" }), "Resets it for everyone using the demo");
await snap("s-3-settings", "Settings holds the agency details and logo, the email outbox and a demo reset.", { full: true });

const dark = await newPage("dark");
await go("/", dark);
await shoot(dark, "n-5-dark-overview", "This is the Overview in the dark theme, picked from the Appearance switch at the bottom of the sidebar.");
await dark.context().close();

writeFileSync(`${OUT}/index.json`, JSON.stringify({ campaignId, index }, null, 2));
await browser.close();
