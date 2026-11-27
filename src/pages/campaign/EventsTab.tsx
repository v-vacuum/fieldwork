import type { CampaignDetail, EventSummary } from "../../../shared/api.ts";
import { isLive } from "../../../shared/domain.ts";
import { EventTable } from "../../components.tsx";
import { eventFilterDefs, eventSearchText } from "../../eventFilters.ts";
import { money } from "../../format.ts";
import { Button, IconButton } from "../../ui/controls.tsx";
import type { Selection } from "../../ui/data.tsx";
import { FilterBar } from "../../ui/FilterBar.tsx";
import { type FilterDef, useFilters } from "../../ui/filters.ts";
import { DownloadIcon, MoneyIcon, MoreIcon, PlusIcon, SendIcon, UploadIcon } from "../../ui/icons.tsx";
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

function filterGuidance(values: Record<string, unknown>): string | null {
  if (values[STAFF_FILTER_KEY] === STAFF_FILTER.none) {
    return "Showing events without staff — click any row to assign staff in the side panel.";
  }
  const statuses = Array.isArray(values.status) ? values.status : [];
  if (statuses.includes("no_response")) {
    return "Click any event row to resend the booking request or mark it confirmed manually.";
  }
  if (statuses.includes("declined")) {
    return "Click any declined event row to pick a new date or store and resend the request.";
  }
  return null;
}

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
  const live = campaign.events.filter((e) => isLive(e.status));
  const allocatedBudget = live.reduce((sum, e) => sum + e.cost_budget, 0);
  const needsBudgetSplit = live.length > 0 && campaign.cost_budget > 0 && allocatedBudget === 0;
  const guidance = filterGuidance(filters.values);

  if (campaign.events.length === 0) {
    return (
      <div className="camp-onboarding no-print">
        <div className="camp-onboarding-head">
          <h2>Get started with {campaign.name}</h2>
          <p className="muted">
            Add your {campaign.planned_event_count > 0 ? `${campaign.planned_event_count} planned ` : ""}events to start booking stores, assigning staff, and tracking results.
          </p>
        </div>
        <ol className="camp-onboarding-steps">
          <li>
            <span className="camp-onboarding-num" aria-hidden="true">1</span>
            <div>
              <strong>Add or import events</strong>
              <p className="small muted">Upload a CSV schedule or add events one at a time.</p>
            </div>
          </li>
          <li>
            <span className="camp-onboarding-num" aria-hidden="true">2</span>
            <div>
              <strong>Split cost budget</strong>
              <p className="small muted">Allocate {money(campaign.cost_budget)} evenly across events in one click.</p>
            </div>
          </li>
          <li>
            <span className="camp-onboarding-num" aria-hidden="true">3</span>
            <div>
              <strong>Send booking requests</strong>
              <p className="small muted">Email store contacts with one-click confirm / decline links.</p>
            </div>
          </li>
        </ol>
        <div className="camp-onboarding-actions">
          <Button variant="primary" onClick={onImport}>
            <UploadIcon aria-hidden="true" />
            Import events CSV
          </Button>
          <Button onClick={onAdd}>
            <PlusIcon aria-hidden="true" />
            Add first event
          </Button>
        </div>
        <a className="small muted camp-template-link" href="/events-template.csv" download>
          <DownloadIcon aria-hidden="true" />
          Download sample CSV template
        </a>
      </div>
    );
  }

  return (
    <>
      {needsBudgetSplit && (
        <div className="camp-callout no-print" role="region" aria-label="Budget allocation">
          <div className="camp-callout-text">
            <strong>Event budgets aren&apos;t allocated yet</strong>
            <span className="small muted">
              {money(0)} of {money(campaign.cost_budget)} assigned across {plural(live.length, "event")}.
            </span>
          </div>
          <Button onClick={onSplit}>
            <MoneyIcon aria-hidden="true" />
            Split evenly ({money(campaign.cost_budget / live.length)}/event)
          </Button>
        </div>
      )}

      <FilterBar filters={filters} searchLabel="Search events" count={plural(rows.length, "event")}>
        <Button onClick={onAdd}>
          <PlusIcon aria-hidden="true" />
          Add event
        </Button>
        <Button onClick={onImport}>
          <UploadIcon aria-hidden="true" />
          Import CSV
        </Button>
        <Menu
          trigger={
            <IconButton label="More event actions" variant="secondary">
              <MoreIcon aria-hidden="true" />
            </IconButton>
          }
          items={[{ kind: "action", label: "Split budget evenly", icon: <MoneyIcon aria-hidden="true" />, onSelect: onSplit }]}
        />
      </FilterBar>

      {guidance && (
        <p className="camp-filter-hint small muted no-print" role="status">
          {guidance}
        </p>
      )}

      <div className="camp-table">
        <EventTable events={rows} goal={campaign.primary_goal} selection={selection} />
      </div>

      {rows.length > 0 && (
        <p className="camp-table-hint small muted no-print">
          Click any event row to assign staff, edit details, or log expenses. Use checkboxes to send booking requests in bulk.
        </p>
      )}

      <SelectionBar count={selection.selected.size} noun="event" onClear={selection.clear}>
        <Button variant="primary" disabled={requestable.length === 0} onClick={() => onBook(requestable.map((e) => e.id))}>
          <SendIcon aria-hidden="true" />
          {requestable.length === 0 ? "None can be requested" : `Request ${plural(requestable.length, "booking")}`}
        </Button>
      </SelectionBar>
    </>
  );
}
