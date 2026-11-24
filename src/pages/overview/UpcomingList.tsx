import { Link } from "react-router";
import type { EventSummary } from "../../../shared/api.ts";
import { day, timeRange } from "../../format.ts";
import { EventStatusBadge } from "../../ui/data.tsx";
import { daysBetween, relativeDay } from "./dates.ts";

/** Within this many days the relative name is the quicker read ("Tomorrow"). */
const NAMED_DAYS = 1;

export function UpcomingList({ events, today }: { events: EventSummary[]; today: string }) {
  if (events.length === 0) return <p className="tile-empty">No events in the next 7 days.</p>;
  const days = [...new Set(events.map((e) => e.date))];
  return days.map((date) => (
    <section key={date} className="day-group" aria-label={day(date)}>
      <h3 className="day-head">
        {day(date)}
        {daysBetween(today, date) <= NAMED_DAYS && <span className="day-name">{relativeDay(today, date)}</span>}
      </h3>
      <ul className="rows">
        {events
          .filter((e) => e.date === date)
          .map((e) => (
            <li key={e.id}>
              <Link to={{ search: `?event=${e.id}` }} className="row-link upcoming-row">
                <span className="upcoming-time">{timeRange(e.start_time, e.end_time)}</span>
                <span className="row-main">
                  <span className="row-title">{e.location_name}</span>
                  <span className="row-sub">{e.campaign_name}</span>
                </span>
                <EventStatusBadge status={e.status} />
              </Link>
            </li>
          ))}
      </ul>
    </section>
  ));
}
