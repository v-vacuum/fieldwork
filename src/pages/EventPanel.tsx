import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { EventDetail, Location, StaffSummary } from "../../shared/api.ts";
import {
  BOOKABLE_STATUSES,
  BOOKED_STATUSES,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL,
  type EventStatus,
  type ExpenseCategory,
  GOAL_LABEL,
  type PrimaryGoal,
  RESULT_STATUSES,
  ratio,
} from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { dayYear, money, num, pct, stamp, timeRange, unitMoney } from "../format.ts";
import { Button, Field, FormError, Input, Select, Textarea } from "../ui/controls.tsx";
import { EventStatusBadge, LoadError, Loading, Meter } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";

const BOOKABLE = new Set<EventStatus>(BOOKABLE_STATUSES);
const HAS_RESULTS = new Set<EventStatus>(RESULT_STATUSES);

export function EventPanel() {
  const [params, setParams] = useSearchParams();
  const eventId = params.get("event");
  const q = useApi<EventDetail>(eventId ? `/events/${eventId}` : null);
  // Forms below are seeded from the data once, so each opening waits for a fresh fetch.
  const [openedAt, setOpenedAt] = useState(0);
  const { refetch } = q;
  useEffect(() => {
    if (!eventId) return;
    setOpenedAt(Date.now());
    void refetch();
  }, [eventId, refetch]);
  const fresh = q.data && q.dataUpdatedAt >= openedAt;
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete("event");
    setParams(next);
  };
  const e = fresh ? q.data : undefined;
  return (
    <Dialog
      open={eventId != null}
      onClose={close}
      placement="side"
      title={e ? e.location_name : "Event"}
      subtitle={
        e && (
          <>
            <Link to={`/campaigns/${e.campaign_id}`}>{e.campaign_name}</Link> · {e.client_name}
          </>
        )
      }
    >
      {!e && !q.error && <Loading />}
      {q.error && <LoadError error={q.error} />}
      {e && <EventBody key={`${e.id}-${openedAt}`} event={e} />}
    </Dialog>
  );
}

function EventBody({ event: e }: { event: EventDetail }) {
  // Declined and unscheduled events usually need a new date or location first.
  const detailsFirst = e.status === "declined" || e.status === "unscheduled";
  return (
    <>
      <BookingSection event={e} />
      {detailsFirst && <DetailsSection event={e} />}
      <CostSection event={e} />
      {HAS_RESULTS.has(e.status) && <ResultsSection event={e} />}
      <StaffSection event={e} />
      <InventorySection event={e} />
      <ExpensesSection event={e} />
      {!detailsFirst && <DetailsSection event={e} />}
      <EmailSection event={e} />
    </>
  );
}

function BookingSection({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const request = useAction(() => api(`/events/${e.id}/request`, { method: "POST" }));
  const confirm = useAction(() => api(`/events/${e.id}/confirm`, { method: "POST" }));
  const cancel = useAction(() => api(`/events/${e.id}/cancel`, { method: "POST" }));
  const restore = useAction(() => api(`/events/${e.id}/restore`, { method: "POST" }));
  const error = request.error ?? confirm.error ?? cancel.error ?? restore.error;
  const noEmail = !e.location.contact_email;

  return (
    <Section level={3} title="Booking">
      <div className="row">
        <EventStatusBadge status={e.status} />
        <span>
          {dayYear(e.date)} · {timeRange(e.start_time, e.end_time)}
        </span>
      </div>
      <dl className="kv">
        <dt>Contact</dt>
        <dd>
          {e.location.contact_name || "—"}
          {e.location.contact_email && ` · ${e.location.contact_email}`}
          {e.location.contact_phone && ` · ${e.location.contact_phone}`}
        </dd>
        <dt>Requested</dt>
        <dd>{stamp(e.requested_at)}</dd>
        <dt>Response</dt>
        <dd>
          {e.status === "declined" ? "Declined" : e.confirmed_at ? "Confirmed" : "—"}
          {e.responded_at && ` · ${stamp(e.responded_at)}`}
        </dd>
        {e.decline_reason && (
          <>
            <dt>Reason</dt>
            <dd>“{e.decline_reason}”</dd>
          </>
        )}
        {e.reminder_sent_at && (
          <>
            <dt>Reminder</dt>
            <dd>Sent {stamp(e.reminder_sent_at)}</dd>
          </>
        )}
      </dl>
      {e.status === "declined" && (
        <p className="notice">Change the date, time or location in Details below and a new request goes out automatically.</p>
      )}
      {noEmail && BOOKABLE.has(e.status) && (
        <p className="notice">This location has no contact email. Add one on the location page, or mark the event confirmed.</p>
      )}
      <div className="row">
        {BOOKABLE.has(e.status) && (
          <Button
            variant="primary"
            disabled={request.isPending}
            onClick={() => request.mutate(undefined, { onSuccess: () => toast("Booking request sent.") })}
          >
            {e.status === "unscheduled" ? "Send booking request" : "Resend request"}
          </Button>
        )}
        {BOOKABLE.has(e.status) && (
          <Button disabled={confirm.isPending} onClick={() => confirm.mutate(undefined, { onSuccess: () => toast("Marked confirmed.") })}>
            Mark confirmed
          </Button>
        )}
        {(e.status === "confirmed" || HAS_RESULTS.has(e.status)) && (
          <a className="button" href={`/api/events/${e.id}/calendar.ics`} download>
            Add to calendar
          </a>
        )}
        {e.status !== "cancelled" && e.status !== "complete" && (
          <Button
            variant="ghost"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(undefined, { onSuccess: () => toast("Event cancelled.") })}
          >
            Cancel event
          </Button>
        )}
        {e.status === "cancelled" && (
          <Button onClick={() => restore.mutate(undefined, { onSuccess: () => toast("Event restored as unscheduled.") })}>
            Restore event
          </Button>
        )}
      </div>
      <FormError error={error} />
    </Section>
  );
}

function CostSection({ event: e }: { event: EventDetail }) {
  const m = e.metrics;
  return (
    <Section level={3} title="Cost">
      <dl className="kv">
        <dt>Labour</dt>
        <dd>{money(m.labourCost)}</dd>
        <dt>Expenses</dt>
        <dd>{money(m.expenseCost)}</dd>
        <dt>Total</dt>
        <dd className={m.overBudget ? "bold" : undefined}>
          {money(m.cost)} of {money(e.cost_budget)} budget{m.overBudget ? " — over budget" : ""}
        </dd>
        <dt>Budget used</dt>
        <dd>{pct(m.budgetUtilization)}</dd>
        <dt>Labour share</dt>
        <dd>{pct(m.labourPct)}</dd>
        {e.status === "complete" && (
          <>
            <dt>Cost per interaction</dt>
            <dd>{unitMoney(m.costPerInteraction)}</dd>
            <dt>Cost per sample</dt>
            <dd>{unitMoney(m.costPerSample)}</dd>
            <dt>Cost per lead</dt>
            <dd>{unitMoney(m.costPerLead)}</dd>
          </>
        )}
      </dl>
      <Meter value={ratio(m.cost, e.cost_budget)} label="Budget used" />
    </Section>
  );
}

const asNumberOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

function ResultsSection({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const goal: PrimaryGoal = e.primary_goal;
  const [form, setForm] = useState({
    interactions: e.results?.interactions?.toString() ?? "",
    samples: e.results?.samples?.toString() ?? "",
    leads: e.results?.leads?.toString() ?? "",
    sales: e.results?.sales?.toString() ?? "",
    notes: e.notes,
  });
  const save = useAction(() =>
    api(`/events/${e.id}/close-out`, {
      body: {
        results: {
          interactions: asNumberOrNull(form.interactions),
          samples: asNumberOrNull(form.samples),
          leads: asNumberOrNull(form.leads),
          sales: asNumberOrNull(form.sales),
        },
        notes: form.notes,
      },
    }),
  );
  const field = (k: "interactions" | "samples" | "leads" | "sales", label: string) => (
    <Field label={k === goal ? `${label} (required)` : label}>
      {(p) => (
        <Input
          {...p}
          type="number"
          min={0}
          step={k === "sales" ? "0.01" : 1}
          inputMode={k === "sales" ? "decimal" : "numeric"}
          required={k === goal}
          value={form[k]}
          onChange={(ev) => setForm({ ...form, [k]: ev.target.value })}
        />
      )}
    </Field>
  );
  return (
    <Section level={3} title="Results">
      <form
        className="stack"
        onSubmit={(ev) => {
          ev.preventDefault();
          save.mutate(undefined, { onSuccess: () => toast(e.status === "complete" ? "Results updated." : "Event closed out.") });
        }}
      >
        <div className="grid-2">
          {field("interactions", GOAL_LABEL.interactions)}
          {field("samples", "Samples distributed")}
          {field("leads", GOAL_LABEL.leads)}
          {field("sales", "Sales (CAD, optional)")}
        </div>
        <Field label="Notes" hint="Shown in the client report">
          {(p) => <Textarea {...p} value={form.notes} onChange={(ev) => setForm({ ...form, notes: ev.target.value })} />}
        </Field>
        <FormError error={save.error} />
        <div>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {e.status === "complete" ? "Save results" : "Save and complete"}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function StaffSection({ event: e }: { event: EventDetail }) {
  const staff = useApi<StaffSummary[]>("/staff");
  const busy = (s: StaffSummary) =>
    s.upcoming.some((u) => u.event_id !== e.id && u.date === e.date && u.start_time < e.end_time && e.start_time < u.end_time);
  const [staffId, setStaffId] = useState("");
  const defaultHours = String(hoursBetween(e.start_time, e.end_time));
  const [hours, setHours] = useState(defaultHours);
  const add = useAction(() => api(`/events/${e.id}/assignments`, { body: { staff_id: Number(staffId), scheduled_hours: Number(hours) } }));
  const update = useAction((v: { id: number; field: "scheduled_hours" | "actual_hours"; value: number | null }) =>
    api(`/assignments/${v.id}`, { method: "PATCH", body: { [v.field]: v.value } }),
  );
  const remove = useAction((id: number) => api(`/assignments/${id}`, { method: "DELETE" }));
  const assigned = new Set(e.assignments.map((a) => a.staff_id));
  const closing = HAS_RESULTS.has(e.status);

  return (
    <Section level={3} title={`Staff (${e.assignments.length})`}>
      {e.assignments.length === 0 && <p className="muted">No one is assigned yet.</p>}
      {e.assignments.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="num">
                  Scheduled h
                </th>
                <th scope="col" className="num">
                  Actual h
                </th>
                <th scope="col" className="num">
                  Cost
                </th>
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {e.assignments.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="stack-tight">
                      <span>{a.staff_name}</span>
                      <span className="small muted">{money(a.hourly_rate)}/h</span>
                      {a.conflicts.length > 0 && <span className="small bold">Double-booked: {a.conflicts.join("; ")}</span>}
                    </div>
                  </td>
                  <td className="num">
                    <HoursInput
                      label={`Scheduled hours for ${a.staff_name}`}
                      value={a.scheduled_hours}
                      onCommit={(v) => update.mutate({ id: a.id, field: "scheduled_hours", value: v ?? 0 })}
                    />
                  </td>
                  <td className="num">
                    <HoursInput
                      label={`Actual hours for ${a.staff_name}`}
                      value={a.actual_hours}
                      placeholder={String(a.scheduled_hours)}
                      disabled={!closing}
                      onCommit={(v) => update.mutate({ id: a.id, field: "actual_hours", value: v })}
                    />
                  </td>
                  <td className="num">{money((a.actual_hours ?? a.scheduled_hours) * a.hourly_rate)}</td>
                  <td>
                    <Button variant="ghost" onClick={() => remove.mutate(a.id)} aria-label={`Remove ${a.staff_name}`}>
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!closing && e.assignments.length > 0 && <p className="small muted">Actual hours open at close-out and default to scheduled.</p>}
      {e.status !== "cancelled" && (
        <form
          className="row row-bottom"
          onSubmit={(ev) => {
            ev.preventDefault();
            add.mutate(undefined, { onSuccess: () => setStaffId("") });
          }}
        >
          <Field label="Assign staff">
            {(p) => (
              <Select {...p} required value={staffId} onChange={(ev) => setStaffId(ev.target.value)}>
                <option value="" disabled>
                  Pick someone
                </option>
                {staff.data
                  ?.filter((s) => !assigned.has(s.id))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {money(s.hourly_rate)}/h{busy(s) ? " · already booked then" : ""}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
          <Field label="Hours">
            {(p) => <Input {...p} type="number" min={0} step="0.25" inputMode="decimal" required value={hours} onChange={(ev) => setHours(ev.target.value)} />}
          </Field>
          <Button type="submit" disabled={add.isPending}>
            Assign
          </Button>
        </form>
      )}
      <FormError error={add.error ?? update.error ?? remove.error} />
    </Section>
  );
}

function HoursInput({
  label,
  value,
  placeholder,
  disabled,
  onCommit,
}: {
  label: string;
  value: number | null;
  placeholder?: string;
  disabled?: boolean;
  onCommit: (v: number | null) => void;
}) {
  const [text, setText] = useState(value?.toString() ?? "");
  return (
    <input
      className="grid-input"
      type="number"
      min={0}
      step="0.25"
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      disabled={disabled}
      value={text}
      onChange={(ev) => setText(ev.target.value)}
      onBlur={() => {
        const next = text.trim() === "" ? null : Number(text);
        if (next !== value && (next == null || next >= 0)) onCommit(next);
      }}
    />
  );
}

function InventorySection({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(e.inventory.map((r) => [r.item_id, { sent: String(r.quantity_sent), left: r.quantity_left?.toString() ?? "" }])),
  );
  const save = useAction(() =>
    api("/inventory", {
      method: "PUT",
      body: {
        records: Object.entries(draft).map(([itemId, v]) => ({
          event_id: e.id,
          item_id: Number(itemId),
          quantity_sent: Number(v.sent || 0),
          quantity_left: v.left.trim() === "" ? null : Number(v.left),
        })),
      },
    }),
  );
  if (e.items.length === 0) {
    return (
      <Section level={3} title="Inventory">
        <p className="muted">
          No items on this campaign. Add them in the <Link to={`/campaigns/${e.campaign_id}?tab=inventory`}>inventory tab</Link>.
        </p>
      </Section>
    );
  }
  const closing = HAS_RESULTS.has(e.status);
  return (
    <Section level={3} title="Inventory">
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="num">
                Sent
              </th>
              <th scope="col" className="num">
                Left
              </th>
              <th scope="col" className="num">
                Used
              </th>
            </tr>
          </thead>
          <tbody>
            {e.inventory.map((r) => {
              const d = draft[r.item_id] ?? { sent: String(r.quantity_sent), left: r.quantity_left?.toString() ?? "" };
              const used = d.left.trim() === "" ? null : Number(d.sent || 0) - Number(d.left);
              return (
                <tr key={r.item_id}>
                  <td>{r.item_name}</td>
                  <td className="num">
                    <input
                      className="grid-input"
                      type="number"
                      min={0}
                      step={1}
                      aria-label={`${r.item_name} sent`}
                      value={d.sent}
                      onChange={(ev) => setDraft({ ...draft, [r.item_id]: { ...d, sent: ev.target.value } })}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="grid-input"
                      type="number"
                      min={0}
                      step={1}
                      aria-label={`${r.item_name} left`}
                      disabled={!closing}
                      value={d.left}
                      onChange={(ev) => setDraft({ ...draft, [r.item_id]: { ...d, left: ev.target.value } })}
                    />
                  </td>
                  <td className="num">{num(used)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <FormError error={save.error} />
      <div>
        <Button disabled={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: () => toast("Inventory saved.") })}>
          Save inventory
        </Button>
      </div>
    </Section>
  );
}

function ExpensesSection({ event: e }: { event: EventDetail }) {
  const [form, setForm] = useState<{ category: ExpenseCategory; amount: string; note: string }>({ category: "travel", amount: "", note: "" });
  const add = useAction(() => api(`/events/${e.id}/expenses`, { body: { ...form, amount: Number(form.amount) } }));
  const remove = useAction((id: number) => api(`/expenses/${id}`, { method: "DELETE" }));
  return (
    <Section level={3} title={`Expenses (${e.expenses.length})`}>
      {e.expenses.length > 0 && (
        <ul className="list">
          {e.expenses.map((x) => (
            <li key={x.id} className="list-link">
              <span>
                <span className="bold">{EXPENSE_CATEGORY_LABEL[x.category]}</span>
                {x.note && <span className="muted"> · {x.note}</span>}
              </span>
              <span className="row">
                <span className="num">{money(x.amount)}</span>
                <Button variant="ghost" onClick={() => remove.mutate(x.id)} aria-label={`Remove ${EXPENSE_CATEGORY_LABEL[x.category]} expense`}>
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {e.status !== "cancelled" && (
        <form
          className="row row-bottom"
          onSubmit={(ev) => {
            ev.preventDefault();
            add.mutate(undefined, { onSuccess: () => setForm({ ...form, amount: "", note: "" }) });
          }}
        >
          <Field label="Category">
            {(p) => (
              <Select {...p} value={form.category} onChange={(ev) => setForm({ ...form, category: ev.target.value as ExpenseCategory })}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_CATEGORY_LABEL[c]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Amount (CAD)">
            {(p) => (
              <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" required value={form.amount} onChange={(ev) => setForm({ ...form, amount: ev.target.value })} />
            )}
          </Field>
          <Field label="Note">{(p) => <Input {...p} value={form.note} onChange={(ev) => setForm({ ...form, note: ev.target.value })} />}</Field>
          <Button type="submit" disabled={add.isPending}>
            Add expense
          </Button>
        </form>
      )}
      <FormError error={add.error ?? remove.error} />
    </Section>
  );
}

function DetailsSection({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const locations = useApi<Location[]>("/locations");
  const [form, setForm] = useState({
    location_id: String(e.location_id),
    date: e.date,
    start_time: e.start_time,
    end_time: e.end_time,
    cost_budget: String(e.cost_budget),
    notes: e.notes,
  });
  const save = useAction(() => {
    const next = { ...form, location_id: Number(form.location_id), cost_budget: Number(form.cost_budget || 0) };
    const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== e[k as keyof typeof next]));
    return api<{ rebooked: boolean }>(`/events/${e.id}`, { method: "PATCH", body: changed });
  });
  const booked = BOOKED_STATUSES.includes(e.status);
  const rescheduling =
    form.date !== e.date || form.start_time !== e.start_time || form.end_time !== e.end_time || form.location_id !== String(e.location_id);

  return (
    <Section level={3} title="Details">
      <form
        className="stack"
        onSubmit={(ev) => {
          ev.preventDefault();
          save.mutate(undefined, {
            onSuccess: (r) => toast(r.rebooked ? "Saved. A new booking request went to the location." : "Event saved."),
          });
        }}
      >
        <Field label="Location">
          {(p) => (
            <Select {...p} value={form.location_id} onChange={(ev) => setForm({ ...form, location_id: ev.target.value })}>
              {locations.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.city ? `, ${l.city}` : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid-2">
          <Field label="Date">{(p) => <Input {...p} type="date" required value={form.date} onChange={(ev) => setForm({ ...form, date: ev.target.value })} />}</Field>
          <Field label="Cost budget (CAD)">
            {(p) => (
              <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" value={form.cost_budget} onChange={(ev) => setForm({ ...form, cost_budget: ev.target.value })} />
            )}
          </Field>
          <Field label="Start time">
            {(p) => <Input {...p} type="time" required value={form.start_time} onChange={(ev) => setForm({ ...form, start_time: ev.target.value })} />}
          </Field>
          <Field label="End time">
            {(p) => <Input {...p} type="time" required value={form.end_time} onChange={(ev) => setForm({ ...form, end_time: ev.target.value })} />}
          </Field>
        </div>
        {!HAS_RESULTS.has(e.status) && (
          <Field label="Notes">{(p) => <Textarea {...p} value={form.notes} onChange={(ev) => setForm({ ...form, notes: ev.target.value })} />}</Field>
        )}
        {booked && rescheduling && <p className="notice">Saving sends a new booking request to the location contact.</p>}
        <FormError error={save.error} />
        <div>
          <Button type="submit" disabled={save.isPending}>
            Save details
          </Button>
        </div>
      </form>
    </Section>
  );
}

function EmailSection({ event: e }: { event: EventDetail }) {
  if (e.emails.length === 0) return null;
  return (
    <Section level={3} title="Emails sent">
      <ul className="list">
        {e.emails.map((m) => (
          <li key={m.id} className="list-link">
            <span className="stack-tight">
              <span>{m.subject}</span>
              <span className="small muted">To {m.to_address || "—"}</span>
            </span>
            <span className="small muted">{stamp(m.sent_at)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function hoursBetween(start: string, end: string) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return Math.max(0, (eh * 60 + em - sh * 60 - sm) / 60);
}
