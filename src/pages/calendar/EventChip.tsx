import { PreviewCard } from "@base-ui/react/preview-card";
import type { CSSProperties, DragEvent, ReactNode } from "react";
import { Link } from "react-router";
import type { EventSummary } from "../../../shared/api.ts";
import { EVENT_DISPLAY_STATUS_LABEL, type EventDisplayStatus, eventDisplayStatus } from "../../../shared/domain.ts";
import { useEventHref } from "../../components.tsx";
import { day, money, timeRange } from "../../format.ts";
import { cx } from "../../ui/cx.ts";
import { POPUP_POSITION } from "../../ui/portal.tsx";
import { StatusIcon } from "./icons.tsx";
import { campaignTone, isMovable, standingOf } from "./model.ts";

const PREVIEW_DELAY_MS = 400;
const PREVIEW_CLOSE_DELAY_MS = 100;
const preview = PreviewCard.createHandle<EventSummary>();

export function StatusLabel({ status }: { status: EventDisplayStatus }) {
  return (
    <span className="cal-status">
      <StatusIcon status={status} />
      {EVENT_DISPLAY_STATUS_LABEL[status]}
    </span>
  );
}

export function CampaignName({ event: e }: { event: EventSummary }) {
  return (
    <span className="cal-campaign" data-tone={campaignTone(e.campaign_id)}>
      <span className="dot" aria-hidden="true" />
      <span className="cal-truncate">{e.campaign_name}</span>
    </span>
  );
}

/** What a grid does with the events drawn on it. */
export type ChipActions = {
  /** Called as the event opens or takes focus, so the grid's current day follows. */
  onActivate: (date: string) => void;
  onDragStart?: (event: EventSummary) => void;
  onDragEnd?: () => void;
};

function EventLink({
  event: e,
  tabbable,
  className,
  style,
  dragging,
  onActivate,
  onDragStart,
  onDragEnd,
  children,
}: ChipActions & {
  event: EventSummary;
  tabbable: boolean;
  className: string;
  style?: CSSProperties;
  dragging?: boolean;
  children: ReactNode;
}) {
  const href = useEventHref();
  const movable = onDragStart != null && isMovable(e);
  return (
    <PreviewCard.Trigger
      handle={preview}
      payload={e}
      delay={PREVIEW_DELAY_MS}
      closeDelay={PREVIEW_CLOSE_DELAY_MS}
      render={<Link to={href(e.id)} />}
      className={cx("cal-event", className)}
      style={style}
      tabIndex={tabbable ? 0 : -1}
      data-event={e.id}
      data-tone={campaignTone(e.campaign_id)}
      data-standing={standingOf(e)}
      data-status={eventDisplayStatus(e)}
      data-dragging={dragging || undefined}
      draggable={movable}
      onFocus={() => onActivate(e.date)}
      onPointerDown={() => preview.close()}
      onClick={() => {
        preview.close();
        onActivate(e.date);
      }}
      onDragStart={(drag: DragEvent) => {
        preview.close();
        drag.dataTransfer.effectAllowed = "move";
        drag.dataTransfer.setData("text/plain", e.location_name);
        onDragStart?.(e);
      }}
      onDragEnd={onDragEnd}
    >
      {children}
    </PreviewCard.Trigger>
  );
}

/** An event in a month cell: two lines, or one when the day is full. */
export function EventChip({ event: e, dense, ...link }: ChipActions & { event: EventSummary; dense: boolean; tabbable: boolean; dragging?: boolean }) {
  const status = eventDisplayStatus(e);
  return (
    <EventLink event={e} className={cx("cal-chip", dense && "cal-chip-dense")} {...link}>
      <span className="cal-chip-top">
        <span className="tabular">{e.start_time}</span>
        {!dense && <span className="cal-chip-campaign cal-truncate">{e.campaign_name}</span>}
        {dense && <span className="cal-chip-store cal-truncate">{e.location_name}</span>}
        <StatusIcon status={status} />
      </span>
      {!dense && <span className="cal-chip-store cal-truncate">{e.location_name}</span>}
      <span className="sr-only">
        {dense && `, ${e.campaign_name}`}, {EVENT_DISPLAY_STATUS_LABEL[status]}
      </span>
    </EventLink>
  );
}

/** An event in the week's time grid. */
export function EventBlock({
  event: e,
  oneLine,
  ...link
}: ChipActions & { event: EventSummary; oneLine: boolean; style: CSSProperties; tabbable: boolean; dragging?: boolean }) {
  const status = eventDisplayStatus(e);
  return (
    <EventLink event={e} className="cal-block" {...link}>
      <span className="cal-block-text" data-one-line={oneLine || undefined}>
        <span className="cal-block-head">
          <span className="tabular">{e.start_time}</span>
          <StatusIcon status={status} />
        </span>
        <span className="cal-chip-store">{e.location_name}</span>
        <span className="cal-chip-campaign">{e.campaign_name}</span>
      </span>
      <span className="sr-only">
        , until {e.end_time}, {EVENT_DISPLAY_STATUS_LABEL[status]}
      </span>
    </EventLink>
  );
}

/** A full-width row for day lists. */
export function EventRow({ event: e, onOpen }: { event: EventSummary; onOpen?: () => void }) {
  const href = useEventHref();
  return (
    <Link
      to={href(e.id)}
      className="cal-event cal-row"
      data-event={e.id}
      data-tone={campaignTone(e.campaign_id)}
      data-standing={standingOf(e)}
      data-status={eventDisplayStatus(e)}
      onClick={onOpen}
    >
      <span className="cal-chip-top">
        <span className="tabular">{timeRange(e.start_time, e.end_time)}</span>
        <StatusLabel status={eventDisplayStatus(e)} />
      </span>
      <span className="cal-chip-store bold">{e.location_name}</span>
      <span className="cal-chip-campaign cal-truncate">{e.campaign_name}</span>
    </Link>
  );
}

/** The one card that every chip on the page shows on hover or focus. */
export function EventPreview() {
  return (
    <PreviewCard.Root handle={preview}>
      {({ payload: e }) => (
        <PreviewCard.Portal>
          <PreviewCard.Positioner {...POPUP_POSITION} className={cx(POPUP_POSITION.className, "cal-preview-at")} side="right" align="start">
            <PreviewCard.Popup className="popup cal-preview">{e && <PreviewFacts event={e} />}</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      )}
    </PreviewCard.Root>
  );
}

function PreviewFacts({ event: e }: { event: EventSummary }) {
  const { staffCount, cost } = e.metrics;
  return (
    <>
      <div className="stack-tight">
        <span className="bold">{e.location_name}</span>
        <span className="small muted">{e.location_city}</span>
      </div>
      <div className="stack-tight">
        <span className="tabular">
          {day(e.date)}, {timeRange(e.start_time, e.end_time)}
        </span>
        <CampaignName event={e} />
        <StatusLabel status={eventDisplayStatus(e)} />
      </div>
      {e.decline_reason && <p className="small">“{e.decline_reason}”</p>}
      <span className="small muted">
        {staffCount === 0 ? "No staff" : `${staffCount} staff`} · {money(cost)} of {money(e.cost_budget)}
      </span>
    </>
  );
}
