import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type { CampaignDetail } from "../../shared/api.ts";
import { BOOKABLE_STATUSES, EVENT_STATUSES, EVENT_STATUS_LABEL, type EventStatus, HEADLINE_KPI_LABEL, ratio } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { EventTable } from "../components.tsx";
import { pct, range, unitMoney } from "../format.ts";
import { Button, Field, FormError, Input, Select } from "../ui/controls.tsx";
import { CampaignStatusBadge, LoadError, Loading, Stat, Stats } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { PageHeader, Section, Tabs, useTab } from "../ui/layout.tsx";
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
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<"book" | "edit" | "duplicate" | null>(null);


  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const c = q.data;
  const m = c.metrics;

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };

  return (
    <>
      {/* Internal figures (margin, confirmation rate) never print: only the report below does. */}
      <div className="contents no-print">
      <PageHeader
        eyebrow={c.client_name}
        title={c.name}
        meta={
          <>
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

      {tab === "events" && <EventsTab campaign={c} selected={selected} setSelected={setSelected} onBook={() => setDialog("book")} />}
      {tab === "budget" && <BudgetTab campaign={c} />}
      {tab === "performance" && <PerformanceTab campaign={c} />}
      {tab === "inventory" && <InventoryTab campaign={c} />}
      {tab === "report" && <ReportView campaign={c} />}

      <BookingDialog
        open={dialog === "book"}
        onClose={() => setDialog(null)}
        campaign={c}
        selected={selected}
        onSent={() => setSelected(new Set())}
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

function EventsTab({
  campaign,
  selected,
  setSelected,
  onBook,
}: {
  campaign: CampaignDetail;
  selected: Set<number>;
  setSelected: (s: Set<number>) => void;
  onBook: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const status = (params.get("status") ?? "") as EventStatus | "";
  const split = useAction(() => api(`/campaigns/${campaign.id}/split-budget`, { method: "POST" }));
  const rows = campaign.events.filter((e) => !status || e.status === status);
  const counts = new Map<EventStatus, number>();
  for (const e of campaign.events) counts.set(e.status, (counts.get(e.status) ?? 0) + 1);

  const open = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key === "status" });
  };

  const toggle = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  return (
    <Section
      title={`Events (${campaign.events.length})`}
      actions={
        <>
          {selected.size > 0 && <Button onClick={onBook}>Request {selected.size} selected</Button>}
          <Button
            disabled={split.isPending || campaign.events.length === 0}
            onClick={() => split.mutate(undefined, { onSuccess: () => toast("Cost budget split evenly across events.") })}
          >
            Split budget evenly
          </Button>
          <Button onClick={() => open("add", "import")}>Import CSV</Button>
          <Button variant="primary" onClick={() => open("add", "event")}>
            Add event
          </Button>
        </>
      }
    >
      <div className="row">
        <Field label="Status">
          {(p) => (
            <Select {...p} value={status} onChange={(e) => open("status", e.target.value || null)}>
              <option value="">All ({campaign.events.length})</option>
              {EVENT_STATUSES.filter((s) => counts.has(s)).map((s) => (
                <option key={s} value={s}>
                  {EVENT_STATUS_LABEL[s]} ({counts.get(s)})
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <FormError error={split.error} />
      <EventTable
        events={rows}
        selectable
        selected={selected}
        onToggle={toggle}
        empty={campaign.events.length === 0 ? "No events yet. Import a CSV or add one." : "No events with this status."}
      />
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
  selected: Set<number>;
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
        Each location contact gets an email with the event details, a calendar invite and confirm / decline buttons. Status updates here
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
        {(p) => <Input {...p} type="date" required value={start} onChange={(e) => setStart(e.target.value)} />}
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
