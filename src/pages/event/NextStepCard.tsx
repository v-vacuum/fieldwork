import type { ReactNode, Ref } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { api, useAction } from "../../api.ts";
import { stamp } from "../../format.ts";
import { Button, FormError } from "../../ui/controls.tsx";
import { CheckIcon } from "../../ui/icons.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { ContactLinks } from "./Facts.tsx";
import type { SectionKey } from "./EventBody.tsx";
import { doubleBooked, type NextStep, NEXT_STEP_TONE } from "./nextStep.ts";
import { usePanel } from "./panelContext.ts";
import { ResultsForm } from "./ResultsForm.tsx";

const DAY_MS = 86_400_000;

type Content = { title: ReactNode; detail?: ReactNode; primary?: ReactNode; secondary?: ReactNode };

export function NextStepCard({
  event: e,
  step,
  headingRef,
  reveal,
}: {
  event: EventDetail;
  step: NextStep;
  headingRef: Ref<HTMLHeadingElement>;
  reveal: (section: SectionKey, target: string) => void;
}) {
  const toast = useToast();
  const { addContactEmail } = usePanel();
  const request = useAction(() => api(`/events/${e.id}/request`, { method: "POST" }));
  const confirm = useAction(() => api(`/events/${e.id}/confirm`, { method: "POST" }));
  const restore = useAction(() => api(`/events/${e.id}/restore`, { method: "POST" }));
  const busy = request.isPending || confirm.isPending || restore.isPending;

  const contact = e.location.contact_name || e.location_name;
  const send = (label: string, variant: "primary" | "ghost") => (
    <ActionButton
      variant={variant}
      pending={request.isPending}
      disabled={busy && !request.isPending}
      onClick={() => request.mutate(undefined, { onSuccess: () => toast("Booking request sent.") })}
    >
      {label}
    </ActionButton>
  );
  const markConfirmed = (variant: "primary" | "ghost") => (
    <ActionButton
      variant={variant}
      pending={confirm.isPending}
      disabled={busy && !confirm.isPending}
      onClick={() => confirm.mutate(undefined, { onSuccess: () => toast("Marked confirmed.") })}
    >
      Mark confirmed
    </ActionButton>
  );
  const changeDate = (label: string) => (
    <Button variant="primary" onClick={() => reveal("details", ".panel-date input")}>
      {label}
    </Button>
  );
  const canEmail = Boolean(e.location.contact_email);
  const resend = canEmail ? send("Resend request", "ghost") : null;

  const contentFor = (s: NextStep): Content => {
    switch (s) {
      case "send_request":
        return { title: "Not requested yet", primary: send("Send booking request", "primary"), secondary: markConfirmed("ghost") };
      case "add_email":
        return {
          title: "No contact email for this store",
          primary: (
            <Button variant="primary" onClick={addContactEmail}>
              Add email
            </Button>
          ),
          secondary: markConfirmed("ghost"),
        };
      case "change_date":
        return { title: "This date has passed", primary: changeDate("Change date"), secondary: markConfirmed("ghost") };
      case "await_reply":
        return {
          title: `Waiting for ${contact}`,
          detail: e.requested_at && `Requested ${stamp(e.requested_at)}`,
          primary: markConfirmed("primary"),
          secondary: resend,
        };
      case "follow_up": {
        const days = Math.floor((Date.now() - new Date(e.requested_at ?? 0).getTime()) / DAY_MS);
        return {
          title: `${contact} hasn’t replied in ${days} days`,
          detail: <ContactLinks location={e.location} />,
          primary: canEmail ? send("Resend request", "primary") : markConfirmed("primary"),
          secondary: canEmail ? markConfirmed("ghost") : null,
        };
      }
      case "reschedule":
        return {
          title: `Declined by ${contact}`,
          detail: e.decline_reason && `“${e.decline_reason}”`,
          primary: changeDate("Reschedule"),
          secondary: markConfirmed("ghost"),
        };
      case "resolve_double_booking":
        return {
          title: `${doubleBooked(e)
            .map((a) => a.staff_name)
            .join(" and ")} ${doubleBooked(e).length > 1 ? "are" : "is"} double-booked`,
          detail: `Also at ${doubleBooked(e)
            .flatMap((a) => a.conflicts)
            .join(", ")}`,
          primary: (
            <Button variant="primary" onClick={() => reveal("staff", "[data-conflict] button")}>
              Change staff
            </Button>
          ),
        };
      case "assign_staff":
        return {
          title: "No one is assigned",
          primary: (
            <Button variant="primary" onClick={() => reveal("staff", ".panel-assign .select-trigger")}>
              Assign staff
            </Button>
          ),
        };
      case "ready":
        return {
          title: (
            <>
              <CheckIcon aria-hidden="true" />
              Confirmed and staffed
            </>
          ),
        };
      case "enter_results":
        return { title: "Enter results" };
      case "restore":
        return {
          title: "This event is cancelled",
          primary: (
            <ActionButton
              variant="primary"
              pending={restore.isPending}
              onClick={() => restore.mutate(undefined, { onSuccess: () => toast("Event restored as unscheduled.") })}
            >
              Restore event
            </ActionButton>
          ),
        };
      default: {
        const exhaustive: never = s;
        return exhaustive;
      }
    }
  };
  const { title, detail, primary, secondary } = contentFor(step);

  return (
    <section className="panel-next" data-tone={NEXT_STEP_TONE[step]} data-step={step}>
      <div className="panel-next-text">
        <h3 ref={headingRef} tabIndex={-1}>
          {title}
        </h3>
        {detail && <div className="panel-next-detail">{detail}</div>}
      </div>
      {step === "enter_results" && <ResultsForm event={e} />}
      {(primary || secondary) && (
        <div className="row">
          {primary}
          {secondary}
        </div>
      )}
      <FormError error={request.error ?? confirm.error ?? restore.error} />
    </section>
  );
}
