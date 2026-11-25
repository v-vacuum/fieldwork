import type { Campaign } from "../../../shared/api.ts";
import type { CampaignStatus } from "../../../shared/domain.ts";

const STATUS_RANK: Record<CampaignStatus, number> = { active: 0, draft: 1, completed: 2 };

/** Active campaigns first, then drafts, then completed, the most recent completed on top. */
export function byStatus(a: Campaign, b: Campaign) {
  const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (rank !== 0) return rank;
  const byDate = a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name);
  return a.status === "completed" ? -byDate : byDate;
}
