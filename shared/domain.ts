export const EVENT_STATUSES = [
  "unscheduled",
  "requested",
  "confirmed",
  "declined",
  "needs_results",
  "complete",
  "cancelled",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  unscheduled: "Unscheduled",
  requested: "Requested",
  confirmed: "Confirmed",
  declined: "Declined",
  needs_results: "Needs results",
  complete: "Complete",
  cancelled: "Cancelled",
};

export const CAMPAIGN_STATUSES = ["draft", "active", "completed"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: "Draft",
  active: "Active",
  completed: "Completed",
};

export const PRIMARY_GOALS = ["interactions", "samples", "leads"] as const;
export type PrimaryGoal = (typeof PRIMARY_GOALS)[number];

export const GOAL_LABEL: Record<PrimaryGoal, string> = {
  interactions: "Interactions",
  samples: "Samples",
  leads: "Leads",
};

export const HEADLINE_KPI_LABEL: Record<PrimaryGoal, string> = {
  interactions: "Cost per interaction",
  samples: "Cost per sample",
  leads: "Cost per lead",
};

export const EXPENSE_CATEGORIES = ["travel", "materials", "vendor", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  travel: "Travel",
  materials: "Materials",
  vendor: "Vendor",
  other: "Other",
};

/** Cost categories shown in budget breakdowns: labour plus the expense categories. */
export const COST_CATEGORIES = ["labour", ...EXPENSE_CATEGORIES] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];
export const COST_CATEGORY_LABEL: Record<CostCategory, string> = {
  labour: "Labour",
  ...EXPENSE_CATEGORY_LABEL,
};

export const NO_RESPONSE_DAYS = 3;
const DAY_MS = 86_400_000;

/**
 * What people see as an event's status. Adds "no response" to the stored statuses: a request
 * the location hasn't answered for NO_RESPONSE_DAYS.
 */
export const EVENT_DISPLAY_STATUSES = [
  "unscheduled",
  "requested",
  "no_response",
  "confirmed",
  "declined",
  "needs_results",
  "complete",
  "cancelled",
] as const;
export type EventDisplayStatus = (typeof EVENT_DISPLAY_STATUSES)[number];

export const EVENT_DISPLAY_STATUS_LABEL: Record<EventDisplayStatus, string> = {
  ...EVENT_STATUS_LABEL,
  no_response: "No response",
};

export type EventStatusSource = { status: EventStatus; requested_at: string | null };

export function hasNoResponse(e: EventStatusSource, now = Date.now()) {
  return e.status === "requested" && e.requested_at != null && new Date(e.requested_at).getTime() < now - NO_RESPONSE_DAYS * DAY_MS;
}

export const eventDisplayStatus = (e: EventStatusSource, now = Date.now()): EventDisplayStatus => (hasNoResponse(e, now) ? "no_response" : e.status);

/** Statuses from which a booking request can be (re)sent or the event marked confirmed. */
export const BOOKABLE_STATUSES: readonly EventStatus[] = ["unscheduled", "requested", "declined"];
/** Statuses where the location contact has an open request or answer. */
export const BOOKED_STATUSES: readonly EventStatus[] = ["requested", "confirmed", "declined"];
/** Statuses where results can be entered. */
export const RESULT_STATUSES: readonly EventStatus[] = ["needs_results", "complete"];

/** Statuses whose events count toward cost and planning. */
export const isLive = (s: EventStatus) => s !== "cancelled";

/** Divides, returning null when the denominator is zero or missing so the UI renders "—". */
export function ratio(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (numerator == null || denominator == null || denominator === 0) return null;
  return numerator / denominator;
}

export type ResultTotals = {
  interactions: number;
  samples: number;
  leads: number;
  sales: number;
};

export type CostBreakdown = Record<CostCategory, number>;

export type EventMetrics = {
  labourCost: number;
  expenseCost: number;
  cost: number;
  breakdown: CostBreakdown;
  budgetUtilization: number | null;
  overBudget: boolean;
  costPerInteraction: number | null;
  costPerSample: number | null;
  costPerLead: number | null;
  labourPct: number | null;
  headline: number | null;
  staffCount: number;
};

export type CampaignMetrics = {
  plannedEvents: number;
  liveEvents: number;
  completeEvents: number;
  requestedEver: number;
  confirmedEver: number;
  completion: number | null;
  confirmationRate: number | null;
  cost: number;
  breakdown: CostBreakdown;
  budgetUtilization: number | null;
  profit: number;
  profitMargin: number | null;
  labourPct: number | null;
  results: ResultTotals;
  completeCost: number;
  costPerInteraction: number | null;
  costPerSample: number | null;
  costPerLead: number | null;
  headline: number | null;
  eventsOverBudget: number;
};

export function headlineFor(goal: PrimaryGoal, m: { costPerInteraction: number | null; costPerSample: number | null; costPerLead: number | null }) {
  if (goal === "interactions") return m.costPerInteraction;
  if (goal === "samples") return m.costPerSample;
  return m.costPerLead;
}

export const emptyBreakdown = (): CostBreakdown => ({ labour: 0, travel: 0, materials: 0, vendor: 0, other: 0 });

export const ATTENTION_KINDS = [
  "no_response",
  "declined",
  "needs_results",
  "over_budget",
  "no_staff",
  "campaign_overspend",
  "double_booked",
] as const;
export type AttentionKind = (typeof ATTENTION_KINDS)[number];

export const ATTENTION_LABEL: Record<AttentionKind, string> = {
  no_response: `No response after ${NO_RESPONSE_DAYS} days`,
  declined: "Declined",
  needs_results: "Needs results",
  over_budget: "Event over budget",
  no_staff: "Confirmed, no staff",
  campaign_overspend: "Campaign overspend",
  double_booked: "Staff double-booked",
};

export type AttentionItem = {
  kind: AttentionKind;
  title: string;
  detail: string;
  href: string;
};
