import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useState } from "react";
import type { CampaignSummary, Overview } from "../../shared/api.ts";
import { ATTENTION_LABEL, type AttentionItem, type AttentionKind } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { CampaignTable } from "../components.tsx";
import { money, pct } from "../format.ts";
import { Button, ButtonLink } from "../ui/controls.tsx";
import { Badge, Empty, LoadError, Loading, Stat, Stats } from "../ui/data.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";

const ATTENTION_ORDER: AttentionKind[] = [
  "declined",
  "no_response",
  "no_staff",
  "double_booked",
  "needs_results",
  "campaign_overspend",
  "over_budget",
];

export function OverviewPage() {
  const q = useApi<Overview>("/overview");
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const o = q.data;
  const attention = [...o.attention].sort((a, b) => ATTENTION_ORDER.indexOf(a.kind) - ATTENTION_ORDER.indexOf(b.kind));

  return (
    <>
      <PageHeader
        title="Overview"
        meta="Everything across your agency that needs a decision, and how each campaign is doing."
        actions={
          <ButtonLink to="/campaigns/new" variant="primary">
            New campaign
          </ButtonLink>
        }
      />
      <HowItWorks demoCampaign={o.campaigns.find((c) => c.status === "active" && c.metrics.liveEvents > 0)} />
      <Stats>
        <Stat label="Active campaigns" value={o.kpis.activeCampaigns} />
        <Stat label="Events in the next 7 days" value={o.kpis.eventsThisWeek} />
        <Stat label="Agency budget used" value={pct(o.kpis.budgetUtilization)} hint="Active and completed campaigns" />
        <Stat label="Agency margin to date" value={pct(o.kpis.profitMargin)} hint="Client pays minus committed cost" />
      </Stats>

      <Section title={`Needs attention (${attention.length})`}>
        {attention.length === 0 ? <Empty>Nothing needs attention.</Empty> : <AttentionList items={attention} />}
      </Section>

      <Section title="Campaigns" actions={<span className="small muted">Lowest margin first</span>}>
        <CampaignTable campaigns={o.campaigns} />
      </Section>

      <Section title="Profit margin by client">
        {o.clientMargins.length === 0 ? (
          <Empty>Margins appear once a campaign is active.</Empty>
        ) : (
          <MarginChart data={o.clientMargins} />
        )}
      </Section>
    </>
  );
}

const INTRO_KEY = "fieldwork-intro-hidden";

function readHidden() {
  try {
    return localStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return false;
  }
}

/** First-visit orientation: what the product does and where to start. */
function HowItWorks({ demoCampaign }: { demoCampaign?: CampaignSummary }) {
  const [hidden, setHidden] = useState(readHidden);
  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(INTRO_KEY, "1");
    } catch {
      // Hidden for this visit only.
    }
  };
  return (
    <section className="box stack-sm" aria-labelledby="intro-title">
      <div className="spread">
        <h2 id="intro-title">How Fieldwork works</h2>
        <Button variant="ghost" onClick={hide}>
          Hide
        </Button>
      </div>
      <p className="muted">
        Each campaign moves through five steps. Every number is entered once on an event and adds up to the campaign, client and agency.
      </p>
      <ol className="intro-steps">
        <li>
          <span className="bold">Add events</span> — create a campaign and import its events from a CSV.
        </li>
        <li>
          <span className="bold">Book locations</span> — send booking requests; store contacts confirm or decline from the email.
        </li>
        <li>
          <span className="bold">Staff events</span> — assign brand ambassadors; their hours become labour cost.
        </li>
        <li>
          <span className="bold">Close out</span> — after each event, enter hours, expenses, inventory left and results in one grid.
        </li>
        <li>
          <span className="bold">Report</span> — share a client report and see the agency’s margin.
        </li>
      </ol>
      <p className="muted">
        This workspace holds a demo agency, Northfield Activations, partway through several campaigns.
        {demoCampaign ? ` ${demoCampaign.name} is a good one to explore` : " Open a campaign to see the steps in action"}, or start your own.
      </p>
      <div className="row">
        {demoCampaign && (
          <ButtonLink to={`/campaigns/${demoCampaign.id}`} variant="primary">
            Open the demo campaign
          </ButtonLink>
        )}
        <ButtonLink to="/campaigns/new">Start a new campaign</ButtonLink>
      </div>
    </section>
  );
}

function AttentionList({ items }: { items: AttentionItem[] }) {
  return (
    <ul className="list">
      {items.map((item, i) => (
        <li key={`${item.kind}-${item.href}-${i}`}>
          <Link to={item.href} className="list-link">
            <span className="stack-tight">
              <span className="bold">{item.title}</span>
              <span className="small muted">{item.detail}</span>
            </span>
            <Badge tone={item.kind === "declined" || item.kind === "campaign_overspend" ? "strong" : "default"}>
              {ATTENTION_LABEL[item.kind]}
            </Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MarginChart({ data }: { data: Overview["clientMargins"] }) {
  const rows = data.map((d) => ({ ...d, marginPct: d.margin == null ? 0 : Math.round(d.margin * 100) }));
  return (
    <div className="box chart">
      <ResponsiveContainer width="100%" height={Math.max(120, rows.length * 44)}>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 48, top: 4, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" unit="%" domain={[(min: number) => Math.min(0, min), "auto"]} tick={{ fill: "var(--text-muted)", fontSize: "var(--size-sm)" }} stroke="var(--border)" />
          <YAxis type="category" dataKey="client_name" width={150} tick={{ fill: "var(--text)", fontSize: "var(--size-sm)" }} stroke="var(--border)" />
          <Tooltip
            cursor={{ fill: "var(--surface)" }}
            contentStyle={{ background: "var(--bg)", border: "1px solid var(--border-strong)", borderRadius: "var(--radius)", fontSize: "var(--size-sm)" }}
            formatter={(_v, _n, item) => {
              const d = item.payload as (typeof rows)[number];
              return [`${pct(d.margin)} · ${money(d.client_pays - d.cost)} on ${money(d.client_pays)}`, "Margin"];
            }}
          />
          <Bar dataKey="marginPct" fill="var(--fill)" barSize={16} isAnimationActive={false}>
            <LabelList dataKey="marginPct" position="right" formatter={(v) => `${v}%`} style={{ fill: "var(--text)", fontSize: "var(--size-sm)" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
