import { useState } from "react";
import type { CampaignDetail, EventSummary, InventoryUsage, LocationPerformance } from "../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, type CostCategory, HEADLINE_KPI_LABEL, ratio } from "../../shared/domain.ts";
import { api, useAction } from "../api.ts";
import { EventTable, HeadlineValue } from "../components.tsx";
import { day, money, num, pct } from "../format.ts";
import { Button, Field, FormError, Input } from "../ui/controls.tsx";
import { type Column, Meter, Stat, Stats, Table } from "../ui/data.tsx";
import { Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";

export function BudgetTab({ campaign }: { campaign: CampaignDetail }) {
  const m = campaign.metrics;
  const rows = COST_CATEGORIES.map((k) => ({ key: k, actual: campaign.budgetByCategory[k] })).sort((a, b) => b.actual - a.actual);
  const over = campaign.events.filter((e) => e.metrics.overBudget);
  const columns: Column<{ key: CostCategory; actual: number }>[] = [
    { key: "category", header: "Category", cell: (r) => COST_CATEGORY_LABEL[r.key], footer: "Total" },
    { key: "actual", header: "Actual", numeric: true, cell: (r) => money(r.actual), footer: money(m.cost) },
    { key: "share", header: "Share of cost", numeric: true, cell: (r) => pct(ratio(r.actual, m.cost)) },
    {
      key: "budget",
      header: "Share of budget",
      numeric: true,
      cell: (r) => pct(ratio(r.actual, campaign.cost_budget)),
      footer: pct(m.budgetUtilization),
    },
    { key: "bar", header: <span className="sr-only">Share</span>, cell: (r) => <Meter value={ratio(r.actual, m.cost)} label={`${COST_CATEGORY_LABEL[r.key]} share`} /> },
  ];
  return (
    <>
      <Stats>
        <Stat label="Cost budget" value={money(campaign.cost_budget)} />
        <Stat label="Committed cost" value={money(m.cost)} hint="Includes labour scheduled for upcoming events" />
        <Stat label="Remaining" value={money(campaign.cost_budget - m.cost)} />
        <Stat label="Labour cost %" value={pct(m.labourPct)} />
      </Stats>
      <Section title="Cost by category" actions={<span className="small muted">Highest cost first</span>}>
        <Table columns={columns} rows={rows} rowKey={(r) => r.key} />
      </Section>
      <Section title={`Events over budget (${over.length})`}>
        <EventTable events={over} empty="No events are over budget." />
      </Section>
    </>
  );
}

const inventoryColumns: Column<InventoryUsage>[] = [
  { key: "item", header: "Item", cell: (r) => r.item_name },
  { key: "sent", header: "Sent", numeric: true, cell: (r) => num(r.sent) },
  { key: "used", header: "Used", numeric: true, cell: (r) => num(r.used) },
  { key: "left", header: "Left", numeric: true, cell: (r) => num(r.left) },
];

export function PerformanceTab({ campaign }: { campaign: CampaignDetail }) {
  const r = campaign.metrics.results;
  const columns: Column<LocationPerformance>[] = [
    { key: "rank", header: "#", cell: (l) => campaign.performance.indexOf(l) + 1 },
    { key: "location", header: "Location", cell: (l) => <span className="bold">{l.location_name}</span> },
    { key: "city", header: "City", cell: (l) => l.city },
    { key: "events", header: "Complete", numeric: true, cell: (l) => `${l.complete}/${l.events}` },
    { key: "cost", header: "Cost", numeric: true, cell: (l) => money(l.cost) },
    { key: "interactions", header: "Interactions", numeric: true, cell: (l) => num(l.results.interactions) },
    { key: "samples", header: "Samples", numeric: true, cell: (l) => num(l.results.samples) },
    { key: "leads", header: "Leads", numeric: true, cell: (l) => num(l.results.leads) },
    {
      key: "used",
      header: "Inventory used",
      numeric: true,
      cell: (l) => (l.inventory.length === 0 ? "—" : l.inventory.map((i) => `${num(i.used)} ${i.item_name.toLowerCase()}`).join(", ")),
    },
    {
      key: "headline",
      header: HEADLINE_KPI_LABEL[campaign.primary_goal],
      numeric: true,
      cell: (l) => <HeadlineValue goal={campaign.primary_goal} value={l.headline} />,
    },
  ];
  return (
    <>
      <Stats>
        <Stat label="Interactions" value={num(r.interactions)} />
        <Stat label="Samples distributed" value={num(r.samples)} />
        <Stat label="Leads" value={num(r.leads)} />
        <Stat label="Sales" value={r.sales > 0 ? money(r.sales) : "—"} />
      </Stats>
      <Section title="By location" actions={<span className="small muted">Best to worst {HEADLINE_KPI_LABEL[campaign.primary_goal].toLowerCase()}</span>}>
        <Table columns={columns} rows={campaign.performance} rowKey={(l) => l.location_id} empty="Results show up once events are closed out." />
      </Section>
      <Section title="Inventory used">
        <Table columns={inventoryColumns} rows={campaign.inventory} rowKey={(i) => i.item_id} empty="No inventory items on this campaign." />
      </Section>
    </>
  );
}

export function InventoryTab({ campaign }: { campaign: CampaignDetail }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const addItem = useAction(() => api(`/campaigns/${campaign.id}/items`, { body: { name } }));
  const removeItem = useAction((itemId: number) => api(`/items/${itemId}`, { method: "DELETE" }));
  const [draft, setDraft] = useState<Record<string, string>>({});
  const invalidKeys = Object.entries(draft)
    .filter(([, v]) => !/^\d+$/.test(v.trim() || "0"))
    .map(([k]) => k);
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
  const live = campaign.events.filter((e) => e.status !== "cancelled");
  const sentFor = (e: EventSummary, itemId: number) =>
    campaign.records.find((r) => r.event_id === e.id && r.item_id === itemId);

  const columns: Column<EventSummary>[] = [
    { key: "event", header: "Event", cell: (e) => <span className="bold">{e.location_name}</span> },
    { key: "date", header: "Date", cell: (e) => day(e.date) },
    ...campaign.items.map((item) => ({
      key: `item-${item.id}`,
      header: `${item.name} sent / left`,
      numeric: true,
      cell: (e: EventSummary) => {
        const rec = sentFor(e, item.id);
        const key = `${e.id}:${item.id}`;
        return (
          <span className="row row-end">
            <input
              className="grid-input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              aria-label={`${item.name} sent to ${e.location_name} on ${e.date}`}
              aria-invalid={invalidKeys.includes(key) || undefined}
              value={draft[key] ?? String(rec?.quantity_sent ?? 0)}
              onChange={(ev) => setDraft({ ...draft, [key]: ev.target.value })}
            />
            <span className="muted">/ {num(rec?.quantity_left)}</span>
          </span>
        );
      },
    })),
  ];

  return (
    <>
      <Section title="Items">
        <form
          className="row row-bottom"
          onSubmit={(e) => {
            e.preventDefault();
            addItem.mutate(undefined, { onSuccess: () => setName("") });
          }}
        >
          <Field label="New item" hint="For example: product cases, promo materials">
            {(p) => <Input {...p} required value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Button type="submit" disabled={addItem.isPending}>
            Add item
          </Button>
        </form>
        <FormError error={addItem.error ?? removeItem.error} />
        <Table
          columns={[
            ...inventoryColumns,
            {
              key: "remove",
              header: <span className="sr-only">Remove</span>,
              cell: (i: InventoryUsage) => (
                <Button variant="ghost" onClick={() => removeItem.mutate(i.item_id)} aria-label={`Remove ${i.item_name}`}>
                  Remove
                </Button>
              ),
            },
          ]}
          rows={campaign.inventory}
          rowKey={(i) => i.item_id}
          empty="Add the items you send to each event."
        />
      </Section>
      {campaign.items.length > 0 && (
        <Section
          title="Quantity sent per event"
          actions={
            <Button
              variant="primary"
              disabled={Object.keys(draft).length === 0 || invalidKeys.length > 0 || save.isPending}
              onClick={() =>
                save.mutate(undefined, {
                  onSuccess: () => {
                    setDraft({});
                    toast("Inventory saved.");
                  },
                })
              }
            >
              Save quantities
            </Button>
          }
        >
          <p className="small muted">Enter what goes out before each event. Quantity left is recorded at close-out.</p>
          {invalidKeys.length > 0 && (
            <p className="field-error" role="alert">
              Quantities must be whole numbers of zero or more. Fix the highlighted cells to save.
            </p>
          )}
          <FormError error={save.error} />
          <Table columns={columns} rows={live} rowKey={(e) => e.id} empty="Add events first." />
        </Section>
      )}
    </>
  );
}
