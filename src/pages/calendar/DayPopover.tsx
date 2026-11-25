import { Popover as BasePopover } from "@base-ui/react/popover";
import { useState } from "react";
import type { EventSummary } from "../../../shared/api.ts";
import { Button } from "../../ui/controls.tsx";
import { PlusIcon } from "../../ui/icons.tsx";
import { POPUP_POSITION } from "../../ui/portal.tsx";
import { EventRow } from "./EventChip.tsx";
import { fullDay } from "./model.ts";

/** A day to show, and the element its popover points at. */
export type OpenDay = { date: string; anchor: HTMLElement };

/** Everything on one day, and a way to add to it. */
export function DayPopover({
  day,
  eventsOn,
  onClose,
  onAdd,
}: {
  day: OpenDay | null;
  eventsOn: (date: string) => EventSummary[];
  onClose: () => void;
  onAdd: (date: string) => void;
}) {
  // Keeps its content while it fades out.
  const [shown, setShown] = useState(day);
  if (day && day !== shown) setShown(day);
  const events = shown ? eventsOn(shown.date) : [];
  return (
    <BasePopover.Root open={day != null} onOpenChange={(open) => !open && onClose()}>
      <BasePopover.Portal>
        <BasePopover.Positioner {...POPUP_POSITION} anchor={shown?.anchor} side="right" align="start">
          {shown && (
            <BasePopover.Popup className="popup cal-day" aria-label={fullDay(shown.date)}>
              <h3>{fullDay(shown.date)}</h3>
              {events.length > 0 && (
                <ul className="cal-day-list">
                  {events.map((e) => (
                    <li key={e.id}>
                      <EventRow event={e} onOpen={onClose} />
                    </li>
                  ))}
                </ul>
              )}
              <Button onClick={() => onAdd(shown.date)}>
                <PlusIcon aria-hidden="true" />
                Add event
              </Button>
            </BasePopover.Popup>
          )}
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
