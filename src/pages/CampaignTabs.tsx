import { useState } from "react";
import { Link } from "react-router";
import type { CampaignDetail, EventSummary, InventoryUsage, LocationPerformance } from "../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, type CostCategory, HEADLINE_KPI_LABEL, isLive, ratio } from "../../shared/domain.ts";
import { api, useAction } from "../api.ts";
import { EventTable } from "../components.tsx";
import { day, DASH, money, num, pct, unitMoney } from "../format.ts";
import { Button, ButtonLink, FormError, IconButton, Input } from "../ui/controls.tsx";
import { type Column, Meter, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { ChevronRightIcon, CloseOutIcon, EditIcon, MoneyIcon, PlusIcon, RemoveIcon } from "../ui/icons.tsx";
import { Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";
import { type Figure, Figures } from "./campaign/Figures.tsx";
import { plural } from "./campaign/work.ts";

export function BudgetTab({ campaign, onSplit, onEdit }: { campaign: CampaignDetail; onSplit: () => void; onEdit: () => void }) {
  const m = campaign.metrics;
  const rows = COST_CATEGORIES.map((k) => ({ key: k, actual: campaign.budgetByCategory[k] })).sort((a, b) => b.actual - a.actual);
  const over = campaign.events.filter((e) => e.metrics.overBudget);
  const liveCount = campaign.events.filter((e) => isLive(e.status)).length;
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
    remaining >= 0
      ? { label: "Left to spend", value: money(remaining), hint: campaign.cost_budget > 0 ? `of ${money(campaign.cost_budget)} budget` : undefined }
      : { label: "Over campaign budget", value: money(-remaining), problem: "Exceeds cost budget" },
    { label: "Labour share of cost", value: pct(m.labourPct), hint: m.cost === 0 ? "After staff assigned" : undefined },
    { label: "Client pays", value: money(campaign.client_pays) },
    {
      label: "Events over budget",
      value: over.length,
      of: liveCount > 0 ? `of ${liveCount}` : undefined,
      problem: over.length > 0 ? "Review events below" : undefined,
    },
  ];
  return (
    <>
      <div className="no-print">
        <Figures label="Budget breakdown" figures={figures} />
      </div>
      <Section
        title="Cost by category"
        actions={
          <>
            <Button
              disabled={liveCount === 0}
              title={liveCount === 0 ? "Add events before splitting the budget" : "Replace each event's budget with an equal share"}
              onClick={onSplit}
            >
              <MoneyIcon aria-hidden="true" />
              Split budget evenly
            </Button>
            <Button onClick={onEdit}>
              <EditIcon aria-hidden="true" />
              Edit campaign budget
            </Button>
          </>
        }
      >
        <div className="camp-table">
          <Table columns={columns} rows={rows} rowKey={(r) => r.key} caption="Cost by category" />
        </div>
      </Section>
      {over.length > 0 && (
        <Section title={`Events over budget (${over.length})`}>
          <p className="camp-tab-hint small muted no-print">Click any event row to review staff hours or expenses in the side panel.</p>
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
  const needsResultsCount = campaign.events.filter((e) => e.status === "needs_results").length;
  const columns: Column<LocationPerformance>[] = [
    { key: "rank", header: "Rank", cell: (l) => (l.headline == null ? DASH : ranked.indexOf(l) + 1) },
    {
      key: "store",
      header: "Store",
      primary: true,
      cell: (l) => <span className="nowrap">{l.location_name}</span>,
      secondary: (l) => `${l.city ? `${l.city} · ` : ""}${l.complete} of ${l.events} complete`,
    },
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
    {
      key: "open",
      header: <span className="sr-only">Open store</span>,
      cell: () => <ChevronRightIcon className="camp-open" aria-hidden="true" />,
    },
  ];

  if (campaign.metrics.completeEvents === 0) {
    return (
      <div className="camp-empty-card no-print">
        <h2>No store performance data yet</h2>
        <p className="muted">
          Performance compares {HEADLINE_KPI_LABEL[campaign.primary_goal].toLowerCase()}, totals, and inventory used across stores once events are closed out.
        </p>
        <div className="row">
          {needsResultsCount > 0 ? (
            <ButtonLink variant="primary" to={`/close-out?campaign=${campaign.id}`}>
              <CloseOutIcon aria-hidden="true" />
              Enter results ({needsResultsCount})
            </ButtonLink>
          ) : (
            <ButtonLink to="?tab=events">Back to Events</ButtonLink>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <Figures
        label="Result totals"
        figures={[
          { label: "Interactions", value: num(r.interactions) },
          { label: "Samples", value: num(r.samples) },
          { label: "Leads", value: num(r.leads) },
          ...(r.sales > 0 ? [{ label: "Sales", value: money(r.sales) }] : []),
        ]}
      />
      <Section title="By store">
        <div className="camp-table">
          <Table
            columns={columns}
            rows={ranked}
            rowKey={(l) => l.location_id}
            rowHref={(l) => `/stores/${l.location_id}`}
            caption="Results by store"
            empty="Stores show up here once their events have results"
          />
        </div>
        <p className="camp-table-hint small muted no-print">
          Ranked best to worst by {HEADLINE_KPI_LABEL[campaign.primary_goal].toLowerCase()}. Click any store row to view its full history across campaigns.
        </p>
      </Section>
    </>
  );
}

export function InventoryTab({ campaign }: { campaign: CampaignDetail }) {
  const [removing, setRemoving] = useState<InventoryUsage | null>(null);
  const removeItem = useAction((itemId: number) => api(`/items/${itemId}`, { method: "DELETE" }));
  const remove = (item: InventoryUsage) => removeItem.mutate(item.item_id, { onSuccess: () => setRemoving(null) });
  const needsResultsCount = campaign.events.filter((e) => e.status === "needs_results").length;

  return (
    <>
      <div className="camp-info-strip no-print">
        <span>
          <strong>How inventory works:</strong> 1. Add items you&apos;re shipping to stores (e.g. product cases, promo materials). 2. Enter quantities sent per event below — leftover counts are recorded during Close-out.
        </span>
        {needsResultsCount > 0 && (
          <Link to={`/close-out?campaign=${campaign.id}`} className="camp-info-link nowrap">
            Log leftovers in Close-out ({needsResultsCount})
          </Link>
        )}
      </div>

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
  const [fillItemId, setFillItemId] = useState<number>(() => campaign.items[0]?.id ?? 0);
  const [fillValue, setFillValue] = useState("");
  const activeFillItemId = campaign.items.some((i) => i.id === fillItemId) ? fillItemId : (campaign.items[0]?.id ?? 0);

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
  const fillValid = fillValue.trim() !== "" && isQuantity(fillValue);

  const applyToAll = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!fillValid || !activeFillItemId || live.length === 0) return;
    const clean = fillValue.trim();
    setDraft((prev) => {
      const next = { ...prev };
      for (const e of live) next[`${e.id}:${activeFillItemId}`] = clean;
      return next;
    });
    setFillValue("");
  };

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
        {
          key: `left-${item.id}`,
          header: <span title="Recorded during Close-out or in the event side panel">Left</span>,
          numeric: true,
          cell: (e) => (
            <span className="muted" title="Recorded during Close-out or in the event side panel">
              {num(recordOf(e)?.quantity_left)}
            </span>
          ),
        },
      ];
    }),
  ];

  return (
    <Section title="Quantity sent per event">
      {live.length > 1 && (
        <form className="camp-fill-bar no-print" onSubmit={applyToAll} aria-label="Quick fill inventory">
          <span className="small muted">Quick fill:</span>
          {campaign.items.length > 1 ? (
            <select
              className="camp-fill-select"
              aria-label="Inventory item to fill"
              value={activeFillItemId}
              onChange={(e) => setFillItemId(Number(e.target.value))}
            >
              {campaign.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="small bold">{campaign.items[0]?.name}</span>
          )}
          <div className="camp-fill-qty">
            <Input
              inputMode="numeric"
              aria-label="Quantity to apply to all events"
              placeholder="Qty"
              value={fillValue}
              onChange={(e) => setFillValue(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={!fillValid}>
            Set all ({live.length} events)
          </Button>
        </form>
      )}
      <Table
        columns={columns}
        rows={live}
        rowKey={(e) => e.id}
        caption="Quantity sent per event"
        empty={
          <span>
            No events yet — <Link to="?tab=events">add events</Link> before recording inventory quantities.
          </span>
        }
      />
      {live.length > 0 && (
        <p className="camp-table-hint small muted no-print">
          Edit quantities sent before events run, then save below. &ldquo;Left&rdquo; values are read-only here and logged at Close-out.
        </p>
      )}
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
