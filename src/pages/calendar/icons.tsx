import {
  CheckIcon,
  ChecksIcon,
  CircleDashedIcon,
  ClipboardTextIcon,
  ClockCountdownIcon,
  HourglassIcon,
  ProhibitIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import type { EventDisplayStatus } from "../../../shared/domain.ts";

const STATUS_ICON: Record<EventDisplayStatus, Icon> = {
  unscheduled: CircleDashedIcon,
  requested: HourglassIcon,
  no_response: ClockCountdownIcon,
  confirmed: CheckIcon,
  declined: XCircleIcon,
  needs_results: ClipboardTextIcon,
  complete: ChecksIcon,
  cancelled: ProhibitIcon,
};

export function StatusIcon({ status }: { status: EventDisplayStatus }) {
  const IconComponent = STATUS_ICON[status];
  return <IconComponent className="app-icon lucide" aria-hidden="true" />;
}
