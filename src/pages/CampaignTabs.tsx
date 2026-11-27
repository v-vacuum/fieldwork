import { useState } from "react";
import type { CampaignDetail, EventSummary, InventoryUsage, LocationPerformance } from "../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, type CostCategory, HEADLINE_KPI_LABEL, isLive, ratio } from "../../shared/domain.ts";
import { api, useAction } from "../api.ts";
import { EventTable } from "../components.tsx";
import { day, DASH, money, num, pct, unitMoney } from "../format.ts";
import { Button, FormError, IconButton, Input } from "../ui/controls.tsx";
import { type Column, Meter, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { PlusIcon, RemoveIcon } from "../ui/icons.tsx";
import { Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";
import { budgetFigure, type Figure, Figures, marginFigure } from "./campaign/Figures.tsx";
import { plural } from "./campaign/work.ts";

export function BudgetTab({ campaign }: { campaign: CampaignDetail }) {
  const m = campaign.metrics;
  const rows = COST_CATEGORIES.map((k) => ({ key: k, actual: campaign.budgetByCategory[k] })).sort((a, b) => b.actual - a.actual);
  const over = campaign.events.filter((e) => e.metrics.overBudget);
  const remaining = campaign.cost_budget - m.cost;
  const columns: Column<{ key: CostCategory; actual: number }>[] = [
    { key: "category", header: "Category", cell: (r) => COST_CATEGORY_LABEL[r.key], footer: "Total" },
    { key: "actual", header: "Cost", numeric: true, cell: (r) => money(r.actual), footer: money(m.cost) },
    { key: "budget", header: "Share of budget", numeric: true, cell: (r) => pct(ratio(r.actual, campaign.cost_budget)), footer: pct(m.budgetUtilization) },
    {
      key: "share",
      header: "Share of cost",
      cell: (r) => (
        <div className="camp-cell-meter">
          <Meter value={ratio(r.actual, m.cost)} label={`${COST_CATEGORY_LABEL[r.key]} share of cost`} />
          <span className="tabular">{pct(ratio(r.actual, m.cost))}</span>
        </div>
      ),
    },
  ];
  const figures: Figure[] = [
    budgetFigure(campaign),
    ...(remaining >= 0 ? [{ label: "Left to spend", value: money(remaining) }] : []),
    { label: "Labour share of cost", value: pct(m.labourPct) },
    { label: "Client pays", value: money(campaign.client_pays) },
    marginFigure(campaign),
  ];
  return (
    <>
      <div className="no-print">
        <Figures label="Budget" figures={figures} />
      </div>
      <Section title="Cost by category">
        <div className="camp-table">
          <Table columns={columns} rows={rows} rowKey={(r) => r.key} caption="Cost by category" />
        </div>
      </Section>
      {over.length > 0 && (
        <Section title={`Events over budget (${over.length})`}>
          <div className="camp-table">
            <EventTable events={over} goal={campaign.primary_goal} />
          </div>
        </Section>
      )}
    </>
  );
}

const inventoryColumns: Column<InventoryUsage>[] = [
  { key: "item", header: "Item", cell: (r) => <span className="bold">{r.item_name}</span> },
  { key: "sent", header: "Sent", numeric: true, cell: (r) => num(r.sent) },
  { key: "used", header: "Used", numeric: true, cell: (r) => num(r.used) },
  { key: "left", header: "Left", numeric: true, cell: (r) => num(r.left) },
];

export function PerformanceTab({ campaign }: { campaign: CampaignDetail }) {
  const r = campaign.metrics.results;
  const ranked = campaign.performance;
  const columns: Column<LocationPerformance>[] = [
    { key: "rank", header: "Rank", cell: (l) => (l.headline == null ? DASH : ranked.indexOf(l) + 1) },
    { key: "store", header: "Store", primary: true, cell: (l) => <span className="nowrap">{l.location_name}</span>, secondary: (l) => `${l.city ? `${l.city} · ` : ""}${l.complete} of ${l.events} complete` },
    {
      key: "headline",
      header: HEADLINE_KPI_LABEL[campaign.primary_goal],
      numeric: true,
      cell: (l) => <span className="bold">{unitMoney(l.headline)}</span>,
    },
    { key: "cost", header: "Cost", numeric: true, cell: (l) => money(l.cost) },
    { key: "interactions", header: "Interactions", numeric: true, cell: (l) => num(l.results.interactions) },
    { key: "samples", header: "Samples", numeric: true, cell: (l) => num(l.results.samples) },
    { key: "leads", header: "Leads", numeric: true, cell: (l) => num(l.results.leads) },
    ...campaign.items.map((item) => ({
      key: `item-${item.id}`,
      header: `${item.name} used`,
      numeric: true,
      cell: (l: LocationPerformance) => num(l.inventory.find((i) => i.item_id === item.id)?.used),
    })),
  ];
  return (
    <>
      <Figures
        label="Results"
        figures={[
          { label: HEADLINE_KPI_LABEL[campaign.primary_goal], value: unitMoney(campaign.metrics.headline) },
          { label: "Interactions", value: num(r.interactions) },
          { label: "Samples", value: num(r.samples) },
          { label: "Leads", value: num(r.leads) },
          ...(r.sales > 0 ? [{ label: "Sales", value: money(r.sales) }] : []),
        ]}
      />
      <Section title="By store">
        <Table
          columns={columns}
          rows={ranked}
          rowKey={(l) => l.location_id}
          rowHref={(l) => `/stores/${l.location_id}`}
          caption="Results by store"
          empty="Stores show up here once their events have results"
        />
      </Section>
    </>
  );
}

export function InventoryTab({ campaign }: { campaign: CampaignDetail }) {
  const [removing, setRemoving] = useState<InventoryUsage | null>(null);
  const removeItem = useAction((itemId: number) => api(`/items/${itemId}`, { method: "DELETE" }));
  const remove = (item: InventoryUsage) => removeItem.mutate(item.item_id, { onSuccess: () => setRemoving(null) });

  return (
    <>
      <Section title="Items">
        {campaign.inventory.length > 0 && (
          <Table
            columns={[
              ...inventoryColumns,
              {
                key: "remove",
                header: <span className="sr-only">Remove</span>,
                numeric: true,
                cell: (i: InventoryUsage) => (
                  <IconButton label={`Remove ${i.item_name}`} onClick={() => (i.sent > 0 ? setRemoving(i) : remove(i))}>
                    <RemoveIcon aria-hidden="true" />
                  </IconButton>
                ),
              },
            ]}
            rows={campaign.inventory}
            rowKey={(i) => i.item_id}
            caption="Items"
          />
        )}
        <AddItem campaignId={campaign.id} first={campaign.inventory.length === 0} />
        {!removing && <FormError error={removeItem.error} />}
      </Section>
      {campaign.items.length > 0 && <Quantities campaign={campaign} />}
      {removing && (
        <Dialog
          open
          onClose={() => setRemoving(null)}
          title={`Remove ${removing.item_name}?`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={removeItem.isPending} onClick={() => remove(removing)}>
                Remove item
              </Button>
            </>
          }
        >
          <p>Deletes the quantities recorded for it, {num(removing.sent)} sent in total.</p>
          <FormError error={removeItem.error} />
        </Dialog>
      )}
    </>
  );
}

function AddItem({ campaignId, first }: { campaignId: number; first: boolean }) {
  const [name, setName] = useState("");
  const addItem = useAction(() => api(`/campaigns/${campaignId}/items`, { body: { name } }));
  return (
    <>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          addItem.mutate(undefined, { onSuccess: () => setName("") });
        }}
      >
        <div className="camp-item-name">
          <Input aria-label="New item" placeholder={first ? "Product cases" : "New item"} required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" disabled={addItem.isPending}>
          <PlusIcon aria-hidden="true" />
          Add item
        </Button>
      </form>
      <FormError error={addItem.error} />
    </>
  );
}

const isQuantity = (text: string) => /^\d*$/.test(text.trim());

function Quantities({ campaign }: { campaign: CampaignDetail }) {
  const toast = useToast();
  /** Edited quantities by "event:item". */
  const [draft, setDraft] = useState<Record<string, string>>({});
  const edited = Object.keys(draft).length;
  const invalid = Object.values(draft).some((v) => !isQuantity(v));
  const save = useAction(() =>
    api("/inventory", {
      method: "PUT",
      body: {
        records: Object.entries(draft).map(([key, value]) => {
          const [eventId, itemId] = key.split(":").map(Number);
          return { event_id: eventId, item_id: itemId, quantity_sent: Number(value || 0) };
        }),
      },
    }),
  );
  const live = campaign.events.filter((e) => isLive(e.status));

  const columns: Column<EventSummary>[] = [
    { key: "event", header: "Event", cell: (e) => <span className="bold">{e.location_name}</span>, secondary: (e) => day(e.date) },
    ...campaign.items.flatMap((item): Column<EventSummary>[] => {
      const recordOf = (e: EventSummary) => campaign.records.find((r) => r.event_id === e.id && r.item_id === item.id);
      return [
        {
          key: `sent-${item.id}`,
          header: `${item.name} sent`,
          numeric: true,
          cell: (e) => {
            const key = `${e.id}:${item.id}`;
            const value = draft[key] ?? String(recordOf(e)?.quantity_sent ?? 0);
            return (
              <input
                className="grid-input"
                inputMode="numeric"
                aria-label={`${item.name} sent to ${e.location_name} on ${e.date}`}
                aria-invalid={!isQuantity(value) || undefined}
                value={value}
                onChange={(ev) => setDraft({ ...draft, [key]: ev.target.value })}
              />
            );
          },
        },
        { key: `left-${item.id}`, header: "Left", numeric: true, cell: (e) => <span className="muted">{num(recordOf(e)?.quantity_left)}</span> },
      ];
    }),
  ];

  return (
    <Section title="Quantity sent per event">
      <Table columns={columns} rows={live} rowKey={(e) => e.id} caption="Quantity sent per event" empty="Add events first" />
      {edited > 0 && (
        <div className="camp-save no-print" role="region" aria-label="Unsaved quantities">
          {invalid ? (
            <p className="field-error" role="alert">
              Use whole numbers of zero or more
            </p>
          ) : (
            <span>{`${plural(edited, "quantity change")} to save`}</span>
          )}
          <FormError error={save.error} />
          <div className="row">
            <Button variant="ghost" onClick={() => setDraft({})}>
              Discard changes
            </Button>
            <Button
              variant="primary"
              disabled={invalid || save.isPending}
              onClick={() =>
                save.mutate(undefined, {
                  onSuccess: () => {
                    setDraft({});
                    toast("Quantities saved.");
                  },
                })
              }
            >
              Save quantities
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}
