import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { EventDetail } from "../../../shared/api.ts";
import { type EventStatus, RESULT_STATUSES } from "../../../shared/domain.ts";
import { money, num } from "../../format.ts";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { DetailsForm } from "./DetailsForm.tsx";
import { Disclosure } from "./Disclosure.tsx";
import { ExpensesSection } from "./ExpensesSection.tsx";
import { Facts } from "./Facts.tsx";
import { HistoryList, historyOf } from "./HistoryList.tsx";
import { InventorySection } from "./InventorySection.tsx";
import { NextStepCard } from "./NextStepCard.tsx";
import { doubleBooked, nextStepOf } from "./nextStep.ts";
import { NotesForm } from "./NotesForm.tsx";
import { ResultsSummary } from "./ResultsSummary.tsx";
import { StaffSection } from "./StaffSection.tsx";

export type SectionKey = "staff" | "inventory" | "expenses" | "details" | "notes" | "history";

const ORDER: readonly SectionKey[] = ["staff", "inventory", "expenses", "details", "notes", "history"];
/** Declined events usually need a new date or store before anything else. */
const DETAILS_FIRST: readonly SectionKey[] = ["details", "staff", "inventory", "expenses", "notes", "history"];

const OPEN_AT_FIRST: Record<EventStatus, readonly SectionKey[]> = {
  unscheduled: [],
  requested: [],
  declined: ["details"],
  confirmed: ["staff"],
  needs_results: ["staff", "inventory", "expenses"],
  complete: [],
  cancelled: [],
};

const totalExpenses = (e: EventDetail) => e.expenses.reduce((sum, x) => sum + x.amount, 0);

function inventorySummary(e: EventDetail) {
  const sent = e.inventory.filter((r) => r.quantity_sent > 0);
  if (sent.length === 0) return "Nothing sent";
  return sent.map((r) => `${r.item_name} × ${num(r.quantity_sent)}`).join(", ");
}

export function EventBody({ event: e }: { event: EventDetail }) {
  const conflicts = doubleBooked(e);
  const step = nextStepOf(e);
  const [open, setOpen] = useState<ReadonlySet<SectionKey>>(
    () => new Set<SectionKey>([...OPEN_AT_FIRST[e.status], ...(conflicts.length > 0 ? (["staff"] as const) : [])]),
  );
  // Fixed while the panel is open, so saving a section never moves it out from under someone.
  const [order] = useState(() => (e.status === "declined" ? DETAILS_FIRST : ORDER));
  const sections = useRef(new Map<SectionKey, HTMLElement>());

  const toggle = (key: SectionKey) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** Opens a section and puts focus on the control that does the job. */
  const reveal = (key: SectionKey, target: string) => {
    flushSync(() => setOpen((current) => new Set(current).add(key)));
    const section = sections.current.get(key);
    section?.scrollIntoView({ block: "start" });
    section?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  };

  // An action that moves the event on also replaces the button that had focus.
  const heading = useRef<HTMLHeadingElement>(null);
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const active = document.activeElement;
    if (!active || active === document.body || active instanceof HTMLDialogElement) heading.current?.focus();
  }, [step]);

  const history = historyOf(e);
  const closed = RESULT_STATUSES.includes(e.status);

  const content: Record<SectionKey, { title: string; summary?: ReactNode; body: ReactNode } | null> = {
    staff: {
      title: "Staff",
      summary:
        conflicts.length > 0 && !open.has("staff") ? (
          <span className="panel-problem" data-tone={ATTENTION_TONE.double_booked}>
            Double-booked
          </span>
        ) : e.assignments.length === 0 ? (
          "No one assigned"
        ) : (
          `${e.assignments.length} assigned · ${money(e.metrics.labourCost)}`
        ),
      body: <StaffSection event={e} />,
    },
    inventory: { title: "Inventory", summary: inventorySummary(e), body: <InventorySection event={e} /> },
    expenses: {
      title: "Expenses",
      summary: e.expenses.length === 0 ? "None" : money(totalExpenses(e)),
      body: <ExpensesSection event={e} />,
    },
    details: { title: "Date, store and budget", body: <DetailsForm event={e} /> },
    notes: closed ? null : { title: "Notes", summary: e.notes || "None", body: <NotesForm event={e} /> },
    history: history.length === 0 ? null : { title: "History", body: <HistoryList entries={history} /> },
  };

  return (
    <>
      {/* Keyed so one step's button can never turn into the next step's under a second click. */}
      {step && <NextStepCard key={step} event={e} step={step} headingRef={heading} reveal={reveal} />}
      {e.status === "complete" && <ResultsSummary event={e} headingRef={heading} />}
      <Facts event={e} step={step} />
      <div className="panel-sections">
        {order.map((key) => {
          const section = content[key];
          if (!section) return null;
          return (
            <Disclosure
              key={key}
              ref={(el) => {
                if (el) sections.current.set(key, el);
                else sections.current.delete(key);
              }}
              title={section.title}
              summary={section.summary}
              open={open.has(key)}
              onToggle={() => toggle(key)}
            >
              {section.body}
            </Disclosure>
          );
        })}
      </div>
    </>
  );
}
