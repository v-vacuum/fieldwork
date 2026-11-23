import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { CampaignDetail } from "../../shared/api.ts";
import { BOOKABLE_STATUSES, HEADLINE_KPI_LABEL, ratio } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { EventTable } from "../components.tsx";
import { eventFilterDefs, eventSearchText } from "../eventFilters.ts";
import { pct, range, unitMoney } from "../format.ts";
import { Button, Field, FormError } from "../ui/controls.tsx";
import { CampaignStatusBadge, LoadError, Loading, type Selection, Stat, Stats, useSelection } from "../ui/data.tsx";
import { DatePicker } from "../ui/DatePicker.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { useFilters } from "../ui/filters.ts";
import { SendIcon } from "../ui/icons.tsx";
import { PageHeader, Section, Tabs, useTab } from "../ui/layout.tsx";
import { useLiveSearchParams } from "../ui/searchParams.ts";
import { SelectionBar } from "../ui/SelectionBar.tsx";
import { useToast } from "../ui/Toast.tsx";
import { BudgetTab, InventoryTab, PerformanceTab } from "./CampaignTabs.tsx";
import { CampaignWorkflow, campaignSteps } from "./CampaignWorkflow.tsx";
import { AddEventDialog, ImportDialog } from "./EventDialogs.tsx";
import { CampaignFields, campaignToForm, toPayload } from "./NewCampaignPage.tsx";
import { ReportView } from "./ReportView.tsx";

const TABS = ["events", "budget", "performance", "inventory", "report"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  events: "Events",
  budget: "Budget",
  performance: "Performance",
  inventory: "Inventory",
  report: "Report",
};

export function CampaignPage() {
  const { id } = useParams();
  const q = useApi<CampaignDetail>(`/campaigns/${id}`);
  const tab = useTab(TABS);
  const [params, updateParams] = useLiveSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const selection = useSelection();
  const [dialog, setDialog] = useState<"book" | "edit" | "duplicate" | null>(null);


  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const c = q.data;
  const m = c.metrics;

  const setParam = (key: string, value: string | null) =>
    updateParams((next) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });

  return (
    <>
      {/* Internal figures (margin, confirmation rate) never print: only the report below does. */}
      <div className="contents no-print">
      <PageHeader
        back={{ to: "/campaigns", label: "Campaigns" }}
        title={c.name}
        meta={
          <>
            <span>{c.client_name}</span>
            <span>{range(c.start_date, c.end_date)}</span>
            <CampaignStatusBadge status={c.status} />
          </>
        }
        actions={
          <>
            <Button onClick={() => setDialog("edit")}>Edit</Button>
            <Button onClick={() => setDialog("duplicate")}>Duplicate</Button>
            <Button onClick={() => setDialog("book")}>Send booking requests</Button>
            <Button variant="primary" onClick={() => setParam("tab", "report")}>
              Generate report
            </Button>
          </>
        }
      />

      <Stats>
        <Stat label="Completion" value={pct(m.completion)} hint={`${m.completeEvents} of ${m.plannedEvents} planned events`} />
        <Stat label="Confirmation rate" value={pct(m.confirmationRate)} hint={`${m.confirmedEver} of ${m.requestedEver} requested`} />
        <Stat label="Budget used" value={pct(m.budgetUtilization)} />
        <Stat label={HEADLINE_KPI_LABEL[c.primary_goal]} value={unitMoney(m.headline)} hint="Completed events only" />
        <Stat
          label="Margin to date"
          value={pct(m.profitMargin)}
          hint={`Planned ${pct(ratio(c.client_pays - c.cost_budget, c.client_pays))} at full budget`}
        />
      </Stats>
      <CampaignWorkflow steps={campaignSteps(c, { openImport: () => setParam("add", "import"), openBooking: () => setDialog("book") })} />
      </div>

      <Tabs tabs={TABS} labels={TAB_LABEL} current={tab} />

      {tab === "events" && <EventsTab campaign={c} selection={selection} onBook={() => setDialog("book")} />}
      {tab === "budget" && <BudgetTab campaign={c} />}
      {tab === "performance" && <PerformanceTab campaign={c} />}
      {tab === "inventory" && <InventoryTab campaign={c} />}
      {tab === "report" && <ReportView campaign={c} />}

      <BookingDialog
        open={dialog === "book"}
        onClose={() => setDialog(null)}
        campaign={c}
        selected={selection.selected}
        onSent={selection.clear}
      />
      {dialog === "edit" && <EditCampaignDialog open onClose={() => setDialog(null)} campaign={c} />}
      {dialog === "duplicate" && (
        <DuplicateDialog
          campaign={c}
          onClose={() => setDialog(null)}
          onDone={(newId) => {
            toast("Campaign duplicated as a draft. Its events are unscheduled.");
            navigate(`/campaigns/${newId}`);
          }}
        />
      )}
      <AddEventDialog open={params.get("add") === "event"} onClose={() => setParam("add", null)} campaign={c} />
      <ImportDialog open={params.get("add") === "import"} onClose={() => setParam("add", null)} campaign={c} />
    </>
  );
}

const EVENT_FILTERS = ["status", "date", "location", "cost", "budget"] as const;

function EventsTab({ campaign, selection, onBook }: { campaign: CampaignDetail; selection: Selection; onBook: () => void }) {
  const [, updateParams] = useLiveSearchParams();
  const toast = useToast();
  const split = useAction(() => api(`/campaigns/${campaign.id}/split-budget`, { method: "POST" }));
  const filters = useFilters(eventFilterDefs(campaign.events, EVENT_FILTERS), eventSearchText);
  const rows = filters.apply(campaign.events);
  const bookable = campaign.events.filter((e) => selection.selected.has(e.id) && BOOKABLE_STATUSES.includes(e.status)).length;

  const openAdd = (value: "import" | "event") => updateParams((next) => next.set("add", value));

  return (
    <Section
      title={`Events (${campaign.events.length})`}
      actions={
        <>
          <Button
            disabled={split.isPending || campaign.events.length === 0}
            onClick={() => split.mutate(undefined, { onSuccess: () => toast("Cost budget split evenly across events.") })}
          >
            Split budget evenly
          </Button>
          <Button onClick={() => openAdd("import")}>Import CSV</Button>
          <Button variant="primary" onClick={() => openAdd("event")}>
            Add event
          </Button>
        </>
      }
    >
      <FilterBar filters={filters} searchLabel="Search events" count={`${rows.length} event${rows.length === 1 ? "" : "s"}`} />
      <FormError error={split.error} />
      <EventTable
        events={rows}
        selection={selection}
        empty={campaign.events.length === 0 ? "No events yet. Import a CSV or add one." : "No events match."}
      />
      <SelectionBar count={selection.selected.size} noun="event" onClear={selection.clear}>
        <Button variant="primary" disabled={bookable === 0} onClick={onBook}>
          <SendIcon aria-hidden="true" />
          {bookable === 0 ? "None can be requested" : `Request ${bookable} booking${bookable === 1 ? "" : "s"}`}
        </Button>
      </SelectionBar>
    </Section>
  );
}

function BookingDialog({
  open,
  onClose,
  campaign,
  selected,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  campaign: CampaignDetail;
  selected: ReadonlySet<number>;
  onSent: () => void;
}) {
  const toast = useToast();
  const bookable = campaign.events.filter((e) => selected.has(e.id) && BOOKABLE_STATUSES.includes(e.status));
  const unscheduled = campaign.events.filter((e) => e.status === "unscheduled");
  const targets = selected.size > 0 ? bookable : unscheduled;
  const send = useAction(() =>
    api<{ sent: number }>(`/campaigns/${campaign.id}/booking-requests`, {
      body: selected.size > 0 ? { event_ids: bookable.map((e) => e.id) } : {},
    }),
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Send booking requests"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={targets.length === 0 || send.isPending}
            onClick={() =>
              send.mutate(undefined, {
                onSuccess: (r) => {
                  toast(`Sent ${r.sent} booking request${r.sent === 1 ? "" : "s"}.`);
                  onSent();
                  onClose();
                },
              })
            }
          >
            {send.isPending ? "Sending…" : `Send ${targets.length} request${targets.length === 1 ? "" : "s"}`}
          </Button>
        </>
      }
    >
      <p>
        {selected.size > 0
          ? `${bookable.length} of the ${selected.size} selected events can be requested. Confirmed, past and completed events are skipped.`
          : `Every unscheduled event in this campaign (${unscheduled.length}) gets a request.`}
      </p>
      <p className="muted">
        Each store contact gets an email with the event details, a calendar invite and confirm / decline buttons. Status updates here
        when they answer. They get a reminder the day before.
      </p>
      <FormError error={send.error} />
    </Dialog>
  );
}

function DuplicateDialog({ campaign, onClose, onDone }: { campaign: CampaignDetail; onClose: () => void; onDone: (id: number) => void }) {
  const [start, setStart] = useState(campaign.start_date);
  const duplicate = useAction(() => api<{ id: number }>(`/campaigns/${campaign.id}/duplicate`, { body: { start_date: start } }));
  const shiftDays = Math.round((Date.parse(start) - Date.parse(campaign.start_date)) / 86_400_000);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Duplicate campaign"
      subtitle={campaign.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!start || duplicate.isPending} onClick={() => duplicate.mutate(undefined, { onSuccess: (r) => onDone(r.id) })}>
            Duplicate
          </Button>
        </>
      }
    >
      <p className="muted">
        Copies the campaign, its {campaign.events.filter((e) => e.status !== "cancelled").length} events and inventory items as a draft. Staff,
        costs and results aren’t copied.
      </p>
      <Field label="New start date" hint={shiftDays === 0 ? "Events keep their dates" : `Every event moves ${Math.abs(shiftDays)} days ${shiftDays > 0 ? "later" : "earlier"}`}>
        {(p) => <DatePicker {...p} required value={start} onChange={setStart} />}
      </Field>
      <FormError error={duplicate.error} />
    </Dialog>
  );
}

function EditCampaignDialog({ open, onClose, campaign }: { open: boolean; onClose: () => void; campaign: CampaignDetail }) {
  const [values, setValues] = useState(() => campaignToForm(campaign));
  const toast = useToast();
  const save = useAction(() => api(`/campaigns/${campaign.id}`, { method: "PATCH", body: toPayload(values) }));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit campaign"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-campaign" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="edit-campaign"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, {
            onSuccess: () => {
              toast("Campaign saved. KPIs recalculated.");
              onClose();
            },
          });
        }}
      >
        <CampaignFields values={values} onChange={setValues} allowNewClient={false} />
      </form>
      <FormError error={save.error} />
    </Dialog>
  );
}
