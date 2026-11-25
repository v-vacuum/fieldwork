import { day } from "../../format.ts";
import { Button } from "../../ui/controls.tsx";
import { ChevronLeftIcon, ChevronRightIcon } from "../../ui/icons.tsx";
import type { OutsideMatches } from "./model.ts";

/** Links to the nearest matches outside the period showing, so filters can't hide that they exist. */
export function MatchJumps({ outside, onGoTo }: { outside: OutsideMatches; onGoTo: (date: string) => void }) {
  const { earlier, later } = outside;
  if (!earlier.date && !later.date) return null;
  return (
    <div className="cal-jumps">
      {earlier.date && (
        <Button className="cal-jump" aria-label={`${earlier.count} earlier, go to ${day(earlier.date)}`} onClick={() => earlier.date && onGoTo(earlier.date)}>
          <ChevronLeftIcon aria-hidden="true" />
          <span className="tabular">{earlier.count} earlier</span>
        </Button>
      )}
      {later.date && (
        <Button className="cal-jump" aria-label={`${later.count} later, go to ${day(later.date)}`} onClick={() => later.date && onGoTo(later.date)}>
          <span className="tabular">{later.count} later</span>
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

/** Shown over a period that has nothing in it. */
export function NothingHere({
  when,
  filtered,
  outside,
  onGoTo,
  onClear,
}: {
  /** Completes "No events …", like "in June 2027". */
  when: string;
  filtered: boolean;
  outside: OutsideMatches;
  onGoTo: (date: string) => void;
  onClear: () => void;
}) {
  const { earlier, later } = outside;
  const anywhere = earlier.date != null || later.date != null;
  return (
    <div className="cal-nothing" role="status">
      <span className="bold">{filtered ? (anywhere ? `No matches ${when}` : "No events match") : `No events ${when}`}</span>
      <div className="row">
        {earlier.date && (
          <Button onClick={() => earlier.date && onGoTo(earlier.date)}>
            <ChevronLeftIcon aria-hidden="true" />
            {day(earlier.date)}
          </Button>
        )}
        {later.date && (
          <Button onClick={() => later.date && onGoTo(later.date)}>
            {day(later.date)}
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        )}
        {filtered && !anywhere && <Button onClick={onClear}>Clear filters</Button>}
      </div>
    </div>
  );
}
