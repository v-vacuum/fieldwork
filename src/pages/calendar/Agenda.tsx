import type { EventSummary } from "../../../shared/api.ts";
import { startOfWeek } from "../../../shared/dates.ts";
import { Button } from "../../ui/controls.tsx";
import { PlusIcon } from "../../ui/icons.tsx";
import { EventRow } from "./EventChip.tsx";
import { useDayKeys } from "./grid.ts";
import { campaignTone, dayNumber, fullDay, periodTitle, type PeriodView, plural, weekdayLong, weekdayShort } from "./model.ts";

const MAX_DOTS = 3;

/** The calendar on a phone: days as dots, with the chosen day's events underneath. */
export function Agenda({
  view,
  weeks,
  cursor,
  today,
  eventsOn,
  onGoTo,
  onAdd,
}: {
  view: PeriodView;
  weeks: string[][];
  cursor: string;
  today: string;
  eventsOn: (date: string) => EventSummary[];
  onGoTo: (date: string) => void;
  onAdd: (date: string) => void;
}) {
  const { root, onKeyDown } = useDayKeys(view, cursor, onGoTo);
  const month = cursor.slice(0, 7);
  const listed = eventsOn(cursor);
  return (
    <div className="cal-agenda">
      <div ref={root} role="grid" aria-label={periodTitle(view, cursor)} className="cal-dots" onKeyDown={onKeyDown}>
        <div role="row" className="cal-dots-row">
          {weeks[0].map((date) => (
            <span key={date} role="columnheader" aria-label={weekdayLong(date)} className="small muted">
              {weekdayShort(date).slice(0, 2)}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={startOfWeek(week[0])} role="row" className="cal-dots-row">
            {week.map((date) => {
              const events = eventsOn(date);
              return (
                <div key={date} role="gridcell" aria-selected={date === cursor}>
                  <button
                    type="button"
                    className="cal-dots-day"
                    data-day={date}
                    data-outside={(view === "month" && date.slice(0, 7) !== month) || undefined}
                    tabIndex={date === cursor ? 0 : -1}
                    aria-current={date === today ? "date" : undefined}
                    aria-label={`${fullDay(date)}, ${events.length === 0 ? "no events" : plural(events.length, "event")}`}
                    onClick={() => onGoTo(date)}
                  >
                    <span className="tabular">{dayNumber(date)}</span>
                    <span className="cal-dots-marks" aria-hidden="true">
                      {events.slice(0, MAX_DOTS).map((e) => (
                        <span key={e.id} className="cal-mark" data-tone={campaignTone(e.campaign_id)} />
                      ))}
                      {events.length > MAX_DOTS && <span className="cal-mark-more">+</span>}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <section className="section">
        <div className="spread">
          <h3 aria-live="polite">{fullDay(cursor)}</h3>
          <Button onClick={() => onAdd(cursor)}>
            <PlusIcon aria-hidden="true" />
            Add event
          </Button>
        </div>
        {listed.length === 0 ? (
          <p className="muted">No events</p>
        ) : (
          <ul className="cal-day-list">
            {listed.map((e) => (
              <li key={e.id}>
                <EventRow event={e} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
