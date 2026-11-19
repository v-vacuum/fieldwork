const dayFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dayYearFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const CURRENT_YEAR = new Date().getUTCFullYear();

/** "Fri, Nov 20" for this year, "Fri, Jan 8, 2027" otherwise. Takes a YYYY-MM-DD calendar date. */
export function day(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return (d.getUTCFullYear() === CURRENT_YEAR ? dayFmt : dayYearFmt).format(d);
}

/** Always includes the year, for headers and emails that are read out of context. */
export const dayYear = (date: string) => dayYearFmt.format(new Date(`${date}T00:00:00Z`));
