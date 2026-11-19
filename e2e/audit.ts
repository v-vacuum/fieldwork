import { readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2];
const AXE = readFileSync(process.argv[3], "utf8");
const TOKEN = process.argv[4];

const ROUTES: [string, string][] = [
  ["overview", "/"],
  ["campaigns", "/campaigns"],
  ["new", "/campaigns/new"],
  ["c1-events", "/campaigns/1?tab=events"],
  ["c1-budget", "/campaigns/1?tab=budget"],
  ["c1-perf", "/campaigns/1?tab=performance"],
  ["c1-inv", "/campaigns/1?tab=inventory"],
  ["c1-report", "/campaigns/1?tab=report"],
  ["c1-panel", "/campaigns/1?event=1"],
  ["compare", "/compare?ids=1,2"],
  ["events", "/events"],
  ["closeout", "/events?status=needs_results"],
  ["locations", "/locations"],
  ["loc1", "/locations/1"],
  ["staff", "/staff"],
  ["settings", "/settings"],
  ["respond", `/respond/${TOKEN}`],
];
const WIDTHS = [375, 768, 1280, 1440];

const report: Record<string, unknown> = {};

async function ctxPage(width: number, scheme: "light" | "dark") {
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, hasTouch: width < 800 });
  await ctx.addInitScript(() => {
    (window as any).__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.request.post(`${BASE}/api/login`, { data: { email: "demo@fieldwork.test", password: "fieldwork" } });
  return { browser, page };
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= vw + 1) continue;
      let p = el.parentElement;
      let clipped = false;
      while (p && p !== document.body) {
        const s = getComputedStyle(p);
        if (s.overflowX === "auto" || s.overflowX === "hidden" || s.overflowX === "scroll" || s.position === "fixed") { clipped = true; break; }
        p = p.parentElement;
      }
      if (getComputedStyle(el).position === "fixed") clipped = true;
      if (!clipped) offenders.push(`${el.tagName.toLowerCase()}.${(el as HTMLElement).className} right=${Math.round(r.right)} "${(el.textContent ?? "").trim().slice(0, 30)}"`);
    }
    const small: string[] = [];
    for (const el of Array.from(document.querySelectorAll("a, button, input, select, textarea, summary, [role=button]"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      if (r.right < 0) continue;
      if (r.height < 24 || r.width < 24) small.push(`${el.tagName.toLowerCase()}${(el as HTMLInputElement).type ? "[" + (el as HTMLInputElement).type + "]" : ""}.${(el as HTMLElement).className} ${Math.round(r.width)}x${Math.round(r.height)} "${((el as HTMLElement).innerText || (el as HTMLElement).getAttribute("aria-label") || "").trim().slice(0, 25)}"`);
    }
    const fonts = new Set<string>();
    const sizes = new Set<string>();
    const colors = new Set<string>();
    const radii = new Set<string>();
    const shadows = new Set<string>();
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const s = getComputedStyle(el);
      if ((el as HTMLElement).innerText?.trim() && el.childNodes.length && Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())) {
        fonts.add(s.fontFamily);
        sizes.add(s.fontSize + "/" + s.fontWeight);
        colors.add(s.color);
      }
      if (s.borderTopLeftRadius !== "0px") radii.add(s.borderTopLeftRadius);
      if (s.boxShadow !== "none") shadows.add(s.boxShadow + " on " + el.tagName);
    }
    const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).map((h) => h.tagName + ":" + (h.textContent ?? "").trim().slice(0, 40));
    return {
      scrollW: document.documentElement.scrollWidth,
      vw,
      offenders: offenders.slice(0, 10),
      small: small.slice(0, 40),
      smallCount: small.length,
      fonts: [...fonts],
      sizes: [...sizes],
      colors: [...colors],
      radii: [...radii],
      shadows: [...shadows],
      headings,
      cls: (window as any).__cls,
    };
  });
}

async function axe(page: Page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ["violations"] });
    return r.violations.map((v: any) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 6).map((n: any) => n.target.join(" ") + " :: " + (n.failureSummary ?? "").replace(/\n/g, " ").slice(0, 160)) }));
  });
}

for (const scheme of ["light", "dark"] as const) {
  for (const w of WIDTHS) {
    if (scheme === "dark" && w !== 375 && w !== 1440) continue;
    const { browser, page } = await ctxPage(w, scheme);
    for (const [name, path] of ROUTES) {
      await page.goto(`${BASE}${path}`);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      const key = `${scheme}-${w}-${name}`;
      await page.screenshot({ path: `${OUT}/${key}.png`, fullPage: true });
      const m = await measure(page);
      const entry: Record<string, unknown> = { ...m };
      if (w === 1440 || (w === 375 && scheme === "light")) entry.axe = await axe(page);
      report[key] = entry;
      console.log(key, "scrollW", m.scrollW, "vw", m.vw, "cls", m.cls.toFixed(3));
    }
    await browser.close();
  }
}
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
