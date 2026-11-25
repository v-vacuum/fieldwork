import { Ban, Check, CheckCheck, CircleDashed, CircleX, ClipboardList, ClockAlert, Hourglass } from "lucide-react";
import type { EventDisplayStatus } from "../../../shared/domain.ts";

const STATUS_ICON: Record<EventDisplayStatus, typeof Check> = {
  unscheduled: CircleDashed,
  requested: Hourglass,
  no_response: ClockAlert,
  confirmed: Check,
  declined: CircleX,
  needs_results: ClipboardList,
  complete: CheckCheck,
  cancelled: Ban,
};

export function StatusIcon({ status }: { status: EventDisplayStatus }) {
  const Icon = STATUS_ICON[status];
  return <Icon aria-hidden="true" />;
}
