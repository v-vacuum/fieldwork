import { type FormEvent, useState } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, type ExpenseCategory } from "../../../shared/domain.ts";
import { api, useAction } from "../../api.ts";
import { money } from "../../format.ts";
import { Field, FormError, IconButton, Input } from "../../ui/controls.tsx";
import { CloseIcon } from "../../ui/icons.tsx";
import { Select } from "../../ui/Select.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { focusFirstInvalid, numberProblem } from "./forms.ts";
import { useDirty } from "./panelContext.ts";

const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: EXPENSE_CATEGORY_LABEL[c] }));

export function ExpensesSection({ event: e }: { event: EventDetail }) {
  const remove = useAction((id: number) => api(`/expenses/${id}`, { method: "DELETE" }));
  return (
    <div className="stack">
      {e.expenses.length > 0 && (
        <ul className="panel-list">
          {e.expenses.map((x) => (
            <li key={x.id}>
              <span className="panel-list-main">
                {EXPENSE_CATEGORY_LABEL[x.category]}
                {x.note && <span className="muted"> · {x.note}</span>}
              </span>
              <span className="num">{money(x.amount)}</span>
              <IconButton
                label={`Remove ${EXPENSE_CATEGORY_LABEL[x.category]} expense`}
                disabled={remove.isPending && remove.variables === x.id}
                onClick={() => remove.mutate(x.id)}
              >
                <CloseIcon aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <FormError error={remove.error} />
      {e.status !== "cancelled" && <ExpenseForm eventId={e.id} />}
    </div>
  );
}

function ExpenseForm({ eventId }: { eventId: number }) {
  const [form, setForm] = useState<{ category: ExpenseCategory; amount: string; note: string }>({ category: "travel", amount: "", note: "" });
  const [checked, setChecked] = useState(false);
  useDirty(form.amount !== "" || form.note !== "");
  const add = useAction(() => api(`/events/${eventId}/expenses`, { body: { ...form, amount: Number(form.amount) } }));
  const problem = numberProblem(form.amount, { required: true });

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (add.isPending) return;
    setChecked(true);
    if (problem) {
      focusFirstInvalid(ev.currentTarget);
      return;
    }
    add.mutate(undefined, {
      onSuccess: () => {
        setForm({ ...form, amount: "", note: "" });
        setChecked(false);
      },
    });
  };

  return (
    <form className="panel-expense" noValidate onSubmit={submit}>
      <Field label="Category">
        {(p) => <Select {...p} options={CATEGORY_OPTIONS} value={form.category} onChange={(category) => setForm({ ...form, category })} />}
      </Field>
      <Field label="Amount (CAD)" error={checked ? problem : null}>
        {(p) => (
          <Input
            {...p}
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            value={form.amount}
            onChange={(ev) => setForm({ ...form, amount: ev.target.value })}
          />
        )}
      </Field>
      <Field label="Note (optional)">{(p) => <Input {...p} value={form.note} onChange={(ev) => setForm({ ...form, note: ev.target.value })} />}</Field>
      <ActionButton type="submit" pending={add.isPending}>
        Add expense
      </ActionButton>
      <FormError error={add.error} />
    </form>
  );
}
