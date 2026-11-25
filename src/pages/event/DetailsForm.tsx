import { type FormEvent, useState } from "react";
import type { EventDetail, Location } from "../../../shared/api.ts";
import { BOOKED_STATUSES, type EventStatus } from "../../../shared/domain.ts";
import { api, useAction, useApi } from "../../api.ts";
import { Field, FormError, Input } from "../../ui/controls.tsx";
import { DatePicker } from "../../ui/DatePicker.tsx";
import { Combobox } from "../../ui/Select.tsx";
import { TimePicker } from "../../ui/TimePicker.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { focusFirstInvalid, numberProblem, useDraft } from "./forms.ts";

/** Moving an event away from a store with an open or accepted request sends that store a cancellation. */
const TOLD_WHEN_MOVED: readonly EventStatus[] = ["requested", "confirmed"];

export function DetailsForm({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const locations = useApi<Location[]>("/locations");
  const { draft, changed, set, markSaved } = useDraft({
    location_id: String(e.location_id),
    date: e.date,
    start_time: e.start_time,
    end_time: e.end_time,
    cost_budget: String(e.cost_budget),
  });
  const [checked, setChecked] = useState(false);
  const save = useAction((form: typeof draft) => {
    const values = { ...form, location_id: Number(form.location_id), cost_budget: Number(form.cost_budget || 0) };
    const body = Object.fromEntries(changed.map((k) => [k, values[k]]));
    return api<{ rebooked: boolean }>(`/events/${e.id}`, { method: "PATCH", body });
  });

  const booked = BOOKED_STATUSES.includes(e.status);
  const moved = changed.includes("location_id");
  const rescheduling = moved || changed.includes("date") || changed.includes("start_time") || changed.includes("end_time");
  const rebooking = booked && rescheduling;
  const dateProblem = rebooking && draft.date < e.today ? "Pick a date that hasn’t passed." : null;
  const endProblem = draft.end_time <= draft.start_time ? "Must be after the start time." : null;
  const budgetProblem = numberProblem(draft.cost_budget);

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (save.isPending) return;
    setChecked(true);
    if (dateProblem || endProblem || budgetProblem) {
      focusFirstInvalid(ev.currentTarget);
      return;
    }
    if (changed.length === 0) {
      toast("Event saved.");
      return;
    }
    const submitted = draft;
    save.mutate(submitted, {
      onSuccess: (r) => {
        markSaved(submitted);
        setChecked(false);
        toast(r.rebooked ? "Saved. A new booking request went to the store." : "Event saved.");
      },
    });
  };

  return (
    <form className="stack" onSubmit={submit}>
      <Field label="Store">
        {(p) => (
          <Combobox
            {...p}
            required
            searchLabel="Search stores"
            options={(locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name, detail: l.city }))}
            value={draft.location_id}
            onChange={(location_id) => set({ location_id })}
          />
        )}
      </Field>
      <div className="panel-schedule">
        <div className="panel-date">
          <Field label="Date" error={checked ? dateProblem : null}>
            {(p) => <DatePicker {...p} required value={draft.date} onChange={(date) => set({ date })} />}
          </Field>
        </div>
        <Field label="Start time">
          {(p) => <TimePicker {...p} required value={draft.start_time} onChange={(start_time) => set({ start_time })} />}
        </Field>
        <Field label="End time" error={checked ? endProblem : null}>
          {(p) => <TimePicker {...p} required value={draft.end_time} onChange={(end_time) => set({ end_time })} />}
        </Field>
      </div>
      <div className="panel-budget">
        <Field label="Cost budget (CAD)" error={checked ? budgetProblem : null}>
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={draft.cost_budget}
              onChange={(ev) => set({ cost_budget: ev.target.value })}
            />
          )}
        </Field>
      </div>
      {rebooking && (
        <p className="panel-callout" role="status">
          {moved && TOLD_WHEN_MOVED.includes(e.status)
            ? `Saving emails a cancellation to ${e.location_name} and a booking request to the new store.`
            : "Saving emails the store a new booking request."}
        </p>
      )}
      <FormError error={locations.error ?? save.error} />
      <div>
        <ActionButton type="submit" variant={rebooking ? "primary" : "secondary"} pending={save.isPending}>
          {rebooking ? "Save and send request" : "Save details"}
        </ActionButton>
      </div>
    </form>
  );
}
