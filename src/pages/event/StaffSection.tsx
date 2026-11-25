import { type FormEvent, useId, useState } from "react";
import type { EventDetail, StaffSummary } from "../../../shared/api.ts";
import { RESULT_STATUSES } from "../../../shared/domain.ts";
import { api, useAction, useApi } from "../../api.ts";
import { money } from "../../format.ts";
import { Field, FormError, IconButton, Input } from "../../ui/controls.tsx";
import { AlertIcon, CloseIcon } from "../../ui/icons.tsx";
import { Combobox } from "../../ui/Select.tsx";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { ActionButton } from "./ActionButton.tsx";
import { focusFirstInvalid, numberProblem } from "./forms.ts";
import { doubleBooked } from "./nextStep.ts";
import { useDirty } from "./panelContext.ts";

type Assignment = EventDetail["assignments"][number];
type HoursField = "scheduled_hours" | "actual_hours";

export function StaffSection({ event: e }: { event: EventDetail }) {
  const update = useAction((v: { id: number; field: HoursField; value: number | null }) =>
    api(`/assignments/${v.id}`, { method: "PATCH", body: { [v.field]: v.value } }),
  );
  const remove = useAction((id: number) => api(`/assignments/${id}`, { method: "DELETE" }));
  const closing = RESULT_STATUSES.includes(e.status);
  const showActual = closing || e.assignments.some((a) => a.actual_hours != null);
  const conflicts = new Set(doubleBooked(e).map((a) => a.id));

  return (
    <div className="stack">
      {e.assignments.length > 0 && (
        <table className="panel-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Name</span>
              </th>
              <th scope="col" className="num">
                {showActual ? "Scheduled" : "Hours"}
              </th>
              {showActual && (
                <th scope="col" className="num">
                  Actual
                </th>
              )}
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
              <StaffRow
                key={a.id}
                assignment={a}
                conflict={conflicts.has(a.id)}
                showActual={showActual}
                closing={closing}
                removing={remove.isPending && remove.variables === a.id}
                onHours={(field, value) => update.mutate({ id: a.id, field, value })}
                onRemove={() => remove.mutate(a.id)}
              />
            ))}
          </tbody>
        </table>
      )}
      <FormError error={update.error ?? remove.error} />
      {e.status !== "cancelled" && <AssignForm event={e} />}
    </div>
  );
}

function StaffRow({
  assignment: a,
  conflict,
  showActual,
  closing,
  removing,
  onHours,
  onRemove,
}: {
  assignment: Assignment;
  conflict: boolean;
  showActual: boolean;
  closing: boolean;
  removing: boolean;
  onHours: (field: HoursField, value: number | null) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <tr data-conflict={conflict || undefined}>
        <th scope="row">
          <span className="stack-tight">
            <span>{a.staff_name}</span>
            <span className="small muted">{money(a.hourly_rate)}/h</span>
          </span>
        </th>
        <td className="num">
          <HoursInput
            label={`Scheduled hours for ${a.staff_name}`}
            value={a.scheduled_hours}
            required
            onCommit={(v) => onHours("scheduled_hours", v)}
          />
        </td>
        {showActual && (
          <td className="num">
            <HoursInput
              label={`Actual hours for ${a.staff_name}`}
              value={a.actual_hours}
              placeholder={String(a.scheduled_hours)}
              disabled={!closing}
              onCommit={(v) => onHours("actual_hours", v)}
            />
          </td>
        )}
        <td className="num">{money((a.actual_hours ?? a.scheduled_hours) * a.hourly_rate)}</td>
        <td className="panel-table-action">
          <IconButton label={`Remove ${a.staff_name}`} disabled={removing} onClick={onRemove}>
            <CloseIcon aria-hidden="true" />
          </IconButton>
        </td>
      </tr>
      {conflict && (
        <tr className="panel-table-note">
          <td colSpan={showActual ? 5 : 4}>
            <span className="panel-problem" data-tone={ATTENTION_TONE.double_booked}>
              <AlertIcon aria-hidden="true" />
              Double-booked: {a.conflicts.join("; ")}
            </span>
          </td>
        </tr>
      )}
    </>
  );
}

/** Saves when it loses focus or on Enter. Escape in the panel does the same, since closing moves focus. */
function HoursInput({
  label,
  value,
  placeholder,
  disabled,
  required,
  onCommit,
}: {
  label: string;
  value: number | null;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  onCommit: (v: number | null) => void;
}) {
  const [text, setText] = useState(value?.toString() ?? "");
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value?.toString() ?? "");
  }
  const problem = numberProblem(text, { required });
  const errorId = useId();
  return (
    <>
      <input
        className="grid-input panel-hours"
        type="number"
        min={0}
        step="0.25"
        inputMode="decimal"
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? errorId : undefined}
        placeholder={placeholder}
        disabled={disabled}
        value={text}
        onChange={(ev) => setText(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter") ev.currentTarget.blur();
        }}
        onBlur={() => {
          if (problem) return;
          const next = text.trim() === "" ? null : Number(text);
          if (next !== value) onCommit(next);
        }}
      />
      {problem && (
        <span id={errorId} className="field-error panel-cell-error" role="alert">
          {problem}
        </span>
      )}
    </>
  );
}

function AssignForm({ event: e }: { event: EventDetail }) {
  const staff = useApi<StaffSummary[]>("/staff");
  const defaultHours = String(hoursBetween(e.start_time, e.end_time));
  const [staffId, setStaffId] = useState("");
  const [typedHours, setTypedHours] = useState<string | null>(null);
  const hours = typedHours ?? defaultHours;
  const [checked, setChecked] = useState(false);
  useDirty(staffId !== "");
  const add = useAction(() => api(`/events/${e.id}/assignments`, { body: { staff_id: Number(staffId), scheduled_hours: Number(hours) } }));

  const assigned = new Set(e.assignments.map((a) => a.staff_id));
  const busy = (s: StaffSummary) =>
    s.upcoming.some((u) => u.event_id !== e.id && u.date === e.date && u.start_time < e.end_time && e.start_time < u.end_time);
  const staffProblem = staffId === "" ? "Pick someone." : null;
  const hoursProblem = numberProblem(hours, { required: true });

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (add.isPending) return;
    setChecked(true);
    if (staffProblem || hoursProblem) {
      focusFirstInvalid(ev.currentTarget);
      return;
    }
    add.mutate(undefined, {
      onSuccess: () => {
        setStaffId("");
        setTypedHours(null);
        setChecked(false);
      },
    });
  };

  return (
    <form className="panel-assign" noValidate onSubmit={submit}>
      <Field label="Assign staff" error={checked ? staffProblem : null}>
        {(p) => (
          <Combobox
            {...p}
            placeholder="Pick someone"
            searchLabel="Search staff"
            options={(staff.data ?? [])
              .filter((s) => !assigned.has(s.id))
              .map((s) => ({ value: String(s.id), label: s.name, detail: `${money(s.hourly_rate)}/h${busy(s) ? " · already booked then" : ""}` }))}
            value={staffId || null}
            onChange={setStaffId}
          />
        )}
      </Field>
      <Field label="Hours" error={checked ? hoursProblem : null}>
        {(p) => (
          <Input {...p} type="number" min={0} step="0.25" inputMode="decimal" value={hours} onChange={(ev) => setTypedHours(ev.target.value)} />
        )}
      </Field>
      <ActionButton type="submit" pending={add.isPending}>
        Assign
      </ActionButton>
      <FormError error={staff.error ?? add.error} />
    </form>
  );
}

function hoursBetween(start: string, end: string) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return Math.max(0, (eh * 60 + em - sh * 60 - sm) / 60);
}
