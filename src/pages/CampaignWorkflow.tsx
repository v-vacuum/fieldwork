import type { ReactNode } from "react";
import type { CampaignDetail } from "../../shared/api.ts";
import { isLive } from "../../shared/domain.ts";
import { Button, ButtonLink } from "../ui/controls.tsx";
import { Badge } from "../ui/data.tsx";

type StepState = "done" | "current" | "upcoming";

type Step = {
  title: string;
  detail: string;
  done: boolean;
  /** What to do next when this is the current step. */
  next: { label: string; to?: string; onClick?: () => void };
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The campaign's progress through the core workflow, derived from its events.
 * The first unfinished step is "current" and offers the action that moves it forward.
 */
export function campaignSteps(c: CampaignDetail, actions: { openImport: () => void; openBooking: () => void }): Step[] {
  const live = c.events.filter((e) => isLive(e.status));
  const count = (s: string) => live.filter((e) => e.status === s).length;
  const unscheduled = count("unscheduled");
  const requested = count("requested");
  const declined = count("declined");
  const confirmed = count("confirmed");
  const needsResults = count("needs_results");
  const complete = count("complete");
  const unstaffed = live.filter((e) => e.status === "confirmed" && e.metrics.staffCount === 0);
  const base = `/campaigns/${c.id}`;

  return [
    {
      title: "Add events",
      detail: live.length === 0 ? "No events yet" : `${live.length} of ${c.planned_event_count} planned`,
      done: live.length > 0,
      next: { label: "Import events from CSV", onClick: actions.openImport },
    },
    {
      title: "Book locations",
      detail:
        live.length === 0
          ? "Waiting for events"
          : [
              unscheduled && `${unscheduled} not requested`,
              requested && `${requested} awaiting reply`,
              declined && `${declined} declined`,
            ]
              .filter(Boolean)
              .join(" · ") || "All locations confirmed",
      done: live.length > 0 && unscheduled + requested + declined === 0,
      next:
        unscheduled > 0
          ? { label: `Send ${plural(unscheduled, "booking request")}`, onClick: actions.openBooking }
          : declined > 0
            ? { label: `Reschedule ${plural(declined, "declined event")}`, to: `${base}?status=declined` }
            : { label: "See who hasn't replied", to: `${base}?status=requested` },
    },
    {
      title: "Staff events",
      detail:
        unstaffed.length > 0
          ? `${unstaffed.length} confirmed without staff`
          : confirmed + needsResults + complete > 0
            ? "Every confirmed event has staff"
            : "Starts once locations confirm",
      done: confirmed + needsResults + complete > 0 && unstaffed.length === 0 && unscheduled + requested + declined === 0,
      next: unstaffed.length > 0 ? { label: "Assign staff", to: `${base}?event=${unstaffed[0].id}` } : { label: "Review events", to: base },
    },
    {
      title: "Close out",
      detail: needsResults > 0 ? `${needsResults} need results · ${complete} complete` : `${complete} of ${live.length} complete`,
      done: live.length > 0 && complete === live.length,
      next:
        needsResults > 0
          ? { label: `Enter results for ${plural(needsResults, "event")}`, to: `/events?status=needs_results&campaign=${c.id}` }
          : { label: "Results open after each event ends", to: base },
    },
    {
      title: "Report",
      detail: complete > 0 ? "Ready to share, any time" : "Available once results are in",
      done: false,
      next: { label: "Open the client report", to: `${base}?tab=report` },
    },
  ];
}

export function CampaignWorkflow({ steps }: { steps: Step[] }) {
  const currentIndex = steps.findIndex((s) => !s.done);
  const stateOf = (i: number): StepState => (steps[i].done ? "done" : i === currentIndex ? "current" : "upcoming");
  const current = steps[currentIndex];
  return (
    <section className="workflow no-print" aria-label="Campaign progress">
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.title} className="step" data-state={stateOf(i)} aria-current={stateOf(i) === "current" ? "step" : undefined}>
            <span className="small muted">
              Step {i + 1} {stateOf(i) === "done" && "· Done"}
            </span>
            <span className="bold">{s.title}</span>
            <span className="small muted">{s.detail}</span>
          </li>
        ))}
      </ol>
      {current && (
        <div className="spread workflow-next">
          <span>
            <Badge tone="strong">Next</Badge> {current.title}: {current.detail.toLowerCase()}
          </span>
          <NextAction next={current.next} />
        </div>
      )}
    </section>
  );
}

function NextAction({ next }: { next: Step["next"] }): ReactNode {
  if (next.onClick) {
    return (
      <Button variant="primary" onClick={next.onClick}>
        {next.label}
      </Button>
    );
  }
  return (
    <ButtonLink variant="primary" to={next.to!}>
      {next.label}
    </ButtonLink>
  );
}
