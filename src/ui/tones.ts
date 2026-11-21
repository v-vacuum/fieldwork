import type { AttentionKind, CampaignStatus, EventDisplayStatus } from "../../shared/domain.ts";

/**
 * Colour families for status. Set `data-tone` on any element and use --tone-bg, --tone-text,
 * --tone-border and --tone-solid inside it. "outline" is neutral with a dashed edge, for things
 * that haven't started.
 */
export const TONES = ["neutral", "outline", "blue", "teal", "green", "amber", "orange", "red", "violet"] as const;
export type Tone = (typeof TONES)[number];

export const EVENT_TONE: Record<EventDisplayStatus, Tone> = {
  unscheduled: "outline",
  requested: "blue",
  no_response: "amber",
  confirmed: "teal",
  declined: "red",
  needs_results: "violet",
  complete: "green",
  cancelled: "neutral",
};

export const CAMPAIGN_TONE: Record<CampaignStatus, Tone> = {
  draft: "outline",
  active: "blue",
  completed: "green",
};

export const ATTENTION_TONE: Record<AttentionKind, Tone> = {
  declined: "red",
  campaign_overspend: "red",
  over_budget: "orange",
  double_booked: "orange",
  no_response: "amber",
  no_staff: "amber",
  needs_results: "violet",
};

/** Something missing that will block a later step, like a store with no contact email. */
export const WARNING_TONE: Tone = "amber";
