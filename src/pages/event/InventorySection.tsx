import { type FormEvent, useState } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { RESULT_STATUSES } from "../../../shared/domain.ts";
import { api, useAction } from "../../api.ts";
import { num } from "../../format.ts";
import { FormError } from "../../ui/controls.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { focusFirstInvalid, numberProblem } from "./forms.ts";
import { PanelLink } from "./PanelLink.tsx";
import { useDirty } from "./panelContext.ts";

type Row = EventDetail["inventory"][number];
type Quantities = { sent: string; left: string };

const valuesOf = (r: Row): Quantities => ({ sent: String(r.quantity_sent), left: r.quantity_left?.toString() ?? "" });

function rowProblem(v: Quantities): { field: keyof Quantities; message: string } | null {
  const sent = numberProblem(v.sent, { whole: true });
  if (sent) return { field: "sent", message: sent };
  const left = numberProblem(v.left, { whole: true });
  if (left) return { field: "left", message: left };
  if (v.left.trim() !== "" && Number(v.left) > Number(v.sent || 0)) {
    return { field: "left", message: `Only ${num(Number(v.sent || 0))} sent.` };
  }
  return null;
}

export function InventorySection({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  /** Only what's been typed. Rows without an entry show what's saved. */
  const [draft, setDraft] = useState<Record<number, Quantities>>({});
  const changed = e.inventory.filter((r) => {
    const d = draft[r.item_id];
    const saved = valuesOf(r);
    return d && (d.sent !== saved.sent || d.left !== saved.left);
  });
  useDirty(changed.length > 0);
  const save = useAction((records: { event_id: number; item_id: number; quantity_sent: number; quantity_left: number | null }[]) =>
    api("/inventory", { method: "PUT", body: { records } }),
  );

  if (e.items.length === 0) {
    return (
      <p className="muted">
        No items on this campaign. Add them in the <PanelLink to={`/campaigns/${e.campaign_id}?tab=inventory`}>inventory tab</PanelLink>.
      </p>
    );
  }

  const closing = RESULT_STATUSES.includes(e.status);
  const showLeft = closing || e.inventory.some((r) => r.quantity_left != null);

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (save.isPending) return;
    const submitted = draft;
    if (changed.some((r) => rowProblem(submitted[r.item_id]))) {
      focusFirstInvalid(ev.currentTarget);
      return;
    }
    const records = changed.map((r) => {
      const d = submitted[r.item_id];
      return {
        event_id: e.id,
        item_id: r.item_id,
        quantity_sent: Number(d.sent || 0),
        quantity_left: d.left.trim() === "" ? null : Number(d.left),
      };
    });
    save.mutate(records, { onSuccess: () => toast("Inventory saved.") });
  };

  return (
    <form className="stack" noValidate onSubmit={submit}>
      <table className="panel-table">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Item</span>
            </th>
            <th scope="col" className="num">
              Sent
            </th>
            {showLeft && (
              <>
                <th scope="col" className="num">
                  Left
                </th>
                <th scope="col" className="num">
                  Used
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {e.inventory.map((r) => {
            const d = draft[r.item_id] ?? valuesOf(r);
            const problem = draft[r.item_id] ? rowProblem(d) : null;
            const used = problem || d.left.trim() === "" ? null : Number(d.sent || 0) - Number(d.left);
            const errorId = `inventory-error-${r.item_id}`;
            const input = (field: keyof Quantities, label: string, disabled = false) => {
              const invalid = problem?.field === field;
              return (
                <input
                  className="grid-input"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  aria-label={`${r.item_name} ${label}`}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? errorId : undefined}
                  disabled={disabled}
                  value={d[field]}
                  onChange={(ev) => setDraft({ ...draft, [r.item_id]: { ...d, [field]: ev.target.value } })}
                />
              );
            };
            return (
              <tr key={r.item_id}>
                <th scope="row">
                  <span className="stack-tight">
                    <span>{r.item_name}</span>
                    {problem && (
                      <span id={errorId} className="field-error" role="alert">
                        {problem.message}
                      </span>
                    )}
                  </span>
                </th>
                <td className="num">{input("sent", "sent")}</td>
                {showLeft && (
                  <>
                    <td className="num">{input("left", "left", !closing)}</td>
                    <td className="num">{num(used)}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <FormError error={save.error} />
      <div>
        <ActionButton type="submit" pending={save.isPending}>
          Save inventory
        </ActionButton>
      </div>
    </form>
  );
}
