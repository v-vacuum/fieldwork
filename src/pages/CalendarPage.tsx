import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { AgencyContext, CampaignSummary, EventDetail, EventSummary } from "../../shared/api.ts";
import { monthWeeks } from "../../shared/dates.ts";
import { type CampaignStatus, type EventStatus, EVENT_DISPLAY_STATUSES } from "../../shared/domain.ts";
import { api, queryClient, useAction, useApi } from "../api.ts";
import { EventTable } from "../components.tsx";
import { eventFilterDefs, eventSearchText } from "../eventFilters.ts";
import { day } from "../format.ts";
import { Button, ButtonLink, IconButton } from "../ui/controls.tsx";
import { Empty, LoadError, Loading } from "../ui/data.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { type FilterDef, type Filters, useFilters } from "../ui/filters.ts";
import { ChevronLeftIcon, ChevronRightIcon, CloseOutIcon, PlusIcon } from "../ui/icons.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";
import { useLiveSearchParams } from "../ui/searchParams.ts";
import { SegmentedControl } from "../ui/SegmentedControl.tsx";
import { useToast } from "../ui/Toast.tsx";
import { Agenda } from "./calendar/Agenda.tsx";
import { DayPopover, type OpenDay } from "./calendar/DayPopover.tsx";
import { EventPreview } from "./calendar/EventChip.tsx";
import { StatusIcon } from "./calendar/icons.tsx";
import { Legend } from "./calendar/Legend.tsx";
import { MatchJumps, NothingHere } from "./calendar/Matches.tsx";
import {
  byDay,
  CALENDAR_PARAM,
  CALENDAR_VIEW_LABEL,
  CALENDAR_VIEWS,
  type CalendarView,
  campaignTone,
  isWithin,
  matchesOutside,
  periodOf,
  periodTitle,
  type PeriodView,
  plural,
  readDate,
  readView,
  shiftPeriod,
  visibleSpan,
  weekDays,
} from "./calendar/model.ts";
import { MonthGrid } from "./calendar/MonthGrid.tsx";
import { MoveDialog, type PendingMove } from "./calendar/MoveDialog.tsx";
import { useNarrow } from "./calendar/useNarrow.ts";
import { WeekGrid } from "./calendar/WeekGrid.tsx";
import { AddEventDialog } from "./EventDialogs.tsx";
import "./calendar/calendar.css";

const EVENTS_PATH = "/events";
const NEW_CAMPAIGN = "/campaigns/new";
const NEEDS_RESULTS: EventStatus = "needs_results";
const UNSCHEDULED: EventStatus = "unscheduled";
const COMPLETED: CampaignStatus = "completed";

const VIEW_SEGMENTS = CALENDAR_VIEWS.map((v) => ({ value: v, label: CALENDAR_VIEW_LABEL[v] }));
const PERIOD_NOUN: Record<PeriodView, string> = { month: "month", week: "week" };

type Slot = { date: string; start_time?: string; end_time?: string };

/** The calendar's hues are campaigns, so here statuses are listed by icon and campaigns by colour. */
const calendarFilterDefs = (events: readonly EventSummary[]): FilterDef<EventSummary>[] =>
  eventFilterDefs(events).map((def) => {
    if (def.kind !== "multi") return def;
    if (def.key === "status") {
      return {
        ...def,
        options: def.options.map((o) => {
          const status = EVENT_DISPLAY_STATUSES.find((s) => s === o.value);
          return { ...o, tone: undefined, icon: status && <StatusIcon status={status} /> };
        }),
      };
    }
    if (def.key === "campaign") return { ...def, options: def.options.map((o) => ({ ...o, tone: campaignTone(Number(o.value)) })) };
    return def;
  });

export function CalendarPage() {
  const events = useApi<EventSummary[]>(EVENTS_PATH);
  const agency = useApi<AgencyContext>("/agency");
  const error = events.error ?? agency.error;
  if (error) return <LoadError error={error} />;
  if (!events.data || !agency.data) return <Loading />;
  return <Calendar events={events.data} today={agency.data.today} timeZone={agency.data.timezone} />;
}

function Calendar({ events, today, timeZone }: { events: EventSummary[]; today: string; timeZone: string }) {
  const [params, updateParams] = useLiveSearchParams();
  const view = readView(params);
  const defs = useMemo(() => calendarFilterDefs(events), [events]);
  const filters = useFilters(defs, eventSearchText);
  const matches = filters.apply(events);
  const filtered = filters.active.length > 0 || filters.search !== "";
  const navigate = useNavigate();
  const campaigns = useApi<CampaignSummary[]>("/campaigns");
  const open = campaigns.data?.filter((c) => c.status !== COMPLETED);
  const noCampaigns = open?.length === 0;
  const toCloseOut = events.filter((e) => e.status === NEEDS_RESULTS).length;

  // The date in the URL decides the period. Moving between days inside it stays out of the URL,
  // because browsers limit how often history can be written.
  const date = readDate(params, today);
  const [cursor, setCursor] = useState(date);
  const [seen, setSeen] = useState(date);
  if (seen !== date) {
    setSeen(date);
    setCursor(date);
  }
  const writeDate = (next: string, change?: (p: URLSearchParams) => void) =>
    updateParams(
      (p) => {
        if (next === today) p.delete(CALENDAR_PARAM.date);
        else p.set(CALENDAR_PARAM.date, next);
        change?.(p);
      },
      { replace: true },
    );
  const goTo = (next: string) => {
    setCursor(next);
    if (view !== "list" && !isWithin(next, periodOf(view, date))) writeDate(next);
  };
  const setView = (next: CalendarView) =>
    writeDate(cursor, (p) => {
      if (next === "month") p.delete(CALENDAR_PARAM.view);
      else p.set(CALENDAR_PARAM.view, next);
    });

  const [adding, setAdding] = useState<{ open: boolean; slot: Slot; opened: number }>({ open: false, slot: { date: today }, opened: 0 });
  // Every event belongs to a campaign, so without one the way to add an event starts there.
  const add = (slot: Slot) => {
    if (noCampaigns) void navigate(NEW_CAMPAIGN);
    else setAdding((a) => ({ open: true, slot, opened: a.opened + 1 }));
  };
  const closeAdd = () => setAdding((a) => ({ ...a, open: false }));
  useFocusReturn(params.get("event") == null && !adding.open, cursor);

  const campaignFilter = filters.values.campaign;
  const preselected = campaignFilter?.kind === "multi" && campaignFilter.values.length === 1 ? Number(campaignFilter.values[0]) : undefined;

  // On a phone the day's own list has the button.
  const agenda = useNarrow() && view !== "list";

  const inPeriod = view === "list" ? matches : matches.filter((e) => isWithin(e.date, periodOf(view, cursor)));
  return (
    <>
      <PageHeader
        title="Calendar"
        actions={
          <>
            {toCloseOut > 0 && (
              <ButtonLink to="/close-out">
                <CloseOutIcon aria-hidden="true" />
                Close out {toCloseOut}
              </ButtonLink>
            )}
            {noCampaigns ? (
              <ButtonLink variant="primary" to={NEW_CAMPAIGN}>
                <PlusIcon aria-hidden="true" />
                New campaign
              </ButtonLink>
            ) : agenda ? null : (
              <Button variant="primary" onClick={() => add({ date: cursor < today ? today : cursor })}>
                <PlusIcon aria-hidden="true" />
                Add event
              </Button>
            )}
          </>
        }
      />
      <FilterBar filters={filters} searchLabel="Search events" count={plural(inPeriod.length, "event")}>
        <SegmentedControl label="View" segments={VIEW_SEGMENTS} value={view} onChange={setView} />
      </FilterBar>
      {view === "list" ? (
        <EventList events={matches} today={today} filtered={filtered} onClear={filters.clear} />
      ) : (
        <PeriodPage
          view={view}
          cursor={cursor}
          today={today}
          timeZone={timeZone}
          events={events}
          matches={matches}
          filters={filters}
          filtered={filtered}
          onGoTo={goTo}
          onTurn={(next) => {
            setCursor(next);
            writeDate(next);
          }}
          onAdd={add}
        />
      )}
      <AddEventDialog key={adding.opened} open={adding.open} onClose={closeAdd} slot={adding.slot} campaigns={open ?? []} preselected={preselected} />
    </>
  );
}

/**
 * Closing a dialog returns focus to whatever opened it, unless that was in a popover that has
 * since gone. Then the day it belonged to takes focus, instead of the page losing it.
 */
function useFocusReturn(idle: boolean, cursor: string) {
  const wasIdle = useRef(idle);
  useEffect(() => {
    if (wasIdle.current === idle) return;
    wasIdle.current = idle;
    if (!idle) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      document.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
    // Only when a dialog closes, not as the cursor moves.
  }, [idle]);
}

function EventList({ events, today, filtered, onClear }: { events: EventSummary[]; today: string; filtered: boolean; onClear: () => void }) {
  const upcoming = events.filter((e) => e.date >= today);
  const past = events.filter((e) => e.date < today).reverse();
  if (events.length === 0) {
    return (
      <Empty>
        <div className="cal-empty">
          {filtered ? "No events match." : "No events yet."}
          {filtered && <Button onClick={onClear}>Clear filters</Button>}
        </div>
      </Empty>
    );
  }
  return (
    <>
      {upcoming.length > 0 && (
        <Section title="Upcoming">
          <EventTable events={upcoming} showCampaign />
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Past">
          <EventTable events={past} showCampaign />
        </Section>
      )}
    </>
  );
}

function PeriodPage({
  view,
  cursor,
  today,
  timeZone,
  events,
  matches,
  filters,
  filtered,
  onGoTo,
  onTurn,
  onAdd,
}: {
  view: PeriodView;
  cursor: string;
  today: string;
  timeZone: string;
  events: EventSummary[];
  matches: EventSummary[];
  filters: Filters<EventSummary>;
  filtered: boolean;
  onGoTo: (date: string) => void;
  onTurn: (date: string) => void;
  onAdd: (slot: Slot) => void;
}) {
  const narrow = useNarrow();
  const toast = useToast();
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);

  const period = periodOf(view, cursor);
  const span = visibleSpan(view, cursor);
  const title = periodTitle(view, cursor);
  const days = byDay(matches);
  const eventsOn = (date: string) => days.get(date) ?? [];
  const outside = matchesOutside(matches, period);
  const onScreen = matches.filter((e) => isWithin(e.date, span));

  const move = useAction(({ event, date }: PendingMove) => api(`/events/${event.id}`, { method: "PATCH", body: { date } }));
  const save = (m: PendingMove) =>
    move.mutate(m, {
      onError: (err) => {
        if (!pending) toast(err.message);
      },
      onSuccess: () => {
        // Moves the chip now; the refetch that follows every action brings the rest.
        queryClient.setQueryData<EventSummary[]>([EVENTS_PATH], (list) => list?.map((e) => (e.id === m.event.id ? { ...e, date: m.date } : e)));
        setPending(null);
        toast(`${m.event.location_name} moved to ${day(m.date)}.`);
      },
    });
  // Decided on the event as it is now: someone else may have sent its request since this page loaded.
  const onMove = async (e: EventSummary, date: string) => {
    move.reset();
    try {
      const next = { event: await api<EventDetail>(`/events/${e.id}`), date };
      if (next.event.status !== UNSCHEDULED) setPending(next);
      else save(next);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't move the event.");
    }
  };

  const grid = { cursor, today, eventsOn, onGoTo, onMove, onOpenDay: setOpenDay, dayOpen: openDay != null };
  return (
    <div className="cal-page">
      <div className="cal-toolbar">
        <div className="cal-nav">
          <h2 aria-live="polite">{title}</h2>
          <div className="cal-nav-controls">
            <IconButton label={`Previous ${PERIOD_NOUN[view]}`} onClick={() => onTurn(shiftPeriod(view, cursor, -1))}>
              <ChevronLeftIcon aria-hidden="true" />
            </IconButton>
            <IconButton label={`Next ${PERIOD_NOUN[view]}`} onClick={() => onTurn(shiftPeriod(view, cursor, 1))}>
              <ChevronRightIcon aria-hidden="true" />
            </IconButton>
            <Button onClick={() => onTurn(today)}>Today</Button>
          </div>
        </div>
        <div className="cal-toolbar-end">
          {filtered && <MatchJumps outside={outside} onGoTo={onTurn} />}
          <Legend filters={filters} events={events.filter((e) => isWithin(e.date, span))} />
        </div>
      </div>
      <div className="cal-stage">
        {narrow ? (
          <Agenda
            view={view}
            weeks={view === "month" ? monthWeeks(cursor) : [weekDays(cursor)]}
            cursor={cursor}
            today={today}
            eventsOn={eventsOn}
            onGoTo={onGoTo}
            onAdd={(date) => onAdd({ date })}
          />
        ) : view === "month" ? (
          <MonthGrid {...grid} />
        ) : (
          <WeekGrid {...grid} timeZone={timeZone} onAdd={onAdd} />
        )}
        {onScreen.length === 0 && <NothingHere when={view === "month" ? `in ${title}` : title} filtered={filtered} outside={outside} onGoTo={onTurn} onClear={filters.clear} />}
      </div>
      <DayPopover
        day={openDay}
        eventsOn={eventsOn}
        onClose={() => setOpenDay(null)}
        onAdd={(date) => {
          setOpenDay(null);
          onAdd({ date });
        }}
      />
      <EventPreview />
      <MoveDialog move={pending} saving={move.isPending} error={move.error} onConfirm={save} onClose={() => setPending(null)} />
    </div>
  );
}
