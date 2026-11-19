import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Overview } from "../../shared/api.ts";
import { ATTENTION_LABEL, type AttentionItem, type AttentionKind } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { CampaignTable } from "../components.tsx";
import { money, pct } from "../format.ts";
import { ButtonLink } from "../ui/controls.tsx";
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
        actions={
          <ButtonLink to="/campaigns/new" variant="primary">
            New campaign
          </ButtonLink>
        }
      />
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
    <div className="box">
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
