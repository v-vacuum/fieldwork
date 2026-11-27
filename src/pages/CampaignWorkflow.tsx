import { Link, type LinkProps, useLocation } from "react-router";
import type { EventSummary } from "../../shared/api.ts";
import { useEventHref } from "../components.tsx";
import { day, timeRange } from "../format.ts";
import { Button, ButtonLink } from "../ui/controls.tsx";
import { Badge } from "../ui/data.tsx";
import { CheckIcon, ChevronRightIcon, ExternalLinkIcon, PlusIcon, UploadIcon } from "../ui/icons.tsx";
import { type CampaignWork, plural, type Step, STEP_LABEL, type StepState, type Target, type Task } from "./campaign/work.ts";

export type WorkActions = {
  importCsv: () => void;
  addEvent: () => void;
  book: (eventIds: number[]) => void;
  complete: () => void;
  completing: boolean;
  /** Brings the event list into view after a link has filtered it. */
  showEvents: () => void;
};

/** What to do next on a campaign: one leading task, the others below it, and how far along each step is. */
export function CampaignWorkflow({ work, actions }: { work: CampaignWork; actions: WorkActions }) {
  const [lead, ...rest] = work.tasks;
  return (
    <section className="camp-next no-print" aria-labelledby="camp-next-title">
      {lead ? <Lead task={lead} actions={actions} /> : <Idle work={work} />}
      {rest.length > 0 && (
        <ul className="camp-tasks" aria-label="Also to do">
          {rest.map((t) => (
            <li key={t.id}>
              <TaskRow task={t} actions={actions} />
            </li>
          ))}
        </ul>
      )}
      <Steps steps={work.steps} onShowEvents={actions.showEvents} />
    </section>
  );
}

function Lead({ task, actions }: { task: Task; actions: WorkActions }) {
  return (
    <div className="camp-lead">
      <div className="camp-lead-text">
        <Badge tone="strong">Next</Badge>
        <h2 id="camp-next-title" className="camp-lead-title">
          {task.title}
        </h2>
        {task.note && <span className="muted">{task.note}</span>}
      </div>
      <div className="camp-lead-actions">
        <LeadActions task={task} actions={actions} />
      </div>
    </div>
  );
}

function LeadActions({ task, actions }: { task: Task; actions: WorkActions }) {
  const link = useTargetLink(task.target, actions);
  if (task.target.kind === "add") {
    return (
      <>
        <Button onClick={actions.addEvent}>
          <PlusIcon aria-hidden="true" />
          Add event
        </Button>
        <Button variant="primary" onClick={actions.importCsv}>
          <UploadIcon aria-hidden="true" />
          Import CSV
        </Button>
      </>
    );
  }
  return (
    <>
      {task.id === "report" && (
        <Button disabled={actions.completing} onClick={actions.complete}>
          Mark as completed
        </Button>
      )}
      {link ? (
        <ButtonLink variant="primary" {...link}>
          {task.action}
        </ButtonLink>
      ) : (
        <Button variant="primary" onClick={() => runTarget(task.target, actions)}>
          {task.action}
        </Button>
      )}
    </>
  );
}

function TaskRow({ task, actions }: { task: Task; actions: WorkActions }) {
  const link = useTargetLink(task.target, actions);
  const content = (
    <>
      <span className="dot" data-tone={task.tone} aria-hidden="true" />
      <span className="camp-task-text">
        <span className="bold">{task.title}</span>
        {task.note && <span className="small muted">{task.note}</span>}
      </span>
      <span className="camp-task-action">
        {task.action}
        <ChevronRightIcon aria-hidden="true" />
      </span>
    </>
  );
  if (link) {
    return (
      <Link className="camp-task" {...link}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className="camp-task" onClick={() => runTarget(task.target, actions)}>
      {content}
    </button>
  );
}

/** Targets with an address are links, so they open in a new tab and survive a reload. The rest open a dialog. */
function useTargetLink(target: Target, actions: WorkActions): Pick<LinkProps, "to" | "onClick"> | null {
  const eventHref = useEventHref();
  switch (target.kind) {
    case "event":
      return { to: eventHref(target.id) };
    case "filter":
      return { to: { search: target.search }, onClick: actions.showEvents };
    case "page":
      return { to: target.to };
    case "add":
    case "book":
      return null;
    default: {
      const exhaustive: never = target;
      return exhaustive;
    }
  }
}

function runTarget(target: Target, actions: WorkActions) {
  if (target.kind === "book") actions.book(target.eventIds);
  if (target.kind === "add") actions.addEvent();
}

/** Nothing to act on: says what's being waited for, with no button competing for attention. */
function Idle({ work }: { work: CampaignWork }) {
  const waiting = work.awaitingReply > 0 ? `Waiting on ${plural(work.awaitingReply, "store")} to reply` : null;
  return (
    <div className="camp-lead">
      <div className="camp-lead-text">
        <h2 id="camp-next-title" className="camp-lead-title">
          {work.finished ? "Campaign completed" : "Nothing to do right now"}
        </h2>
        {waiting && <span className="muted">{waiting}</span>}
        {work.nextEvent && <NextEvent event={work.nextEvent} />}
      </div>
      {work.finished && (
        <div className="camp-lead-actions">
          <ButtonLink to="?tab=report">Open report</ButtonLink>
        </div>
      )}
    </div>
  );
}

function NextEvent({ event: e }: { event: EventSummary }) {
  const eventHref = useEventHref();
  return (
    <span className="muted">
      Next event:{" "}
      <Link to={eventHref(e.id)}>
        {e.location_name}, {day(e.date)} {timeRange(e.start_time, e.end_time)}
      </Link>
    </span>
  );
}

const STATE_LABEL: Record<StepState, string> = {
  done: "Done",
  work: "To do",
  partial: "In progress",
  todo: "Not started",
};

function Steps({ steps, onShowEvents }: { steps: Step[]; onShowEvents: () => void }) {
  const { search } = useLocation();
  return (
    <nav aria-label="Campaign workflow steps">
      <ol className="camp-steps">
        {steps.map((s) => {
          const isActive = !s.to && s.search !== "?" && s.search !== "?tab=report" && search === s.search;
          const isExternal = Boolean(s.to);
          return (
            <li key={s.id} className="camp-step" data-state={s.state} data-active={isActive || undefined}>
              <span className="camp-step-mark" aria-hidden="true">
                {s.state === "done" && <CheckIcon />}
              </span>
              <span className="camp-step-text">
                <Link
                  className="camp-step-link"
                  to={s.to ? s.to : { search: s.search }}
                  onClick={s.to || s.id === "report" ? undefined : onShowEvents}
                  aria-current={isActive ? "true" : undefined}
                >
                  {STEP_LABEL[s.id]}
                </Link>
                <span className="small muted tabular">
                  <span className="sr-only">{STATE_LABEL[s.state]} </span>
                  {s.progress || STATE_LABEL[s.state]}
                </span>
                <span className="camp-step-pill" aria-hidden="true">
                  {s.actionLabel}
                  {isExternal ? <ExternalLinkIcon /> : <ChevronRightIcon />}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
