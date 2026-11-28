/**
 * Captures annotated screenshots for the user-journey guide. Run against a freshly seeded
 * server: `pnpm seed && npx tsx e2e/guide.ts <outdir>`. Red boxes mark what to click or read.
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
const index: { file: string; note: string }[] = [];

type Placement = "above" | "below" | "right";
const pending: { target: Locator; label: string; place: Placement }[] = [];

/** Queues an annotation; snap() draws them all after the page has stopped scrolling. */
function mark(target: Locator, label: string, place: Placement = "above") {
  pending.push({ target, label, place });
}

/** Draws a red frame and label in document coordinates, so full-page shots line up too. */
async function drawMark(p: Page, target: Locator, label: string, place: Placement) {
  const box = await target.boundingBox();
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
  for (const { target, label, place } of pending.splice(0)) await drawMark(p, target, label, place);
  // Toasts from the previous step would cover whatever sits in the bottom-right corner.
  await p.screenshot({ path: `${OUT}/${file}.jpg`, ...JPEG, fullPage: opts.full ?? false, style: HIDE_TOASTS });
  index.push({ file: `${file}.jpg`, note });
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
mark(tile("Needs attention").getByRole("heading").first(), "Read: what needs you today");
mark(page.getByRole("link", { name: "New campaign" }), "Click to start a campaign");
await snap(
  "j1-1-overview",
  "The Overview is a bento of tiles (Needs attention, Next 7 days, KPI figures, Campaigns, Margin by client) with New campaign at the top right; the old “How Fieldwork works” card is gone.",
);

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
mark(page.getByRole("combobox", { name: "Client" }), "Pick a client, or “New client”");
mark(page.getByRole("combobox", { name: "Primary goal" }), "Sets the headline KPI");
mark(page.getByRole("button", { name: "Create and add events" }), "Click");
await snap(
  "j1-2-new-campaign",
  "The New campaign form groups Campaign, Schedule, Targets and Money cards; picking “New client” in the Client combobox opens inline client fields, and dates use a date picker.",
  { full: true },
);
await page.getByRole("button", { name: "Create and add events" }).click();
await dialog().getByRole("heading", { name: "Import events from CSV" }).waitFor();
await dialog().getByLabel("CSV file", { exact: true }).setInputFiles(CSV);
await dialog().getByText("ready to import").waitFor();
mark(dialog().getByLabel("CSV file", { exact: true }), "Choose the events CSV");
mark(dialog().getByText(/Split the campaign cost budget/), "Split budget evenly");
mark(dialog().getByRole("button", { name: /Import 30 events/ }), "Click");
await snap(
  "j1-3-import",
  "Creating the campaign opens the CSV import dialog, which previews the rows and can split the cost budget evenly across them.",
);
await dialog().getByRole("button", { name: /Import 30 events/ }).click();
await awaitToast();
await page.waitForLoadState("networkidle");
const campaignId = Number(new URL(page.url()).pathname.split("/").pop());
const nextCard = page.locator(".camp-next");
const nextAction = page.locator(".camp-lead-actions").getByRole("button").first();
mark(nextCard.locator(".camp-lead-text"), "Next: the one thing to do now");
mark(page.getByRole("navigation", { name: "Campaign workflow steps" }), "Progress: Add events done");
mark(page.getByRole("tab", { name: "Events (30)" }), "30 events, all unscheduled");
await snap(
  "j1-4-campaign-created",
  "After the import, the campaign page leads with a “Next” card for the one thing to do now, above a five-step progress strip with Add events done.",
);

// ---------- 9.2 Book and confirm ----------
mark(nextAction, "Click: requests for every event");
await snap("j2-1-next-booking", "The Next card’s button sends booking requests to every unscheduled event in one go.");
await nextAction.click();
await dialog().getByRole("heading", { name: "Send booking requests" }).waitFor();
mark(dialog().getByRole("button", { name: /Send 30 requests/ }), "Click");
await snap("j2-2-booking-dialog", "A confirmation dialog lists the 30 stores and dates before the requests go out.");
await dialog().getByRole("button", { name: /Send 30 requests/ }).click();
await awaitToast();
await page.waitForLoadState("networkidle");

type Email = { subject: string; html: string };
const emails = await get<Email[]>("/emails");
const ours = emails.filter((m) => m.subject.includes("Northwind"));
const tokenOf = (m: Email) => /respond\/([\w-]+)\?answer=confirm/.exec(m.html)![1];
await go("/settings");
await page.getByRole("searchbox", { name: "Search emails" }).fill("Northwind");
await page.getByRole("region", { name: "Emails" }).getByRole("button", { name: /Northwind/ }).first().click();
await dialog().locator(".email-preview").waitFor();
mark(dialog().locator(".email-preview a", { hasText: "Confirm" }), "Store contact clicks Confirm or Decline", "below");
await snap("j2-3-email", "The booking email each store contact receives, opened from Settings → Email outbox (demo mode doesn’t send it).");
await page.keyboard.press("Escape");

const anon = await newPage("light");
const confirmToken = tokenOf(ours[0]);
const declineToken = tokenOf(ours[1]);
await go(`/respond/${confirmToken}?answer=confirm`, anon);
await anon.getByRole("button", { name: "Confirm booking" }).waitFor();
mark(anon.getByRole("button", { name: "Confirm booking" }), "No sign-in: one click confirms", "below");
await shoot(anon, "j2-4-respond-confirm", "The public page a store contact lands on from the email, with the date, time and store and a Confirm booking button.");
await anon.getByRole("button", { name: "Confirm booking" }).click();
await anon.getByText("You confirmed this booking").waitFor();
mark(anon.getByText("You confirmed this booking"), "Answer saved; can change it later", "below");
await shoot(anon, "j2-5-respond-confirmed", "After confirming, the page thanks the contact and still lets them change their answer.");

await go(`/respond/${declineToken}?answer=decline`, anon);
await anon.getByLabel("Reason (optional)", { exact: true }).fill("We have a store reset that week. Could you do the 20th?");
mark(anon.getByRole("button", { name: "Decline booking" }), "Decline with an optional reason", "below");
await shoot(anon, "j2-6-respond-decline", "The decline link opens the same page with an optional reason box and a Decline booking button.");
await anon.getByRole("button", { name: "Decline booking" }).click();
await anon.getByText("You declined this booking").waitFor();
await anon.context().close();

await go("/");
const attention = tile("Needs attention");
const declinedItem = attention.getByRole("link").filter({ hasText: "Could you do the 20th" }).first();
mark(attention.getByRole("heading").first(), "Read: what needs a decision");
mark(declinedItem, "Declined, with the reason. Click Rebook", "below");
await snap("j2-7-attention", "The Overview’s Needs attention tile groups declined and unanswered requests, showing the store’s decline reason and a Rebook action.");
await declinedItem.click();
const panel = dialog();
await panel.locator(".panel-next").waitFor();
await page.waitForLoadState("networkidle");
await panel.getByLabel("Date", { exact: true }).fill("2027-01-20");
await page.keyboard.press("Tab");
mark(panel.locator(".panel-next"), "Next step: declined, with the reason");
mark(panel.getByLabel("Date", { exact: true }), "Pick a new date");
mark(panel.getByRole("button", { name: "Save and send request" }), "Saves and sends a new request");
await snap(
  "j2-8-reschedule",
  "The event side panel opens on a “Declined by …” next-step card with a Reschedule button, and the Date, store and budget section open below it; saving a new date sends a fresh request.",
);
await panel.getByRole("button", { name: "Save and send request" }).click();
await awaitToast();
await page.keyboard.press("Escape");

// ---------- 9.3 Staff events ----------
await go("/");
const noStaffGroup = page.getByRole("region", { name: /^Confirmed, no staff/ });
const noStaff = noStaffGroup.getByRole("link").filter({ hasText: "Winter Kombucha" }).first();
await noStaffGroup.waitFor();
if (!(await noStaff.isVisible())) await attention.getByRole("button", { name: /^Assign staff/ }).click();
mark(noStaff, "Click: confirmed, no staff yet", "below");
await snap("j3-1-no-staff", "Needs attention also lists confirmed events that still have no staff, each with an Assign staff action.");
await noStaff.click();
await panel.getByRole("heading", { name: "No one is assigned" }).waitFor();
await page.waitForLoadState("networkidle");
await pick(panel.getByRole("combobox", { name: "Assign staff" }), /./);
await panel.getByLabel("Hours", { exact: true }).fill("5");
// Picking someone scrolls the panel, which hides the next-step card under the panel header.
await panel.locator(".panel-next").evaluate((el) => {
  let box = el.parentElement;
  while (box && box.scrollHeight <= box.clientHeight) box = box.parentElement;
  box?.scrollTo(0, 0);
});
mark(panel.locator(".panel-next").getByRole("button", { name: "Assign staff" }), "Next step: assign staff", "right");
mark(panel.getByRole("combobox", { name: "Assign staff" }), "Pick someone (rate shown)");
mark(panel.getByRole("button", { name: "Assign", exact: true }), "Click");
await snap("j3-2-assign", "The side panel for a confirmed event leads with “No one is assigned”; the Staff section opens with a staff picker and scheduled hours.");
await panel.getByRole("button", { name: "Assign", exact: true }).click();
await panel.getByText("Confirmed and staffed").waitFor();
await page.waitForLoadState("networkidle");
const costFact = panel.locator(".panel-fact").filter({ has: page.locator("dt", { hasText: "Cost" }) });
mark(costFact, "Labour cost added automatically");
mark(panel.getByRole("button", { name: /^Staff 1 assigned/ }), "1 assigned, with labour cost");
await snap("j3-3-labour-cost", "Once staff is assigned the next step reads “Confirmed and staffed” and the event’s cost against its budget includes the labour.");

const addToCalendar = panel.getByRole("button", { name: "Add to calendar" });
await addToCalendar.click();
const calendarMenu = page.getByRole("menu");
await calendarMenu.waitFor();
mark(calendarMenu, "Pick a calendar to add to");
await snap("n-4-add-to-calendar", "Confirmed events have an Add to calendar menu: Google Calendar, Google Calendar with a Meet link, Outlook.com or a downloadable .ics file.");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

await go("/staff");
mark(page.getByText(/Overlaps/).first(), "Double-booking warning");
await snap("j3-4-staff-page", "The Staff page lists the team with rates and upcoming shift counts, and upcoming shifts flag overlaps.", { full: true });

// ---------- 9.4 Inventory and close-out ----------
await go(`/campaigns/${campaignId}?tab=inventory`);
await page.getByLabel("New item", { exact: true }).fill("Kombucha cans");
await page.getByRole("button", { name: "Add item" }).click();
await page.getByRole("heading", { name: "Quantity sent per event" }).waitFor();
const sent = page.getByRole("textbox", { name: /Kombucha cans sent to/ });
for (let i = 0; i < 4; i++) await sent.nth(i).fill(String(96 + i * 12));
mark(page.getByLabel("New item", { exact: true }), "Define items once per campaign");
mark(sent.first(), "Quantity sent, before each event");
mark(page.getByRole("button", { name: "Save quantities" }), "Click");
await snap("j4-1-inventory", "The Inventory tab defines items for the campaign and records how many go out to each event; a save bar appears once quantities change.");
await page.getByRole("button", { name: "Save quantities" }).click();
await awaitToast();

await go("/");
const waiting = attention.getByRole("link", { name: /waiting for results/ });
mark(waiting, "Click: events whose date has passed");
await snap("j4-2-needs-results", "Events whose date has passed move to Needs results automatically, and Needs attention links to them with Enter results.");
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
mark(row.locator("td").nth(1), "Actual hours (blank = as scheduled)");
mark(row.locator('input[data-col="travel"]'), "Expenses by category");
mark(leftInputs.first(), "Inventory left after the event");
await snap("j4-3-closeout", "The Close out page is a grid with one row per event (hours, expenses, inventory left, results, notes); Enter or Save saves a row.");
await row.getByRole("button", { name: "Save" }).click();
await row.getByText("Saved").waitFor();
await row.getByText("Saved").scrollIntoViewIfNeeded();
mark(row.getByText("Saved"), "Row saved, event is Complete");
await snap("j4-4-closeout-saved", "Saved rows stay in place, greyed out and marked Saved, so you keep your position in the grid.");

// ---------- 9.5 Monitor a campaign ----------
await go("/campaigns/1");
mark(page.getByRole("region", { name: "Campaign KPIs" }), "Read: five campaign KPIs");
await snap("j5-1-campaign-kpis", "The campaign header shows status, client, dates and goal over a KPI strip, then tabs and the Next card.");
await go("/campaigns/1?tab=budget");
mark(page.getByLabel("Budget breakdown", { exact: true }), "Left to spend, labour share");
mark(page.getByRole("heading", { name: "Cost by category" }), "Highest cost categories first", "right");
mark(page.getByRole("heading", { name: /^Events over budget/ }), "Events over budget", "right");
await snap("j5-2-budget", "The Budget tab shows what is left to spend, labour share and events over budget, then cost by category.", { full: true });
await go("/campaigns/1?tab=performance");
mark(page.getByRole("heading", { name: "By store" }), "Stores ranked best to worst", "right");
await snap("j5-3-performance", "The Performance tab totals results and ranks stores by the campaign’s headline KPI.", { full: true });

// ---------- 9.6 Client report ----------
await go("/campaigns/1");
mark(page.locator("a[data-slot=button]", { hasText: "Report" }), "Click for the client report");
await snap("j6-1-generate", "There is no Generate report button any more: the Report link in the campaign header (or the Report tab) opens the report.");
await go("/campaigns/1?tab=report");
mark(page.getByRole("button", { name: "Export PDF" }), "Save as PDF for the client");
mark(page.getByRole("link", { name: "Export CSV" }), "Event-level CSV", "below");
await snap("j6-2-report", "The Report tab previews a client-safe report (fees, margin and staff rates hidden) with Export PDF and Export CSV.");
await page.emulateMedia({ media: "print" });
await page.screenshot({ path: `${OUT}/j6-3-report-print.jpg`, ...JPEG, fullPage: true });
index.push({ file: "j6-3-report-print.jpg", note: "What prints from Export PDF: only the client report, without the app’s navigation or controls." });
await page.emulateMedia({ media: "screen" });

// ---------- 9.7 Review profitability ----------
await go("/");
await tile("Campaigns").evaluate((el) => el.scrollIntoView({ block: "center" }));
mark(tile("Campaigns"), "Status, progress, budget, margin");
await snap("j7-1-campaigns-table", "The Overview’s Campaigns tile lists each campaign with status, events done, budget used and margin.");
mark(tile("Margin by client"), "Margin by client");
await snap("j7-2-margin-chart", "The Margin by client tile charts each client’s margin, lowest first.");
await go("/campaigns/2?tab=budget");
mark(page.getByLabel("Budget breakdown", { exact: true }), "Over budget, and where the cost went");
await snap("j7-3-low-margin", "A low-margin campaign’s Budget tab shows it over its cost budget and where the money went.");

// ---------- P1 and supporting screens ----------
await go("/campaigns");
await page.getByRole("checkbox", { name: "Select Campus Snack Tour" }).check();
await page.getByRole("checkbox", { name: "Select Fall Retail Sampling" }).check();
const compare = page.getByRole("button", { name: /^Compare/ });
mark(compare, "Select two or more, then Compare");
mark(page.getByRole("button", { name: "Filters" }), "Filter by client, status, dates");
await snap("p1-1-campaigns", "The Campaigns list has search and a Filters menu (client, status, dates and more); ticking rows opens a selection bar with Compare.");
await compare.click();
await page.getByRole("heading", { name: "Compare campaigns" }).waitFor();
await page.waitForLoadState("networkidle");
await snap("p1-2-compare", "Compare campaigns lines the selected campaigns up side by side: progress, money, results and unit cost.", { full: true });

await go("/campaigns/1");
await page.getByRole("button", { name: "Campaign actions" }).click();
await page.getByRole("menuitem", { name: "Duplicate campaign" }).click();
await dialog().getByLabel("New start date", { exact: true }).fill("2027-04-05");
await page.keyboard.press("Tab");
mark(dialog().getByLabel("New start date", { exact: true }), "Every event shifts by the same days");
await snap("p1-3-duplicate", "Duplicate campaign now lives in the campaign’s ⋯ menu; the dialog asks for a new start date and shifts every event by the same number of days.");
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "Ask a question" }).click();
await dialog().getByRole("heading", { name: "Ask a question" }).waitFor();
await page.waitForLoadState("networkidle");
mark(dialog().getByText(/Questions aren.t set up/), "Off until an API key is added", "below");
mark(dialog().getByLabel("Question", { exact: true }), "Plain-English questions, read-only");
await snap("p1-4-ask", "The Ask a question side panel answers from campaign data; without an Anthropic API key it shows as turned off.");
await page.keyboard.press("Escape");

await go("/events");
await page.getByRole("heading", { name: "Calendar", exact: true }).waitFor();
await page.getByRole("group", { name: "View" }).getByRole("button", { name: "List" }).click();
mark(page.getByRole("button", { name: "Filters" }), "Filter by status, campaign, store, dates");
mark(page.getByRole("group", { name: "View" }), "Month, week or list");
await snap("s-1-events", "The old Events page is now Calendar (/events redirects there); its List view shows every event across campaigns with search and filters.");

await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Month" }).click();
mark(page.getByRole("grid").getByRole("link").first(), "Click an event to open it", "below");
mark(page.getByRole("group", { name: "Campaigns" }), "Show or hide campaigns");
mark(page.getByRole("button", { name: "Next month" }), "Change month");
await snap(
  "n-1-calendar-month",
  "Calendar month view: each chip shows time, campaign, store and a status icon, outlined and filled in its status colour; the legend toggles campaigns on and off.",
);
await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Week" }).click();
await page.getByRole("button", { name: "Next week" }).click();
await page.waitForLoadState("networkidle");
mark(page.getByRole("group", { name: "View" }), "Switch views");
await snap("n-2-calendar-week", "Calendar week view: events laid out by day and time so overlaps and gaps are easy to see.");

await go("/stores");
await page.getByRole("region", { name: "Map of stores" }).waitFor();
await page.waitForTimeout(2000);
mark(page.getByRole("group", { name: "Show only" }), "Only stores with upcoming events");
mark(page.getByRole("region", { name: "Map of stores" }), "Map: clusters zoom in on click");
await snap("n-3-stores-map", "Stores (replaces Locations) lists every store with its next event beside a map of pins and clusters; solid pins have an upcoming event and dotted pins are approximate locations.");
await go("/stores/1");
await page.waitForTimeout(2000);
mark(page.getByRole("button", { name: "Edit", exact: true }), "Edit address and contact");
await snap("s-2-location", "A store page: address, contact, a small map, totals, and upcoming and past events.", { full: true });

await go("/settings");
// The outbox lists every email, so a search keeps the full-page shot to a readable length.
await page.getByRole("searchbox", { name: "Search emails" }).fill("Reminder");
await page.waitForFunction(() => {
  const rows = [...document.querySelectorAll("main table tbody tr")];
  return rows.length > 0 && rows.every((r) => r.textContent?.includes("Reminder"));
});
mark(page.getByRole("searchbox", { name: "Search emails" }), "Every email the app sent");
mark(page.getByRole("button", { name: "Reset demo data" }), "Shared demo: reset for everyone");
mark(page.getByRole("button", { name: "Logo" }), "Agency logo for reports");
await snap("s-3-settings", "Settings: agency details and logo, the email outbox (searched here for “Reminder” to keep the shot short), and a demo reset at the bottom.", { full: true });

const dark = await newPage("dark");
await go("/", dark);
await shoot(dark, "n-5-dark-overview", "The Overview in the dark theme, picked from the Appearance switch at the bottom of the sidebar.");
await dark.context().close();

writeFileSync(`${OUT}/index.json`, JSON.stringify({ campaignId, index }, null, 2));
await browser.close();
