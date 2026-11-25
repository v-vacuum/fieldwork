import type { Agency } from "../../../shared/api.ts";
import { todayIn } from "../../../shared/dates.ts";
import { useApi } from "../../api.ts";

/** Today where the agency works, which is what decides whether an event's date has passed. */
export function useAgencyToday() {
  const agency = useApi<Agency>("/settings");
  return todayIn(agency.data?.timezone);
}
