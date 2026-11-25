const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const yearFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

/** "Nov 1 – Dec 19, 2026". The year repeats only when the span crosses into another. */
export function dateSpan(from: string, to: string) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${(sameYear ? fmt : yearFmt).format(utc(from))} – ${yearFmt.format(utc(to))}`;
}
