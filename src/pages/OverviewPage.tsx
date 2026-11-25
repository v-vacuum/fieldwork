import { useRef } from "react";
import { Link } from "react-router";
import type { Overview } from "../../shared/api.ts";
import { useApi } from "../api.ts";
import { Button, ButtonLink } from "../ui/controls.tsx";
import { LoadError, Loading } from "../ui/data.tsx";
import { PageHeader } from "../ui/layout.tsx";
import { AttentionList, attentionCount } from "./overview/AttentionList.tsx";
import { Bento, type Tile } from "./overview/Bento.tsx";
import { CampaignList } from "./overview/CampaignList.tsx";
import { ClientMargins } from "./overview/ClientMargins.tsx";
import { ActiveFigure, BudgetFigure, MarginFigure, WeekFigure } from "./overview/Figures.tsx";
import { type TileId, useLayout } from "./overview/layout.ts";
import { UpcomingList } from "./overview/UpcomingList.tsx";
import "./overview/overview.css";

export function OverviewPage() {
  const q = useApi<Overview>("/overview");
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  if (q.data.campaigns.length === 0) return <FirstCampaign />;
  return <Dashboard overview={q.data} />;
}

function FirstCampaign() {
  return (
    <div className="first-campaign">
      <h1>Start your first campaign</h1>
      <ButtonLink to="/campaigns/new" variant="primary">
        New campaign
      </ButtonLink>
    </div>
  );
}

function Dashboard({ overview: o }: { overview: Overview }) {
  const { layout, setLayout, reset, customised } = useLayout(o.attention.length === 0);
  const page = useRef<HTMLDivElement>(null);
  const tiles: Record<TileId, Tile> = {
    attention: {
      title: "Needs attention",
      count: attentionCount(o.attention),
      body: <AttentionList items={o.attention} today={o.today} />,
    },
    upcoming: {
      title: "Next 7 days",
      count: o.upcoming.length,
      action: <Link to="/calendar">All events</Link>,
      body: <UpcomingList events={o.upcoming} today={o.today} />,
    },
    active: {
      title: "Active campaigns",
      variant: "figure",
      body: <ActiveFigure value={o.kpis.activeCampaigns} campaigns={o.campaigns} />,
    },
    week: {
      title: "Events, next 7 days",
      variant: "figure",
      body: <WeekFigure events={o.upcoming} today={o.today} />,
    },
    budget: {
      title: "Budget used",
      variant: "figure",
      body: <BudgetFigure kpis={o.kpis} campaigns={o.campaigns} />,
    },
    margin: {
      title: "Margin",
      variant: "figure",
      body: <MarginFigure kpis={o.kpis} />,
    },
    campaigns: {
      title: "Campaigns",
      count: o.campaigns.length,
      action: <Link to="/campaigns">All campaigns</Link>,
      body: <CampaignList campaigns={o.campaigns} />,
    },
    clients: {
      title: "Margin by client",
      body: <ClientMargins data={o.clientMargins} />,
    },
  };

  return (
    <div className="overview" ref={page} tabIndex={-1}>
      <PageHeader
        title="Overview"
        actions={
          <>
            {customised && (
              <Button
                variant="ghost"
                onClick={() => {
                  reset();
                  // The button removes itself, so focus needs somewhere to land.
                  page.current?.focus();
                }}
              >
                Reset layout
              </Button>
            )}
            <ButtonLink to="/campaigns/new" variant="primary">
              New campaign
            </ButtonLink>
          </>
        }
      />
      <Bento tiles={tiles} layout={layout} onChange={setLayout} />
    </div>
  );
}
