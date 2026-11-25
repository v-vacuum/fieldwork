import { type FormEvent, useState } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { GOAL_LABEL } from "../../../shared/domain.ts";
import { api, useAction } from "../../api.ts";
import { Button, Field, FormError, Input, Textarea } from "../../ui/controls.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { focusFirstInvalid, numberProblem, useDraft } from "./forms.ts";

type ResultKey = "interactions" | "samples" | "leads" | "sales";

export const RESULT_FIELDS: readonly { key: ResultKey; label: string }[] = [
  { key: "interactions", label: GOAL_LABEL.interactions },
  { key: "samples", label: "Samples distributed" },
  { key: "leads", label: GOAL_LABEL.leads },
  { key: "sales", label: "Sales (CAD)" },
];

const asNumberOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

export function ResultsForm({ event: e, onDone }: { event: EventDetail; onDone?: () => void }) {
  const toast = useToast();
  const [checked, setChecked] = useState(false);
  const { draft, set, markSaved } = useDraft({
    interactions: e.results?.interactions?.toString() ?? "",
    samples: e.results?.samples?.toString() ?? "",
    leads: e.results?.leads?.toString() ?? "",
    sales: e.results?.sales?.toString() ?? "",
    notes: e.notes,
  });
  const save = useAction((form: typeof draft) =>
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
  const isMoney = (key: ResultKey) => key === "sales";
  const problem = (key: ResultKey) => numberProblem(draft[key], { required: key === e.primary_goal, whole: !isMoney(key) });

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (save.isPending) return;
    setChecked(true);
    if (RESULT_FIELDS.some(({ key }) => problem(key))) {
      focusFirstInvalid(ev.currentTarget);
      return;
    }
    const submitted = draft;
    save.mutate(submitted, {
      onSuccess: () => {
        markSaved(submitted);
        toast(e.status === "complete" ? "Results updated." : "Event closed out.");
        onDone?.();
      },
    });
  };

  return (
    <form className="stack" noValidate onSubmit={submit}>
      <div className="grid-2">
        {RESULT_FIELDS.map(({ key, label }) => (
          <Field key={key} label={key === e.primary_goal ? `${label} (required)` : label} error={checked ? problem(key) : null}>
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                step={isMoney(key) ? "0.01" : 1}
                inputMode={isMoney(key) ? "decimal" : "numeric"}
                aria-required={key === e.primary_goal || undefined}
                value={draft[key]}
                onChange={(ev) => set({ [key]: ev.target.value })}
              />
            )}
          </Field>
        ))}
      </div>
      <Field label="Notes for the client report">{(p) => <Textarea {...p} value={draft.notes} onChange={(ev) => set({ notes: ev.target.value })} />}</Field>
      <FormError error={save.error} />
      <div className="row">
        <ActionButton type="submit" variant="primary" pending={save.isPending}>
          {e.status === "complete" ? "Save results" : "Save and complete"}
        </ActionButton>
        {onDone && (
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
