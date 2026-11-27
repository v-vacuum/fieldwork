import { useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { CampaignDetail } from "../../shared/api.ts";
import { type CampaignStatus, GOAL_LABEL } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { Button, ButtonLink, FormError, IconButton } from "../ui/controls.tsx";
import { CampaignStatusBadge, LoadError, Loading, useSelection } from "../ui/data.tsx";
import { DuplicateIcon, EditIcon, MoreIcon, ReportIcon, SendIcon } from "../ui/icons.tsx";
import { PageHeader, Tabs, useTab } from "../ui/layout.tsx";
import { Menu } from "../ui/Popover.tsx";
import { useLiveSearchParams } from "../ui/searchParams.ts";
import { useToast } from "../ui/Toast.tsx";
import { CampaignSwitcher } from "./campaign/CampaignSwitcher.tsx";
import { dateSpan } from "./campaign/dates.ts";
import { BookingDialog, DuplicateDialog, EditCampaignDialog, SplitBudgetDialog } from "./campaign/dialogs.tsx";
import { EventsTab } from "./campaign/EventsTab.tsx";
import { CampaignNumbers } from "./campaign/Figures.tsx";
import { useAgencyToday } from "./campaign/today.ts";
import { campaignWork, unscheduledRequestable } from "./campaign/work.ts";
import { BudgetTab, InventoryTab, PerformanceTab } from "./CampaignTabs.tsx";
import { CampaignWorkflow, type WorkActions } from "./CampaignWorkflow.tsx";
import { AddEventDialog, ImportDialog } from "./EventDialogs.tsx";
import { ReportView } from "./ReportView.tsx";
import "./campaign/campaign.css";

const TABS = ["events", "budget", "performance", "inventory", "report"] as const;
type Tab = (typeof TABS)[number];

type OpenDialog = { kind: "book"; eventIds: number[] } | { kind: "edit" } | { kind: "duplicate" } | { kind: "split" };

export function CampaignPage() {
  const { id } = useParams();
  const q = useApi<CampaignDetail>(`/campaigns/${id}`);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  return <Campaign campaign={q.data} />;
}

function Campaign({ campaign: c }: { campaign: CampaignDetail }) {
  const tab = useTab(TABS);
  const [params, updateParams] = useLiveSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const today = useAgencyToday();
  const selection = useSelection();
  const eventList = useRef<HTMLElement>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);
  const complete = useAction(() => api(`/campaigns/${c.id}`, { method: "PATCH", body: { status: "completed" satisfies CampaignStatus } }));

  const setAdding = (value: "event" | "import" | null) =>
    updateParams((next) => {
      if (value) next.set("add", value);
      else next.delete("add");
    });
  const importCsv = () => setAdding("import");
  const addEvent = () => setAdding("event");
  const book = (eventIds: number[]) => setDialog({ kind: "book", eventIds });

  const requestable = unscheduledRequestable(c, today);
  const work = campaignWork(c, today);

  const actions: WorkActions = {
    importCsv,
    addEvent,
    book,
    complete: () => complete.mutate(undefined, { onSuccess: () => toast("Campaign marked as completed.") }),
    completing: complete.isPending,
    showEvents: () => {
      const list = eventList.current;
      if (!list) return;
      list.focus({ preventScroll: true });
      list.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    },
  };

  const labels: Record<Tab, string> = {
    events: c.events.length > 0 ? `Events (${c.events.length})` : "Events",
    budget: c.metrics.eventsOverBudget > 0 ? `Budget (${c.metrics.eventsOverBudget} over)` : "Budget",
    performance: "Performance",
    inventory: c.items.length > 0 ? `Inventory (${c.items.length})` : "Inventory",
    report: "Report",
  };

  return (
    <div className="camp-page">
      <div className="contents no-print">
        <PageHeader
          back={{ to: "/campaigns", label: "Campaigns" }}
          title={c.name}
          titleAction={<CampaignSwitcher campaign={c} />}
          meta={
            <>
              <CampaignStatusBadge status={c.status} />
              <span>
                {c.client_name} · {dateSpan(c.start_date, c.end_date)} · Goal: {GOAL_LABEL[c.primary_goal]}
              </span>
            </>
          }
          actions={
            <>
              <Button
                variant={requestable.length > 0 ? "primary" : "secondary"}
                disabled={requestable.length === 0}
                title={requestable.length === 0 ? "No unscheduled events to request" : `Send booking requests to ${requestable.length} unscheduled events`}
                onClick={() => book(requestable.map((e) => e.id))}
              >
                <SendIcon aria-hidden="true" />
                {requestable.length > 0 ? `Send requests (${requestable.length})` : "Send requests"}
              </Button>
              {tab !== "report" && (
                <ButtonLink to="?tab=report" variant="secondary">
                  <ReportIcon aria-hidden="true" />
                  Report
                </ButtonLink>
              )}
              <Menu
                trigger={
                  <IconButton label="Campaign actions" variant="secondary">
                    <MoreIcon aria-hidden="true" />
                  </IconButton>
                }
                items={[
                  { kind: "action", label: "Edit campaign", icon: <EditIcon aria-hidden="true" />, onSelect: () => setDialog({ kind: "edit" }) },
                  { kind: "action", label: "Duplicate campaign", icon: <DuplicateIcon aria-hidden="true" />, onSelect: () => setDialog({ kind: "duplicate" }) },
                ]}
              />
            </>
          }
        />
      </div>

      {/* Persistent 5-KPI strip across all tabs (hidden when printing the client report). */}
      <CampaignNumbers campaign={c} />

      <Tabs tabs={TABS} labels={labels} current={tab} />

      {tab === "events" && (
        <>
          {c.events.length > 0 && <CampaignWorkflow work={work} actions={actions} />}
          <FormError error={complete.error} />
          <section className="camp-events" ref={eventList} tabIndex={-1} aria-label="Events">
            <EventsTab
              campaign={c}
              today={today}
              selection={selection}
              onAdd={addEvent}
              onImport={importCsv}
              onSplit={() => setDialog({ kind: "split" })}
              onBook={book}
            />
          </section>
        </>
      )}
      {tab === "budget" && <BudgetTab campaign={c} onSplit={() => setDialog({ kind: "split" })} onEdit={() => setDialog({ kind: "edit" })} />}
      {tab === "performance" && <PerformanceTab campaign={c} />}
      {tab === "inventory" && <InventoryTab campaign={c} />}
      {tab === "report" && <ReportView campaign={c} />}

      {dialog?.kind === "book" && <BookingDialog campaign={c} eventIds={dialog.eventIds} onClose={closeDialog} onSent={selection.clear} />}
      {dialog?.kind === "edit" && <EditCampaignDialog campaign={c} onClose={closeDialog} />}
      {dialog?.kind === "split" && <SplitBudgetDialog campaign={c} onClose={closeDialog} />}
      {dialog?.kind === "duplicate" && (
        <DuplicateDialog
          campaign={c}
          onClose={closeDialog}
          onDone={(newId) => {
            toast("Campaign duplicated as a draft.");
            navigate(`/campaigns/${newId}`);
          }}
        />
      )}
      <AddEventDialog open={params.get("add") === "event"} onClose={() => setAdding(null)} campaign={c} />
      <ImportDialog open={params.get("add") === "import"} onClose={() => setAdding(null)} campaign={c} />
    </div>
  );
}
