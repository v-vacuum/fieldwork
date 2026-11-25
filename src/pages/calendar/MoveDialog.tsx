import { useState } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { day, dayYear, timeRange } from "../../format.ts";
import { Button, FormError } from "../../ui/controls.tsx";
import { Dialog } from "../../ui/Dialog.tsx";
import { SendIcon } from "../../ui/icons.tsx";

export type PendingMove = { event: EventDetail; date: string };

/** Confirms moving an event whose store already has a request, which sends a new one. */
export function MoveDialog({
  move,
  saving,
  error,
  onConfirm,
  onClose,
}: {
  move: PendingMove | null;
  saving: boolean;
  error: unknown;
  onConfirm: (move: PendingMove) => void;
  onClose: () => void;
}) {
  // Keeps its content until the dialog has closed.
  const [shown, setShown] = useState(move);
  if (move && move !== shown) setShown(move);
  const email = shown?.event.location.contact_email;
  return (
    <Dialog
      open={move != null}
      onClose={onClose}
      title={shown ? `Move to ${day(shown.date)}?` : "Move event?"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep {shown ? day(shown.event.date) : "date"}
          </Button>
          <Button variant="primary" disabled={saving} onClick={() => move && onConfirm(move)}>
            {email && <SendIcon aria-hidden="true" />}
            {email ? "Move and send request" : "Move event"}
          </Button>
        </>
      }
    >
      {shown && <Consequences move={shown} />}
      <FormError error={error} />
    </Dialog>
  );
}

function Consequences({ move: { event: e, date } }: { move: PendingMove }) {
  const { contact_name, contact_email } = e.location;
  return (
    <div className="stack">
      <dl className="kv">
        <dt>Store</dt>
        <dd className="bold">{e.location_name}</dd>
        <dt>Campaign</dt>
        <dd>{e.campaign_name}</dd>
        <dt>From</dt>
        <dd>{dayYear(e.date)}</dd>
        <dt>To</dt>
        <dd className="bold">{dayYear(date)}</dd>
        <dt>Time</dt>
        <dd>{timeRange(e.start_time, e.end_time)}</dd>
      </dl>
      <ul className="cal-effects">
        {contact_email ? (
          <li>
            A booking request for the new date is emailed to {contact_name ? `${contact_name} (${contact_email})` : contact_email}.
          </li>
        ) : (
          <li>No email is sent, because this store has no contact email.</li>
        )}
        {e.status === "confirmed" && <li>The store’s confirmation no longer counts. The event is Requested until they answer.</li>}
        {e.status === "declined" && <li>The event goes from Declined to Requested.</li>}
        {e.status === "requested" && <li>The link in the earlier request stops working.</li>}
        {e.assignments.length > 0 && <li>Assigned staff stay on the event and aren’t notified.</li>}
      </ul>
    </div>
  );
}
