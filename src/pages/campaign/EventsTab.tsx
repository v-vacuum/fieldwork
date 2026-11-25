import type { CampaignDetail, EventSummary } from "../../../shared/api.ts";
import { EventTable } from "../../components.tsx";
import { eventFilterDefs, eventSearchText } from "../../eventFilters.ts";
import { Button, IconButton } from "../../ui/controls.tsx";
import type { Selection } from "../../ui/data.tsx";
import { FilterBar } from "../../ui/FilterBar.tsx";
import { type FilterDef, useFilters } from "../../ui/filters.ts";
import { MoneyIcon, MoreIcon, PlusIcon, SendIcon, UploadIcon } from "../../ui/icons.tsx";
import { Menu } from "../../ui/Popover.tsx";
import { SelectionBar } from "../../ui/SelectionBar.tsx";
import { canRequest, plural, STAFF_FILTER, STAFF_FILTER_KEY } from "./work.ts";

const EVENT_FILTERS = ["status", "date", "location", "cost", "budget"] as const;

const staffFilter: FilterDef<EventSummary> = {
  kind: "single",
  key: STAFF_FILTER_KEY,
  label: "Staff",
  options: [
    { value: STAFF_FILTER.none, label: "No staff" },
    { value: STAFF_FILTER.assigned, label: "Assigned" },
  ],
  get: (e) => (e.metrics.staffCount === 0 ? STAFF_FILTER.none : STAFF_FILTER.assigned),
};

export function EventsTab({
  campaign,
  today,
  selection,
  onAdd,
  onImport,
  onSplit,
  onBook,
}: {
  campaign: CampaignDetail;
  today: string;
  selection: Selection;
  onAdd: () => void;
  onImport: () => void;
  onSplit: () => void;
  onBook: (eventIds: number[]) => void;
}) {
  const filters = useFilters([...eventFilterDefs(campaign.events, EVENT_FILTERS), staffFilter], eventSearchText);
  const rows = filters.apply(campaign.events);
  const requestable = campaign.events.filter((e) => selection.selected.has(e.id) && canRequest(e, today));

  return (
    <>
      <FilterBar filters={filters} searchLabel="Search events" count={plural(rows.length, "event")}>
        <Button onClick={onAdd}>
          <PlusIcon aria-hidden="true" />
          Add event
        </Button>
        <Menu
          trigger={
            <IconButton label="More event actions" variant="secondary">
              <MoreIcon aria-hidden="true" />
            </IconButton>
          }
          items={[
            { kind: "action", label: "Import CSV", icon: <UploadIcon aria-hidden="true" />, onSelect: onImport },
            { kind: "action", label: "Split budget evenly", icon: <MoneyIcon aria-hidden="true" />, onSelect: onSplit },
          ]}
        />
      </FilterBar>
      <EventTable events={rows} selection={selection} />
      <SelectionBar count={selection.selected.size} noun="event" onClear={selection.clear}>
        <Button variant="primary" disabled={requestable.length === 0} onClick={() => onBook(requestable.map((e) => e.id))}>
          <SendIcon aria-hidden="true" />
          {requestable.length === 0 ? "None can be requested" : `Request ${plural(requestable.length, "booking")}`}
        </Button>
      </SelectionBar>
    </>
  );
}
