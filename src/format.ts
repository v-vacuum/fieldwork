const moneyFmt = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const moneyFineFmt = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2 });
const numberFmt = new Intl.NumberFormat("en-CA");
const pctFmt = new Intl.NumberFormat("en-CA", { style: "percent", maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dateYearFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const stampFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export const DASH = "—";

export const money = (n: number | null | undefined) => (n == null ? DASH : moneyFmt.format(n));
/** For per-unit costs where cents matter, like cost per sample. */
export const unitMoney = (n: number | null | undefined) => (n == null ? DASH : moneyFineFmt.format(n));
export const num = (n: number | null | undefined) => (n == null ? DASH : numberFmt.format(n));
export const pct = (n: number | null | undefined) => (n == null ? DASH : pctFmt.format(n));
export const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
export const dayYear = (d: string) => dateYearFmt.format(new Date(`${d}T00:00:00Z`));
export const stamp = (d: string | null) => (d ? stampFmt.format(new Date(d)) : DASH);
export const range = (a: string, b: string) => `${dayYear(a)} – ${dayYear(b)}`;
export const timeRange = (a: string, b: string) => `${a}–${b}`;
