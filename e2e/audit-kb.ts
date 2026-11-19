import { chromium, type Page } from "playwright-core";
const BASE = "http://localhost:3000";
const OUT = process.argv[2];
const browser = await chromium.launch({ channel: "chrome" });
const active = (p: Page) => p.evaluate(() => { const a = document.activeElement as HTMLElement; const r = a.getBoundingClientRect(); const o = getComputedStyle(a); return `${a.tagName}.${a.className} "${(a.innerText || a.getAttribute("aria-label") || "").slice(0, 40)}" x=${Math.round(r.left)} outline=${o.outlineStyle}/${o.outlineWidth}`; });

async function mk(w: number, opts: any = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, hasTouch: w < 800, ...opts });
  const page = await ctx.newPage();
  await page.request.post(`${BASE}/api/login`, { data: { email: "demo@fieldwork.test", password: "fieldwork" } });
  return page;
}

// 1. desktop tab order on overview
if (!process.env.SKIP1) {
  const p = await mk(1440);
  await p.goto(BASE + "/"); await p.waitForLoadState("networkidle");
  const seq: string[] = [];
  for (let i = 0; i < 12; i++) { await p.keyboard.press("Tab"); seq.push(await active(p)); }
  console.log("TAB ORDER /\n " + seq.join("\n "));
  await p.keyboard.press("Tab");
  await p.screenshot({ path: `${OUT}/kb-focus-1440.png` });
  // dialog: open event panel from campaign events via keyboard
  await p.goto(BASE + "/campaigns/1?tab=events"); await p.waitForLoadState("networkidle");
  const btn = p.locator("table .link-button").first();
  await btn.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
  console.log("URL after open", p.url());
  console.log("focus in dialog:", await active(p));
  const trap: string[] = [];
  for (let i = 0; i < 60; i++) { await p.keyboard.press("Tab"); const inDlg = await p.evaluate(() => !!document.activeElement?.closest("dialog[open]")); if (!inDlg) trap.push(await active(p)); }
  console.log("tab escapes dialog:", trap.length ? trap.slice(0, 3) : "none (but may go to browser chrome)");
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  console.log("URL after Esc", p.url(), "dialog open:", await p.evaluate(() => !!document.querySelector("dialog[open]")));
  console.log("focus after Esc:", await active(p));
  // reopen and close via Close button
  await btn.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
  await p.getByRole("button", { name: "Close" }).first().click(); await p.waitForTimeout(400);
  console.log("focus after Close click:", await active(p));
  // direct load of ?event= then Esc
  await p.goto(BASE + "/campaigns/1?event=1"); await p.waitForLoadState("networkidle");
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  console.log("deep-link Esc -> url", p.url(), "focus", await active(p));
  // browser back after open
  await btn.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(500);
  await p.goBack(); await p.waitForTimeout(500);
  console.log("back closes dialog:", !(await p.evaluate(() => !!document.querySelector("dialog[open]"))));
  // AI panel
  await p.goto(BASE + "/"); await p.waitForLoadState("networkidle");
  await p.getByRole("button", { name: "Ask a question" }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  console.log("AI focus:", await active(p));
  await p.screenshot({ path: `${OUT}/ai-1440.png` });
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  console.log("AI after Esc focus:", await active(p));
  // close-out grid
  await p.goto(BASE + "/events?status=needs_results"); await p.waitForLoadState("networkidle");
  if (await p.locator(".grid-input").count()) {
  const first = p.locator(".grid-input").first();
  await first.focus();
  const v0 = await first.inputValue();
  await p.keyboard.press("ArrowDown"); console.log("grid ArrowDown ->", await active(p));
  // go to last row in first grid, same column, press ArrowDown
  const col = await first.getAttribute("data-col");
  const lastInGrid = await p.evaluate((c) => { const t = document.querySelector("table[id^=grid-]")!; const all = t.querySelectorAll(`input[data-col="${c}"]`); return all.length; }, col);
  const last = p.locator(`table[id^=grid-] >> nth=0`).locator(`input[data-col="${col}"]`).last();
  await last.focus(); const before = await last.inputValue();
  await p.keyboard.press("ArrowDown"); const after = await last.inputValue();
  console.log(`grid last-row ArrowDown value ${before} -> ${after} (rows ${lastInGrid}) — reverting in-memory only, not saved`);
  // wheel on focused number input
  await p.keyboard.press("ArrowUp"); // undo
  await p.screenshot({ path: `${OUT}/closeout-focus.png` });
  } else console.log("no grid rows");
  await p.close();
}

// 2. mobile nav
{
  const p = await mk(375);
  await p.goto(BASE + "/campaigns"); await p.waitForLoadState("networkidle");
  const seq: string[] = [];
  for (let i = 0; i < 4; i++) { await p.keyboard.press("Tab"); seq.push(await active(p)); }
  console.log("MOBILE TAB (menu closed)\n " + seq.join("\n "));
  await p.getByRole("button", { name: "Menu" }).click(); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/mobile-menu-open.png` });
  console.log("menu focus after open:", await active(p));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  console.log("menu open after Esc:", await p.getAttribute("#sidebar", "data-open"));
  // tap outside
  await p.mouse.click(340, 400); await p.waitForTimeout(200);
  console.log("menu open after tapping outside:", await p.getAttribute("#sidebar", "data-open"));
  // Menu button still reachable while open?
  const menuVisible = await p.evaluate(() => { const b = [...document.querySelectorAll(".mobile-bar button")][0] as HTMLElement; const r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.contains(el); });
  console.log("Menu button not covered while open:", menuVisible);
  // event panel on phone
  await p.goto(BASE + "/campaigns/1?event=1"); await p.waitForLoadState("networkidle");
  await p.screenshot({ path: `${OUT}/mobile-panel.png` });
  await p.evaluate(() => document.querySelector("dialog[open] .dialog-body")?.scrollTo(0, 99999));
  await p.screenshot({ path: `${OUT}/mobile-panel-bottom.png` });
  // a center dialog: Add event
  await p.goto(BASE + "/campaigns/1?tab=events"); await p.waitForLoadState("networkidle");
  await p.getByRole("button", { name: "Add event" }).click(); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/mobile-add-event.png` });
  const fs = await p.evaluate(() => [...document.querySelectorAll("input,select,textarea")].map((e) => getComputedStyle(e).fontSize).filter((v, i, a) => a.indexOf(v) === i));
  console.log("input font sizes (iOS zooms <16px):", fs);
  await p.close();
}

// 3. print
{
  const p = await mk(1280);
  await p.goto(BASE + "/campaigns/1?tab=report"); await p.waitForLoadState("networkidle");
  await p.emulateMedia({ media: "print" });
  await p.screenshot({ path: `${OUT}/print-report.png`, fullPage: true });
  await p.pdf({ path: `${OUT}/report.pdf`, format: "Letter" }).catch((e) => console.log("pdf", e.message));
  await p.emulateMedia({ media: "print", colorScheme: "dark" });
  await p.screenshot({ path: `${OUT}/print-report-dark.png`, fullPage: true });
  await p.close();
}
// 4. reduced motion / dark panel
{
  const p = await mk(1440, { colorScheme: "dark", reducedMotion: "reduce" });
  await p.goto(BASE + "/campaigns/1?event=1"); await p.waitForLoadState("networkidle");
  await p.screenshot({ path: `${OUT}/dark-panel.png` });
  const anims = await p.evaluate(() => document.getAnimations().length);
  const trans = await p.evaluate(() => [...document.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); return s.transitionDuration !== "0s" || s.animationName !== "none"; }).length);
  console.log("animations", anims, "elements with transitions/animations", trans);
  await p.goto(BASE + "/events?status=needs_results"); await p.waitForLoadState("networkidle");
  await p.screenshot({ path: `${OUT}/dark-closeout.png` });
  await p.close();
}
await browser.close();
