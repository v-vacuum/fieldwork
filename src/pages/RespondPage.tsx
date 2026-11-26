import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import type { BookingResponse } from "../../shared/api.ts";
import { BOOKED_STATUSES } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { Alert, AlertDescription } from "../components/ui/alert.tsx";
import { Card, CardContent, CardHeader } from "../components/ui/card.tsx";
import { dayYear, timeRange } from "../format.ts";
import { Button, Field, FormError, Textarea } from "../ui/controls.tsx";
import { LoadError, Loading } from "../ui/data.tsx";


/**
 * Public page a location contact reaches from the booking email. Answers need a click
 * here so email link scanners can't confirm or decline on their own.
 */
export function RespondPage() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const q = useApi<BookingResponse>(`/respond/${token}`);
  const [answer, setAnswer] = useState<"confirm" | "decline">(params.get("answer") === "decline" ? "decline" : "confirm");
  const [reason, setReason] = useState("");
  const submit = useAction((a: "confirm" | "decline") => api<BookingResponse>(`/respond/${token}`, { body: { answer: a, reason } }));

  if (q.isPending) return <main className="public"><Loading /></main>;
  if (q.error) return <main className="public"><LoadError error={q.error} /></main>;
  const b = submit.data ?? q.data;
  const answered = b.status === "confirmed" || b.status === "declined";

  return (
    <main className="public">
      <Card className="gap-6 py-6 shadow-sm">
        <CardHeader className="gap-2 px-6">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{b.agency_name}</span>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {b.client_name} activation at {b.location_name}
          </h1>
        </CardHeader>
        <CardContent className="stack px-6">
          <dl className="kv rounded-lg bg-muted/50 p-4">
            <dt>Date</dt>
            <dd>{dayYear(b.date)}</dd>
            <dt>Time</dt>
            <dd>{timeRange(b.start_time, b.end_time)}</dd>
            <dt>Location</dt>
            <dd>{[b.location_name, b.address, b.city].filter(Boolean).join(", ")}</dd>
          </dl>

          {b.expired ? (
            <Alert>
              <AlertDescription>This event date has passed, so the link no longer works.</AlertDescription>
            </Alert>
          ) : !BOOKED_STATUSES.includes(b.status) ? (
            <Alert>
              <AlertDescription>This booking can no longer be changed. Contact {b.agency_name} with questions.</AlertDescription>
            </Alert>
          ) : (
            <>
              {answered && (
                <Alert role="status">
                  <AlertDescription>
                    {b.status === "confirmed" ? "You confirmed this booking. Thank you." : "You declined this booking."} If plans change,
                    you can update your answer here.
                  </AlertDescription>
                </Alert>
              )}
              {answer === "confirm" ? (
                <div className="row">
                  {b.status !== "confirmed" && (
                    <Button variant="primary" disabled={submit.isPending} onClick={() => submit.mutate("confirm")}>
                      Confirm booking
                    </Button>
                  )}
                  <Button variant={b.status === "confirmed" ? "secondary" : "ghost"} onClick={() => setAnswer("decline")}>
                    {b.status === "confirmed" ? "I can’t host this after all" : "I can’t host this"}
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
        </CardContent>
      </Card>
    </main>
  );
}
