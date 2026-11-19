import type { Agency, CampaignDetail, LocationPerformance } from "../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, GOAL_LABEL, HEADLINE_KPI_LABEL, ratio } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { HeadlineValue } from "../components.tsx";
import { day, money, num, pct, range, unitMoney } from "../format.ts";
import { Button } from "../ui/controls.tsx";
import { type Column, Stat, Stats, Table } from "../ui/data.tsx";
import { Section } from "../ui/layout.tsx";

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
    { key: "location", header: "Location", cell: (l) => `${l.location_name}${l.city ? `, ${l.city}` : ""}` },
    { key: "events", header: "Events", numeric: true, cell: (l) => `${l.complete}/${l.events}` },
    { key: "interactions", header: "Interactions", numeric: true, cell: (l) => num(l.results.interactions) },
    { key: "samples", header: "Samples", numeric: true, cell: (l) => num(l.results.samples) },
    { key: "leads", header: "Leads", numeric: true, cell: (l) => num(l.results.leads) },
    {
      key: "used",
      header: "Inventory used",
      numeric: true,
      cell: (l) => (l.inventory.length === 0 ? "—" : l.inventory.map((i) => `${num(i.used)} ${i.item_name.toLowerCase()}`).join(", ")),
    },
    { key: "headline", header: HEADLINE_KPI_LABEL[c.primary_goal], numeric: true, cell: (l) => <HeadlineValue goal={c.primary_goal} value={l.headline} /> },
  ];
  const rankColumns: Column<LocationPerformance>[] = [
    locationColumns[0],
    locationColumns[locationColumns.length - 1],
  ];

  return (
    <div className="stack">
      <div className="row no-print">
        <Button variant="primary" onClick={() => window.print()}>
          Export PDF
        </Button>
        <a className="button" href={`/api/campaigns/${c.id}/export.csv`} download>
          Export event data (CSV)
        </a>
        <span className="small muted">In the print dialog, choose “Save as PDF”.</span>
      </div>

      <article className="report box stack">
        <header className="spread">
          <div className="page-header-text">
            <span className="small muted">Campaign report · {agency.data?.name}</span>
            <h2 className="report-title">
              {c.client_name} — {c.name}
            </h2>
            <span className="muted">{range(c.start_date, c.end_date)}</span>
          </div>
          {agency.data?.logo_data_url && <img src={agency.data.logo_data_url} alt={`${agency.data.name} logo`} className="report-logo" />}
        </header>

        <Section title="Summary">
          <p>
            {m.completeEvents} of {m.plannedEvents} planned events completed
            {m.completeEvents < m.plannedEvents ? " so far" : ""}. Primary goal: {GOAL_LABEL[c.primary_goal].toLowerCase()}. Results below
            count completed events only.
          </p>
        </Section>

        <Section title="Key results">
          <Stats>
            <Stat label="Completion" value={pct(m.completion)} hint={`${m.completeEvents}/${m.plannedEvents} events`} />
            <Stat label="Interactions" value={num(m.results.interactions)} />
            <Stat label="Samples" value={num(m.results.samples)} />
            <Stat label="Leads" value={num(m.results.leads)} />
            <Stat label={HEADLINE_KPI_LABEL[c.primary_goal]} value={unitMoney(m.headline)} />
          </Stats>
        </Section>

        <Section title="Committed spend vs budget">
          <p className="small muted">Includes staffing booked for upcoming events.</p>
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

        <Section title="Results and inventory by location">
          <Table columns={locationColumns} rows={c.performance} rowKey={(l) => l.location_id} empty="No completed events yet." />
        </Section>

        {best.length > 0 && (
          <div className="grid-2">
            <Section title="Best locations">
              <Table columns={rankColumns} rows={best} rowKey={(l) => l.location_id} />
            </Section>
            {worst.length > 0 && (
              <Section title="Lowest performing">
                <Table columns={rankColumns} rows={worst} rowKey={(l) => l.location_id} />
              </Section>
            )}
          </div>
        )}

        {notes.length > 0 && (
          <Section title="Notes from the field">
            <ul className="list">
              {notes.map((e) => (
                <li key={e.id} className="list-link">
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
