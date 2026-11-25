import type { Agency, CampaignDetail, LocationPerformance } from "../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, GOAL_LABEL, HEADLINE_KPI_LABEL, ratio } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { day, money, num, pct, unitMoney } from "../format.ts";
import { Button } from "../ui/controls.tsx";
import { type Column, Empty, Stat, Stats, Table } from "../ui/data.tsx";
import { DownloadIcon } from "../ui/icons.tsx";
import { Section } from "../ui/layout.tsx";
import { dateSpan } from "./campaign/dates.ts";

const BEST_WORST = 3;

/**
 * Client-facing report. It deliberately leaves out what the client pays, the agency's
 * margin and staff rates. PDF export uses the browser's print dialog with print styles.
 */
export function ReportView({ campaign: c }: { campaign: CampaignDetail }) {
  const agency = useApi<Agency>("/settings");
  const m = c.metrics;
  const ranked = c.performance.filter((p) => p.headline != null);
  const best = ranked.slice(0, BEST_WORST);
  const worst = ranked.slice(Math.max(BEST_WORST, ranked.length - BEST_WORST)).reverse();
  const notes = c.events.filter((e) => e.status === "complete" && e.notes.trim());

  const locationColumns: Column<LocationPerformance>[] = [
    { key: "store", header: "Store", cell: (l) => `${l.location_name}${l.city ? `, ${l.city}` : ""}` },
    { key: "events", header: "Events", numeric: true, cell: (l) => `${l.complete} of ${l.events}` },
    { key: "interactions", header: "Interactions", numeric: true, cell: (l) => num(l.results.interactions) },
    { key: "samples", header: "Samples", numeric: true, cell: (l) => num(l.results.samples) },
    { key: "leads", header: "Leads", numeric: true, cell: (l) => num(l.results.leads) },
    {
      key: "used",
      header: "Inventory used",
      cell: (l) => (l.inventory.length === 0 ? "—" : l.inventory.map((i) => `${num(i.used)} ${i.item_name.toLowerCase()}`).join(", ")),
    },
    { key: "headline", header: HEADLINE_KPI_LABEL[c.primary_goal], numeric: true, cell: (l) => unitMoney(l.headline) },
  ];
  const rankColumns: Column<LocationPerformance>[] = [
    locationColumns[0],
    locationColumns[locationColumns.length - 1],
  ];

  if (m.completeEvents === 0) return <Empty>The report fills in once the first event has results</Empty>;

  return (
    <div className="stack">
      <div className="row no-print">
        <Button variant="primary" onClick={() => window.print()}>
          <DownloadIcon aria-hidden="true" />
          Export PDF
        </Button>
        <a className="button" href={`/api/campaigns/${c.id}/export.csv`} download>
          Export CSV
        </a>
      </div>

      <article className="report box stack">
        <header className="spread">
          <div className="page-header-text">
            <span className="small muted">Campaign report by {agency.data?.name}</span>
            <h2 className="report-title">{c.name}</h2>
            <span className="muted">
              {c.client_name} · {dateSpan(c.start_date, c.end_date)}
            </span>
          </div>
          {agency.data?.logo_data_url && <img src={agency.data.logo_data_url} alt={`${agency.data.name} logo`} className="report-logo" />}
        </header>

        <p>
          {m.completeEvents} of {m.plannedEvents} planned events {m.completeEvents < m.plannedEvents ? "are complete so far" : "are complete"}. The
          primary goal is {GOAL_LABEL[c.primary_goal].toLowerCase()}. Results count completed events.
        </p>

        <Section title="Key results">
          <Stats>
            <Stat label="Events complete" value={`${m.completeEvents} of ${m.plannedEvents}`} />
            <Stat label="Interactions" value={num(m.results.interactions)} />
            <Stat label="Samples" value={num(m.results.samples)} />
            <Stat label="Leads" value={num(m.results.leads)} />
            <Stat label={HEADLINE_KPI_LABEL[c.primary_goal]} value={unitMoney(m.headline)} />
          </Stats>
        </Section>

        <Section title={m.completeEvents < m.liveEvents ? "Committed spend" : "Spend"}>
          <Table
            columns={[
              { key: "category", header: "Category", cell: (k) => COST_CATEGORY_LABEL[k], footer: "Total" },
              { key: "actual", header: "Spend", numeric: true, cell: (k) => money(c.budgetByCategory[k]), footer: money(m.cost) },
              {
                key: "share",
                header: "Share of budget",
                numeric: true,
                cell: (k) => pct(ratio(c.budgetByCategory[k], c.cost_budget)),
                footer: `${pct(m.budgetUtilization)} of ${money(c.cost_budget)}`,
              },
            ]}
            rows={[...COST_CATEGORIES]}
            rowKey={(k) => k}
          />
        </Section>

        <Section title="Results and inventory by store">
          <Table columns={locationColumns} rows={c.performance} rowKey={(l) => l.location_id} empty="No completed events yet." />
        </Section>

        {best.length > 0 && (
          <div className="grid-2">
            <Section title="Best stores">
              <Table columns={rankColumns} rows={best} rowKey={(l) => l.location_id} />
            </Section>
            {worst.length > 0 && (
              <Section title="Lowest performing stores">
                <Table columns={rankColumns} rows={worst} rowKey={(l) => l.location_id} />
              </Section>
            )}
          </div>
        )}

        {notes.length > 0 && (
          <Section title="Notes from the field">
            <ul className="list">
              {notes.map((e) => (
                <li key={e.id} className="camp-report-note">
                  <span>{e.notes}</span>
                  <span className="small muted">
                    {e.location_name} · {day(e.date)}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </article>
    </div>
  );
}
