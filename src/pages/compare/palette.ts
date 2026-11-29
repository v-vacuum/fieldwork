export const MAX_COMPARE = 6;
export const EPS = 1e-6;

export const SLOT_COLORS = [
  "var(--cmp-slot-0)",
  "var(--cmp-slot-1)",
  "var(--cmp-slot-2)",
  "var(--cmp-slot-3)",
  "var(--cmp-slot-4)",
  "var(--cmp-slot-5)",
] as const;

export const SLOT_BGS = [
  "var(--cmp-slot-0-bg)",
  "var(--cmp-slot-1-bg)",
  "var(--cmp-slot-2-bg)",
  "var(--cmp-slot-3-bg)",
  "var(--cmp-slot-4-bg)",
  "var(--cmp-slot-5-bg)",
] as const;

export function slotColor(index: number) {
  return SLOT_COLORS[index % SLOT_COLORS.length];
}

export function slotBg(index: number) {
  return SLOT_BGS[index % SLOT_BGS.length];
}

export function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

export function formatPts(diff: number) {
  const pts = Math.round(diff * 100);
  return `${pts} ${pts === 1 ? "pt" : "pts"}`;
}
