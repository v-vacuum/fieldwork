/*
  Calendar dates are "YYYY-MM-DD" strings. All arithmetic runs in UTC so a date never shifts
  with the browser's or server's time zone.
*/

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const pad = (n: number) => String(n).padStart(2, "0");

/** The calendar date of a timestamp in the given time zone, or the machine's own when omitted. */
export const dateIn = (timestamp: string | Date, timeZone?: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(timestamp));

/** Today's calendar date in the given time zone, or the machine's own when omitted. */
export const todayIn = (timeZone?: string) => dateIn(new Date(), timeZone);

export function isIsoDate(value: string) {
  if (!ISO.test(value)) return false;
  const ms = toMs(value);
  return !Number.isNaN(ms) && fromMs(ms) === value;
}

/** Builds a date, or null when the day doesn't exist (like Feb 30). Month is 1–12. */
export function isoDate(year: number, month: number, dayOfMonth: number): string | null {
  const iso = `${String(year).padStart(4, "0")}-${pad(month)}-${pad(dayOfMonth)}`;
  return isIsoDate(iso) ? iso : null;
}

export const addDays = (date: string, days: number) => fromMs(toMs(date) + days * DAY_MS);
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY_MS);

/** 0 is Sunday. */
export const weekday = (date: string) => new Date(toMs(date)).getUTCDay();
export const startOfWeek = (date: string) => addDays(date, -weekday(date));
export const endOfWeek = (date: string) => addDays(startOfWeek(date), 6);

export const startOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
export const daysInMonth = (date: string) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();
export const endOfMonth = (date: string) => `${date.slice(0, 7)}-${pad(daysInMonth(date))}`;

/** Moves by whole months, keeping the day of month where it exists (Jan 31 + 1 month is Feb 28). */
export function addMonths(date: string, months: number) {
  const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  const first = `${String(Math.floor(index / 12)).padStart(4, "0")}-${pad((index % 12) + 1)}-01`;
  return `${first.slice(0, 8)}${pad(Math.min(Number(date.slice(8)), daysInMonth(first)))}`;
}

/** Full weeks, Sunday first, covering the month the date falls in. */
export function monthWeeks(date: string): string[][] {
  const last = endOfMonth(date);
  const weeks: string[][] = [];
  for (let start = startOfWeek(startOfMonth(date)); start <= last; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const RELATIVE_DAYS: Record<string, number> = { yesterday: -1, today: 0, tomorrow: 1 };

/**
 * Reads what a person types: "2026-11-25", "Nov 25", "25 November 2026", "today", "+7".
 * Without a year, the date closest to today wins. All-number day/month forms are rejected
 * because 04/05 is ambiguous.
 */
export function parseDateInput(text: string, today: string): string | null {
  const t = text.trim().toLowerCase();
  if (Object.hasOwn(RELATIVE_DAYS, t)) return addDays(today, RELATIVE_DAYS[t]);
  const offset = /^([+-]\d{1,3})d?$/.exec(t);
  if (offset) return addDays(today, Number(offset[1]));
  const numeric = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (numeric) return isoDate(Number(numeric[1]), Number(numeric[2]), Number(numeric[3]));

  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(t)) + 1;
  if (month === 0) return null;
  const numbers = t.match(/\d+/g)?.map(Number) ?? [];
  const dayOfMonth = numbers.find((n) => n <= 31);
  const year = numbers.find((n) => n >= 1000);
  if (dayOfMonth === undefined) return null;
  if (year !== undefined) return isoDate(year, month, dayOfMonth);
  const thisYear = Number(today.slice(0, 4));
  const candidates = [thisYear - 1, thisYear, thisYear + 1].map((y) => isoDate(y, month, dayOfMonth)).filter((d) => d !== null);
  return candidates.sort((a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)))[0] ?? null;
}

/** Reads "9", "9:30", "930", "2pm", "14.30" into "HH:MM". */
export function parseTimeInput(text: string): string | null {
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?\s*([ap])?\.?m?\.?$/.exec(text.trim().toLowerCase());
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2] ?? 0);
  if (m[3] && (hours < 1 || hours > 12)) return null;
  if (m[3] === "p" && hours < 12) hours += 12;
  if (m[3] === "a" && hours === 12) hours = 0;
  return hours < 24 && minutes < 60 ? `${pad(hours)}:${pad(minutes)}` : null;
}

/** Inclusive on both ends; null leaves that end open. */
export type DateRange = { from: string | null; to: string | null };

export const DATE_RANGE_PRESETS = ["this_week", "next_7_days", "this_month", "next_30_days"] as const;
export type DateRangePreset = (typeof DATE_RANGE_PRESETS)[number];

export const DATE_RANGE_PRESET_LABEL: Record<DateRangePreset, string> = {
  this_week: "This week",
  next_7_days: "Next 7 days",
  this_month: "This month",
  next_30_days: "Next 30 days",
};

export function presetRange(preset: DateRangePreset, today: string): { from: string; to: string } {
  switch (preset) {
    case "this_week":
      return { from: startOfWeek(today), to: endOfWeek(today) };
    case "next_7_days":
      return { from: today, to: addDays(today, 6) };
    case "this_month":
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case "next_30_days":
      return { from: today, to: addDays(today, 29) };
    default: {
      const exhaustive: never = preset;
      return exhaustive;
    }
  }
}
