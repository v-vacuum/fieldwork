import { useNavigate } from "react-router";
import type { EventDetail } from "../../../shared/api.ts";
import { type EventStatus, RESULT_STATUSES } from "../../../shared/domain.ts";
import { api, useAction } from "../../api.ts";
import { dayYear, timeRange } from "../../format.ts";
import { IconButton } from "../../ui/controls.tsx";
import { EventStatusBadge } from "../../ui/data.tsx";
import { CalendarPlusIcon, MoreIcon, RemoveIcon, SendIcon, StoreIcon } from "../../ui/icons.tsx";
import { Menu, type MenuItem } from "../../ui/Popover.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { storePath } from "../stores/paths.ts";
import { icsUrl } from "./calendarLinks.ts";
import { PanelLink } from "./PanelLink.tsx";
import { usePanel } from "./panelContext.ts";

const CANCELLABLE: readonly EventStatus[] = ["unscheduled", "requested", "confirmed", "declined", "needs_results"];

export function EventHeader({ event: e }: { event: EventDetail }) {
  return (
    <div className="panel-header">
      <div className="panel-title">
        {/* The dialog's own heading already says the store's name to screen readers. */}
        <span className="panel-store" aria-hidden="true">
          {e.location_name}
        </span>
        <EventStatusBadge event={e} />
      </div>
      <MoreMenu event={e} />
      <span className="panel-when">
        {dayYear(e.date)} · <span className="tabular">{timeRange(e.start_time, e.end_time)}</span>
      </span>
      <span className="muted">
        <PanelLink to={`/campaigns/${e.campaign_id}`}>{e.campaign_name}</PanelLink> · {e.client_name}
      </span>
    </div>
  );
}

function MoreMenu({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { leave, askToCancel } = usePanel();
  const resend = useAction(() => api(`/events/${e.id}/request`, { method: "POST" }));

  const items: MenuItem[] = [];
  if (e.status === "declined" && e.location.contact_email && e.date >= e.today) {
    items.push({
      kind: "action",
      label: "Resend request",
      icon: <SendIcon aria-hidden="true" />,
      disabled: resend.isPending,
      onSelect: () =>
        resend.mutate(undefined, { onSuccess: () => toast("Booking request sent."), onError: (error) => toast(error.message) }),
    });
  }
  if (RESULT_STATUSES.includes(e.status)) {
    items.push({ kind: "external", label: "Download .ics", icon: <CalendarPlusIcon aria-hidden="true" />, href: icsUrl(e.id), download: true });
  }
  items.push({
    kind: "action",
    label: "Open store",
    icon: <StoreIcon aria-hidden="true" />,
    onSelect: () => leave(() => void navigate(storePath(e.location_id))),
  });
  if (CANCELLABLE.includes(e.status)) {
    items.push(
      { kind: "separator" },
      { kind: "action", label: "Cancel event", icon: <RemoveIcon aria-hidden="true" />, tone: "danger", onSelect: askToCancel },
    );
  }
  return (
    <Menu
      trigger={
        <IconButton label="More actions" className="panel-more">
          <MoreIcon aria-hidden="true" />
        </IconButton>
      }
      items={items}
    />
  );
}
