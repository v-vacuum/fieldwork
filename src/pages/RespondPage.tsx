import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import type { EventStatus } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { dayYear, timeRange } from "../format.ts";
import { Button, Field, FormError, Textarea } from "../ui/controls.tsx";
import { LoadError, Loading } from "../ui/data.tsx";

type Booking = {
  status: EventStatus;
  date: string;
  start_time: string;
  end_time: string;
  expired: boolean;
  location_name: string;
  address: string;
  city: string;
  client_name: string;
  agency_name: string;
  decline_reason: string | null;
};

/**
 * Public page a location contact reaches from the booking email. Answers need a click
 * here so email link scanners can't confirm or decline on their own.
 */
export function RespondPage() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const q = useApi<Booking>(`/respond/${token}`);
  const [answer, setAnswer] = useState<"confirm" | "decline">(params.get("answer") === "decline" ? "decline" : "confirm");
  const [reason, setReason] = useState("");
  const submit = useAction((a: "confirm" | "decline") => api<Booking>(`/respond/${token}`, { body: { answer: a, reason } }));

  if (q.isPending) return <main className="public"><Loading /></main>;
  if (q.error) return <main className="public"><LoadError error={q.error} /></main>;
  const b = submit.data ?? q.data;
  const answered = b.status === "confirmed" || b.status === "declined";

  return (
    <main className="public stack">
      <span className="small muted">{b.agency_name}</span>
      <h1>
        {b.client_name} activation at {b.location_name}
      </h1>
      <dl className="kv">
        <dt>Date</dt>
        <dd>{dayYear(b.date)}</dd>
        <dt>Time</dt>
        <dd>{timeRange(b.start_time, b.end_time)}</dd>
        <dt>Location</dt>
        <dd>{[b.location_name, b.address, b.city].filter(Boolean).join(", ")}</dd>
      </dl>

      {b.expired ? (
        <p className="notice">This event date has passed, so the link no longer works.</p>
      ) : b.status === "cancelled" || b.status === "complete" || b.status === "needs_results" ? (
        <p className="notice">This booking can no longer be changed. Contact {b.agency_name} with questions.</p>
      ) : (
        <>
          {answered && (
            <p className="notice" role="status">
              {b.status === "confirmed" ? "You confirmed this booking. Thank you." : "You declined this booking."} You can change your answer
              below.
            </p>
          )}
          {answer === "confirm" ? (
            <div className="row">
              <Button variant="primary" disabled={submit.isPending} onClick={() => submit.mutate("confirm")}>
                Confirm booking
              </Button>
              <Button variant="ghost" onClick={() => setAnswer("decline")}>
                I can’t host this
              </Button>
            </div>
          ) : (
            <div className="stack">
              <Field label="Reason (optional)" hint="For example, a date that would work instead">
                {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />}
              </Field>
              <div className="row">
                <Button variant="primary" disabled={submit.isPending} onClick={() => submit.mutate("decline")}>
                  Decline booking
                </Button>
                <Button variant="ghost" onClick={() => setAnswer("confirm")}>
                  Actually, I can host it
                </Button>
              </div>
            </div>
          )}
          <FormError error={submit.error} />
        </>
      )}
    </main>
  );
}
