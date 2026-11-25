import type {
  AttentionItem,
  CampaignMetrics,
  CampaignStatus,
  CostBreakdown,
  EventMetrics,
  EventStatus,
  ExpenseCategory,
  PrimaryGoal,
} from "./domain.ts";

export type Agency = {
  name: string;
  timezone: string;
  reply_email: string;
  logo_data_url: string | null;
};

/** Public server settings, read at runtime so changing one needs no rebuild. */
export type AppConfig = {
  /** OAuth client for the browser's own Google sign-in. Null turns off everything that needs it. */
  google_client_id: string | null;
};

/** What every page needs about the agency. `today` is the agency's calendar date, which can differ from the browser's. */
export type AgencyContext = Pick<Agency, "name" | "timezone" | "logo_data_url"> & { today: string };

export type Client = { id: number; name: string; contact_name: string; contact_email: string };

export type Campaign = {
  id: number;
  client_id: number;
  name: string;
  start_date: string;
  end_date: string;
  client_pays: number;
  cost_budget: number;
  primary_goal: PrimaryGoal;
  planned_event_count: number;
  status: CampaignStatus;
};

export type Location = {
  id: number;
  name: string;
  address: string;
  city: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  /** Set together or not at all. Missing until someone places the store on the map. */
  lat?: number | null;
  lng?: number | null;
};

export type LocationListItem = Location & {
  event_count: number;
  upcoming_count: number;
  next_event: (Pick<EventRow, "id" | "date" | "start_time" | "end_time"> & { campaign_name: string }) | null;
};

export type EventRow = {
  id: number;
  campaign_id: number;
  location_id: number;
  date: string;
  start_time: string;
  end_time: string;
  cost_budget: number;
  status: EventStatus;
  notes: string;
  requested_at: string | null;
  responded_at: string | null;
  confirmed_at: string | null;
  decline_reason: string | null;
  reminder_sent_at: string | null;
  completed_at: string | null;
};

export type Staff = { id: number; name: string; email: string; hourly_rate: number };

export type Assignment = {
  id: number;
  event_id: number;
  staff_id: number;
  scheduled_hours: number;
  actual_hours: number | null;
};

export type InventoryItem = { id: number; campaign_id: number; name: string };

export type InventoryRecord = {
  event_id: number;
  item_id: number;
  quantity_sent: number;
  quantity_left: number | null;
};

export type Expense = { id: number; event_id: number; category: ExpenseCategory; amount: number; note: string };

export type ResultRow = {
  event_id: number;
  interactions: number | null;
  samples: number | null;
  leads: number | null;
  sales: number | null;
};

export type EventSummary = EventRow & {
  location_name: string;
  location_city: string;
  campaign_name: string;
  client_id: number;
  client_name: string;
  primary_goal: PrimaryGoal;
  metrics: EventMetrics;
  results: ResultRow | null;
};

export type EmailKind = "booking_request" | "reminder" | "cancellation";

export type EmailRecord = {
  id: number;
  event_id: number | null;
  kind: EmailKind;
  to_address: string;
  subject: string;
  html: string;
  delivered_via: string;
  sent_at: string;
};

/** An event as a calendar app sees it, with times in UTC. */
export type CalendarEntry = {
  title: string;
  location: string;
  details: string;
  starts_at: string;
  ends_at: string;
  time_zone: string;
};

export type EventDetail = EventSummary & {
  /** Today in the agency's time zone. */
  today: string;
  meet_url: string | null;
  calendar: CalendarEntry;
  location: Location;
  campaign: Campaign;
  client: Client;
  assignments: (Assignment & { staff_name: string; hourly_rate: number; conflicts: string[] })[];
  inventory: (InventoryRecord & { item_name: string })[];
  items: InventoryItem[];
  expenses: Expense[];
  emails: EmailRecord[];
};

export type CloseOutRow = EventSummary & {
  assignments: { id: number; staff_name: string; scheduled_hours: number; actual_hours: number | null }[];
  items: { item_id: number; item_name: string; quantity_sent: number; quantity_left: number | null }[];
  expenses: Record<ExpenseCategory, number>;
};

export type CampaignSummary = Campaign & { client_name: string; metrics: CampaignMetrics };

/** left and used are null until a close-out records what came back. */
export type InventoryUsage = { item_id: number; item_name: string; sent: number; left: number | null; used: number | null };

export type LocationPerformance = {
  location_id: number;
  location_name: string;
  city: string;
  events: number;
  complete: number;
  cost: number;
  results: { interactions: number; samples: number; leads: number; sales: number };
  costPerInteraction: number | null;
  costPerSample: number | null;
  costPerLead: number | null;
  headline: number | null;
  inventory: InventoryUsage[];
};

export type CampaignDetail = CampaignSummary & {
  client: Client;
  events: EventSummary[];
  items: InventoryItem[];
  records: InventoryRecord[];
  inventory: InventoryUsage[];
  performance: LocationPerformance[];
  budgetByCategory: CostBreakdown;
};

export type ClientMargin = { client_id: number; client_name: string; client_pays: number; cost: number; margin: number | null };

/** An attention item split into the parts a list row needs. count is how many events one entry stands for. */
export type AttentionEntry = AttentionItem & {
  subject: string;
  context: string;
  note: string | null;
  date: string | null;
  event_id: number | null;
  count: number;
};

export type Overview = {
  today: string;
  kpis: {
    activeCampaigns: number;
    eventsThisWeek: number;
    budgetUtilization: number | null;
    profitMargin: number | null;
    clientPays: number;
    costBudget: number;
    cost: number;
  };
  attention: AttentionEntry[];
  /** Live events from today through the next six days, in date and time order. */
  upcoming: EventSummary[];
  campaigns: CampaignSummary[];
  clientMargins: ClientMargin[];
};

export type StaffSummary = Staff & {
  upcoming: (Assignment & { campaign_id: number; date: string; start_time: string; end_time: string; location_name: string; campaign_name: string; conflicts: string[] })[];
};

export type LocationSummary = Location & {
  today: string;
  events: EventSummary[];
  totals: LocationPerformance;
};

/** What a location contact sees on the public booking response page. */
export type BookingResponse = {
  status: EventStatus;
  date: string;
  start_time: string;
  end_time: string;
  expired: boolean;
  location_name: string;
  address: string;
  city: string;
  client_name: string;
  agency_name: string;
  decline_reason: string | null;
};

export type CsvEventRow = {
  date: string;
  start_time: string;
  end_time: string;
  location_name: string;
  address: string;
  city: string;
  contact_name: string;
  contact_email: string;
  cost_budget: number;
};
