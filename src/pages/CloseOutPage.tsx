import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { CloseOutRow } from "../../shared/api.ts";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, GOAL_LABEL, type PrimaryGoal } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { useOpenEvent } from "../components.tsx";
import { eventFilterDefs, eventSearchText } from "../eventFilters.ts";
import { day } from "../format.ts";
import { Button } from "../ui/controls.tsx";
import { Empty, LoadError, Loading } from "../ui/data.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { useFilters } from "../ui/filters.ts";
import { PageHeader, Section } from "../ui/layout.tsx";

/** What's typed in a row's cells, by cell name. */
type Cells = Readonly<Record<string, string>>;

/** A row that was saved here, with the values it was saved with. */
type SavedRow = { row: CloseOutRow; cells: Cells };

/*
  Typed but unsaved values, by event. They outlive the rows, which unmount when a filter hides
  them, and the page, so looking something up elsewhere doesn't lose them.
*/
const keptEdits = new Map<number, Cells>();

export function CloseOutPage() {
  const q = useApi<CloseOutRow[]>("/close-out");
  const [saved, setSaved] = useState<ReadonlyMap<number, SavedRow>>(new Map());
  const [edits, setEdits] = useState<ReadonlyMap<number, Cells>>(() => new Map(keptEdits));
  const waiting = q.data ?? [];
  // Rows stay in place after saving (marked saved) so the coordinator keeps their position while working down the list.
  const rows = [...waiting, ...[...saved.values()].map((s) => s.row).filter((r) => !waiting.some((x) => x.id === r.id))].sort(
    (a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time) || a.id - b.id,
  );
  const filters = useFilters(eventFilterDefs(rows, ["campaign", "client", "location", "date"]), eventSearchText);
  const unsaved = waiting.filter((r) => edits.has(r.id) && !saved.has(r.id)).length;
  useLeaveWarning(unsaved > 0);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const shown = filters.apply(rows);
  const left = filters.apply(waiting).filter((r) => !saved.has(r.id)).length;

  const groups = new Map<number, CloseOutRow[]>();
  for (const r of shown) groups.set(r.campaign_id, [...(groups.get(r.campaign_id) ?? []), r]);

  const writeEdits = (id: number, cells: Cells | null) => {
    if (cells) keptEdits.set(id, cells);
    else keptEdits.delete(id);
    setEdits(new Map(keptEdits));
  };
  const onEdit = (id: number, cell: string, value: string) => writeEdits(id, { ...keptEdits.get(id), [cell]: value });
  const onSaved = (row: CloseOutRow, cells: Cells) => {
    setSaved((s) => new Map(s).set(row.id, { row, cells }));
    writeEdits(row.id, null);
  };

  // People come here from one campaign's steps with the campaign filter set, and go back the same way.
  const campaignFilter = filters.values.campaign;
  const only = campaignFilter?.kind === "multi" && campaignFilter.values.length === 1 ? campaignFilter.values[0] : null;
  const campaign = rows.find((r) => String(r.campaign_id) === only);
  const back = campaign ? { to: `/campaigns/${campaign.campaign_id}`, label: campaign.campaign_name } : { to: "/calendar", label: "Calendar" };

  return (
    <>
      <PageHeader title="Close out" back={back} />
      <FilterBar filters={filters} searchLabel="Search events" count={`${left} to close out${unsaved > 0 ? `, ${unsaved} unsaved` : ""}`} />
      {shown.length === 0 && <Empty>{rows.length === 0 ? "No events are waiting for results." : "No events match."}</Empty>}
      {[...groups.values()].map((list) => (
        <Section key={list[0].campaign_id} title={list[0].campaign_name} actions={<span className="muted">{list[0].client_name}</span>}>
          <CampaignGrid rows={list} saved={saved} edits={edits} onEdit={onEdit} onSaved={onSaved} />
        </Section>
      ))}
    </>
  );
}

/** Asks before a reload or closed tab throws away typed values. */
function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}

const RESULT_FIELDS = ["interactions", "samples", "leads", "sales"] as const;
const RESULT_LABEL: Record<(typeof RESULT_FIELDS)[number], string> = { ...GOAL_LABEL, sales: "Sales $" };
const NOTES = "notes";
const hoursCell = (assignmentId: number) => `hours-${assignmentId}`;
const expenseCell = (category: string) => `expense-${category}`;
const leftCell = (itemId: number) => `left-${itemId}`;

const toCells = (r: CloseOutRow): Cells =>
  Object.fromEntries([
    ...r.assignments.map((a) => [hoursCell(a.id), a.actual_hours?.toString() ?? ""]),
    ...EXPENSE_CATEGORIES.map((c) => [expenseCell(c), r.expenses[c] ? String(r.expenses[c]) : ""]),
    ...r.items.map((i) => [leftCell(i.item_id), i.quantity_left?.toString() ?? ""]),
    ...RESULT_FIELDS.map((f) => [f, r.results?.[f]?.toString() ?? ""]),
    [NOTES, r.notes],
  ]);

const isNonNegative = (s: string) => s.trim() === "" || (Number.isFinite(Number(s)) && Number(s) >= 0);
const isCount = (s: string) => s.trim() === "" || (Number.isInteger(Number(s)) && Number(s) >= 0);

type EditHandlers = {
  edits: ReadonlyMap<number, Cells>;
  saved: ReadonlyMap<number, SavedRow>;
  onEdit: (eventId: number, cell: string, value: string) => void;
  onSaved: (row: CloseOutRow, cells: Cells) => void;
};

/** Spreadsheet-style close-out: arrow keys move between rows, Tab across, Enter saves a row. */
function CampaignGrid({ rows, saved, edits, onEdit, onSaved }: EditHandlers & { rows: CloseOutRow[] }) {
  const items = rows[0].items;
  const goal: PrimaryGoal = rows[0].primary_goal;
  const gridId = `grid-${rows[0].campaign_id}`;

  const onKeyDown = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLInputElement) || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const row = Number(target.dataset.row);
    const col = target.dataset.col;
    const next = document.querySelector<HTMLInputElement>(
      `#${gridId} input[data-row="${row + (e.key === "ArrowDown" ? 1 : -1)}"][data-col="${col}"]:not(:disabled)`,
    );
    next?.focus();
    next?.select();
  };

  return (
    <div className="table-wrap">
      <table className="table table-sticky" id={gridId}>
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">Actual hours</th>
            {EXPENSE_CATEGORIES.map((c) => (
              <th key={c} scope="col" className="num">
                {EXPENSE_CATEGORY_LABEL[c]} $
              </th>
            ))}
            {items.map((i) => (
              <th key={i.item_id} scope="col" className="num">
                {i.item_name} left
              </th>
            ))}
            {RESULT_FIELDS.map((f) => (
              <th key={f} scope="col" className="num">
                {RESULT_LABEL[f]}
                {f === goal && (
                  <abbr className="required-mark" title="Required: the campaign's primary goal">
                    *
                  </abbr>
                )}
              </th>
            ))}
            <th scope="col">Notes</th>
            <th scope="col">
              <span className="sr-only">Save</span>
            </th>
          </tr>
        </thead>
        <tbody onKeyDown={onKeyDown}>
          {rows.map((r, i) => (
            <GridRow
              key={r.id}
              row={r}
              index={i}
              goal={goal}
              cells={{ ...toCells(r), ...(saved.get(r.id)?.cells ?? edits.get(r.id)) }}
              saved={saved.has(r.id)}
              onEdit={(cell, value) => onEdit(r.id, cell, value)}
              onSaved={(cells) => onSaved(r, cells)}
              gridId={gridId}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GridRow({
  row,
  index,
  goal,
  cells,
  saved,
  onEdit,
  onSaved,
  gridId,
}: {
  row: CloseOutRow;
  index: number;
  goal: PrimaryGoal;
  cells: Cells;
  saved: boolean;
  onEdit: (cell: string, value: string) => void;
  onSaved: (cells: Cells) => void;
  gridId: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const moveFocusAfterSave = useRef(false);
  const openEvent = useOpenEvent();
  const hours = row.assignments.map((a) => cells[hoursCell(a.id)]);
  const expenses = EXPENSE_CATEGORIES.map((c) => cells[expenseCell(c)]);
  const left = row.items.map((i) => cells[leftCell(i.item_id)]);
  // Only cells changed here are sent, so a stale row can't overwrite what someone entered elsewhere since it loaded.
  const loaded = toCells(row);
  const changed = (key: string) => cells[key] !== loaded[key];
  const save = useAction(() =>
    api(`/events/${row.id}/close-out`, {
      body: {
        actual_hours: row.assignments.flatMap((a, i) =>
          changed(hoursCell(a.id)) ? [{ assignment_id: a.id, hours: hours[i].trim() ? Number(hours[i]) : null }] : [],
        ),
        expenses: Object.fromEntries(EXPENSE_CATEGORIES.flatMap((c, i) => (changed(expenseCell(c)) ? [[c, Number(expenses[i] || 0)]] : []))),
        quantity_left: row.items.flatMap((item, i) => (changed(leftCell(item.item_id)) && left[i].trim() ? [{ item_id: item.item_id, quantity: Number(left[i]) }] : [])),
        results: Object.fromEntries(RESULT_FIELDS.map((f) => [f, cells[f].trim() === "" ? null : Number(cells[f])])),
        ...(changed(NOTES) && { notes: cells[NOTES] }),
      },
    }),
  );

  const invalid = (key: string, value: string, count = false) => (count ? !isCount(value) : !isNonNegative(value)) || (key === goal && value.trim() === "");
  const leftInvalid = (item: CloseOutRow["items"][number]) => {
    const value = cells[leftCell(item.item_id)];
    return !isCount(value) || Number(value || 0) > item.quantity_sent;
  };

  const submit = () => {
    const problems: string[] = [];
    if (cells[goal].trim() === "") problems.push(`${RESULT_LABEL[goal]} is required`);
    const allNumbers = [...hours, ...expenses, cells.sales].every(isNonNegative);
    const allCounts = [cells.interactions, cells.samples, cells.leads, ...left].every(isCount);
    if (!allNumbers || !allCounts) problems.push("numbers must be zero or more, and counts whole numbers");
    if (row.items.some(leftInvalid)) problems.push("quantity left can't exceed quantity sent");
    if (problems.length > 0) {
      setError(`${problems.join("; ")}.`);
      return;
    }
    setError(null);
    save.mutate(undefined, {
      onSuccess: () => {
        moveFocusAfterSave.current = true;
        onSaved(cells);
      },
    });
  };

  // Runs after the row has rendered as saved (its inputs disabled), so focus can't be lost to the page.
  useEffect(() => {
    if (!saved || !moveFocusAfterSave.current) return;
    moveFocusAfterSave.current = false;
    const next = document.querySelector<HTMLInputElement>(`#${gridId} input[data-row="${index + 1}"]:not(:disabled)`);
    if (next) next.focus();
    else document.getElementById(`saved-${row.id}`)?.focus();
  }, [saved, gridId, index, row.id]);

  // Text inputs with a numeric keyboard: native number inputs change values on arrow keys and scroll.
  const cell = (
    col: string,
    name: string,
    label: string,
    opts: { invalid?: boolean; wide?: boolean; placeholder?: string } = {},
  ) => (
    <input
      className="grid-input"
      data-row={index}
      data-col={col}
      data-wide={opts.wide ? "true" : undefined}
      type="text"
      inputMode={opts.wide ? undefined : "decimal"}
      placeholder={opts.placeholder}
      aria-label={`${label}, ${row.location_name} ${row.date}`}
      aria-invalid={opts.invalid || undefined}
      value={cells[name]}
      disabled={saved}
      onChange={(e) => onEdit(name, e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      }}
    />
  );

  return (
    <>
      <tr data-saved={saved || undefined}>
        <td className="nowrap">
          <div className="stack-tight">
            <button type="button" className="link-button bold" onClick={() => openEvent(row.id)}>
              {row.location_name}
            </button>
            <span className="small muted">{day(row.date)}</span>
          </div>
        </td>
        <td>
          {row.assignments.length === 0 ? (
            <span className="small muted">No staff</span>
          ) : (
            <div className="stack-sm">
              {row.assignments.map((a, ai) => (
                <label key={a.id} className="row row-end small">
                  <span className="muted">{a.staff_name.split(" ")[0]}</span>
                  {cell(`h${ai}`, hoursCell(a.id), `Actual hours for ${a.staff_name}`, {
                    invalid: !isNonNegative(hours[ai]),
                    placeholder: String(a.scheduled_hours),
                  })}
                </label>
              ))}
            </div>
          )}
        </td>
        {EXPENSE_CATEGORIES.map((c, i) => (
          <td key={c} className="num">
            {cell(c, expenseCell(c), `${EXPENSE_CATEGORY_LABEL[c]} expenses`, { invalid: !isNonNegative(expenses[i]) })}
          </td>
        ))}
        {row.items.map((i) => (
          <td key={i.item_id} className="num">
            <div className="stack-tight">
              {cell(`i${i.item_id}`, leftCell(i.item_id), `${i.item_name} left`, { invalid: leftInvalid(i) })}
              <span className="small muted">of {i.quantity_sent}</span>
            </div>
          </td>
        ))}
        {RESULT_FIELDS.map((f) => (
          <td key={f} className="num">
            {cell(f, f, RESULT_LABEL[f], { invalid: invalid(f, cells[f], f !== "sales") && (f !== goal || error != null) })}
          </td>
        ))}
        <td>{cell(NOTES, NOTES, "Notes", { wide: true })}</td>
        <td>
          {saved ? (
            <span id={`saved-${row.id}`} tabIndex={-1} className="small muted">
              Saved
            </span>
          ) : (
            <Button variant="primary" disabled={save.isPending} onClick={submit}>
              Save
            </Button>
          )}
        </td>
      </tr>
      {(error || save.error) && (
        <tr>
          <td colSpan={99} role="alert" className="small bold">
            {error ?? (save.error as Error).message}
          </td>
        </tr>
      )}
    </>
  );
}
