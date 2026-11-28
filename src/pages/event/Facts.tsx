import type { EventDetail, Location } from "../../../shared/api.ts";
import { type EventStatus, ratio } from "../../../shared/domain.ts";
import { money } from "../../format.ts";
import { Button } from "../../ui/controls.tsx";
import { Meter } from "../../ui/data.tsx";
import { AlertIcon, MailIcon, PhoneIcon } from "../../ui/icons.tsx";
import { ATTENTION_TONE, WARNING_TONE } from "../../ui/tones.ts";
import { CalendarActions } from "./CalendarActions.tsx";
import type { NextStep } from "./nextStep.ts";
import { usePanel } from "./panelContext.ts";

const NOT_DIALABLE = /[^\d+]/g;
/** Once the date is past or off, there's nothing to put in a calendar. */
const CALENDAR_STATUSES: readonly EventStatus[] = ["unscheduled", "requested", "confirmed"];
/** Events still to come, which can have a meeting and emails to the store ahead of them. */
const UPCOMING_STATUSES: readonly EventStatus[] = ["unscheduled", "requested", "confirmed", "declined"];

export function ContactLinks({ location: l }: { location: Location }) {
  return (
    <>
      {l.contact_email && (
        <a className="panel-contact" href={`mailto:${encodeURIComponent(l.contact_email).replace("%40", "@")}`}>
          <MailIcon aria-hidden="true" />
          {l.contact_email}
        </a>
      )}
      {l.contact_phone && (
        <a className="panel-contact" href={`tel:${l.contact_phone.replace(NOT_DIALABLE, "")}`}>
          <PhoneIcon aria-hidden="true" />
          {l.contact_phone}
        </a>
      )}
    </>
  );
}

export function Facts({ event: e, step }: { event: EventDetail; step: NextStep | null }) {
  const { addContactEmail } = usePanel();
  const showCalendar = CALENDAR_STATUSES.includes(e.status);
  return (
    <div className="panel-facts">
      <dl className="panel-fact-grid">
        {step !== "follow_up" && (
          <div className="panel-fact">
            <dt>Contact</dt>
            <dd>
              {e.location.contact_name && <span>{e.location.contact_name}</span>}
              <ContactLinks location={e.location} />
              {!e.location.contact_email && step !== "add_email" && UPCOMING_STATUSES.includes(e.status) && (
                <span className="row">
                  <span className="panel-problem" data-tone={WARNING_TONE}>
                    <AlertIcon aria-hidden="true" />
                    No email
                  </span>
                  <Button onClick={addContactEmail}>Add email</Button>
                </span>
              )}
            </dd>
          </div>
        )}
        <CostFact event={e} />
      </dl>
      {(showCalendar || (e.meet_url && UPCOMING_STATUSES.includes(e.status))) && <CalendarActions event={e} showCalendar={showCalendar} />}
    </div>
  );
}

function CostFact({ event: e }: { event: EventDetail }) {
  const { cost, overBudget } = e.metrics;
  return (
    <div className="panel-fact" data-tone={overBudget ? ATTENTION_TONE.over_budget : undefined} data-over={overBudget || undefined}>
      <dt>Cost</dt>
      <dd>
        <span className="panel-cost">
          <span className="bold">{money(cost)}</span>
          {e.cost_budget > 0 ? ` of ${money(e.cost_budget)}` : " · No budget set"}
        </span>
        {e.cost_budget > 0 && <Meter value={ratio(cost, e.cost_budget)} label="Budget used" />}
        {overBudget && (
          <span className="panel-problem">
            <AlertIcon aria-hidden="true" />
            {money(cost - e.cost_budget)} over budget
          </span>
        )}
      </dd>
    </div>
  );
}
