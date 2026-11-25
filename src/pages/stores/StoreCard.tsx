import { type RefObject, useEffect } from "react";
import type { LocationListItem } from "../../../shared/api.ts";
import { useOpenEvent } from "../../components.tsx";
import { day, timeRange } from "../../format.ts";
import { Button, ButtonLink } from "../../ui/controls.tsx";
import { ContactLinks } from "./ContactLinks.tsx";
import { CloseIcon } from "./icons.tsx";
import { storePath } from "./paths.ts";
import { NoEmailTag } from "./StoreList.tsx";
import { placeOf } from "./places.ts";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function StoreCard({
  store,
  ref,
  autoFocus,
  onClose,
  onEdit,
}: {
  store: LocationListItem;
  ref: RefObject<HTMLElement | null>;
  autoFocus: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const openEvent = useOpenEvent();
  const place = placeOf(store);
  const next = store.next_event;

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus, ref]);

  return (
    <section
      ref={ref}
      className="store-card"
      aria-label={store.name}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="store-card-head">
        <div className="stack-tight">
          <h2 className="store-card-title">{store.name}</h2>
          <span className="small muted">{[store.address, store.city].filter(Boolean).join(", ") || "No address"}</span>
          {!place && <span className="small muted">Not on the map</span>}
          {place?.approximate && <span className="small muted">Approximate map spot</span>}
        </div>
        <button type="button" className="map-control" data-plain="true" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="stack-tight">
        {store.contact_name && <span>{store.contact_name}</span>}
        <ContactLinks store={store} />
        {!store.contact_email && (
          <span className="spread">
            <NoEmailTag />
            <Button onClick={onEdit}>Add email</Button>
          </span>
        )}
      </div>
      {next ? (
        <button type="button" className="store-next" onClick={() => openEvent(next.id)}>
          <span className="small muted">Next event</span>
          <span className="bold tabular">
            {day(next.date)}, {timeRange(next.start_time, next.end_time)}
          </span>
          <span className="small">{next.campaign_name}</span>
        </button>
      ) : (
        <span className="muted">No upcoming events</span>
      )}
      <div className="spread">
        <span className="small muted tabular">{plural(store.event_count, "event")}</span>
        <ButtonLink to={storePath(store.id)}>View store</ButtonLink>
      </div>
    </section>
  );
}
