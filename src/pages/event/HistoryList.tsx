import type { EmailKind, EventDetail } from "../../../shared/api.ts";
import { stamp } from "../../format.ts";

type Entry = { key: string; at: string; title: string; detail?: string; failed?: boolean };

const FAILED_DELIVERY = "resend failed";

/** Everything that happened to the booking, newest first. Emails stand in for the request and reminder they carried. */
export function historyOf(e: EventDetail): Entry[] {
  const emailed = (kind: EmailKind) => e.emails.some((m) => m.kind === kind);
  const entries: Entry[] = e.emails.map((m) => ({
    key: `email-${m.id}`,
    at: m.sent_at,
    title: m.subject,
    detail: m.to_address ? `To ${m.to_address}` : "Not sent: no contact email",
    failed: m.delivered_via.startsWith(FAILED_DELIVERY),
  }));
  const add = (key: string, at: string | null, title: string, detail?: string | null) => {
    if (at) entries.push({ key, at, title, detail: detail ?? undefined });
  };
  if (!emailed("booking_request")) add("requested", e.requested_at, "Booking requested");
  if (!emailed("reminder")) add("reminded", e.reminder_sent_at, "Reminder sent");
  if (e.status === "declined") add("declined", e.responded_at, "Declined", e.decline_reason && `“${e.decline_reason}”`);
  else add("confirmed", e.confirmed_at, "Confirmed");
  add("completed", e.completed_at, "Results entered");
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}

export function HistoryList({ entries }: { entries: Entry[] }) {
  return (
    <ol className="panel-history">
      {entries.map((x) => (
        <li key={x.key}>
          <span className="stack-tight">
            <span>{x.title}</span>
            {x.detail && <span className="small muted">{x.detail}</span>}
            {x.failed && <span className="field-error">Not delivered</span>}
          </span>
          <time className="small muted nowrap" dateTime={x.at}>
            {stamp(x.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
