import { type Ref, useState } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { HEADLINE_KPI_LABEL } from "../../../shared/domain.ts";
import { money, num, unitMoney } from "../../format.ts";
import { Button } from "../../ui/controls.tsx";
import { EditIcon } from "../../ui/icons.tsx";
import { RESULT_FIELDS, ResultsForm } from "./ResultsForm.tsx";

export function ResultsSummary({ event: e, headingRef }: { event: EventDetail; headingRef: Ref<HTMLHeadingElement> }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className="stack">
      <div className="spread">
        <h3 ref={headingRef} tabIndex={-1} className="panel-results-title">
          Results
        </h3>
        {!editing && (
          <Button onClick={() => setEditing(true)}>
            <EditIcon aria-hidden="true" />
            Edit results
          </Button>
        )}
      </div>
      {editing && <ResultsForm event={e} onDone={() => setEditing(false)} />}
      {!editing && <Figures event={e} />}
      {!editing && e.notes && <p className="panel-note">{e.notes}</p>}
    </section>
  );
}

function Figures({ event: e }: { event: EventDetail }) {
  const unitCost = { interactions: e.metrics.costPerInteraction, samples: e.metrics.costPerSample, leads: e.metrics.costPerLead, sales: null };
  return (
    <dl className="panel-results">
      {RESULT_FIELDS.map(({ key, label }) => {
        const value = e.results?.[key] ?? null;
        if (value == null && key !== e.primary_goal) return null;
        const cost = unitCost[key];
        return (
          <div key={key} data-primary={key === e.primary_goal || undefined}>
            <dt>{label}</dt>
            <dd>
              <span className="panel-result-value">{key === "sales" ? money(value) : num(value)}</span>
              {key !== "sales" && cost != null && (
                <span className="small muted">
                  <span className="sr-only">{HEADLINE_KPI_LABEL[key]}: </span>
                  {unitMoney(cost)} each
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
