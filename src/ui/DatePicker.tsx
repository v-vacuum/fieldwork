import { Popover as BasePopover } from "@base-ui/react/popover";
import { type KeyboardEvent, type ReactNode, type Ref, useEffect, useId, useRef, useState } from "react";
import { Button as ShadButton } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import {
  addDays,
  addMonths,
  DATE_RANGE_PRESET_LABEL,
  DATE_RANGE_PRESETS,
  type DateRange,
  type DateRangePreset,
  endOfWeek,
  isIsoDate,
  monthWeeks,
  parseDateInput,
  presetRange,
  startOfWeek,
  todayIn,
} from "../../shared/dates.ts";
import { dayYear, shortDay } from "../format.ts";
import { cx } from "./cx.ts";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons.tsx";
import { POPUP_POSITION, usePortalContainer } from "./portal.tsx";
import type { FieldControlProps } from "./Select.tsx";

const monthFmt = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const fullFmt = new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const POPOVER_CONTENT_CLASS =
  "popup popup-body z-50 rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none";
const WEEKDAYS = [
  ["Su", "Sunday"],
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
] as const;

type Bounds = { min?: string; max?: string };

/** Text on touch screens would open the keyboard over the calendar, so tapping opens only the calendar there. */
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

function boundsError(date: string, { min, max }: Bounds) {
  if (min && date < min) return `Pick ${dayYear(min)} or later.`;
  if (max && date > max) return `Pick ${dayYear(max)} or earlier.`;
  return null;
}

export type CalendarSelection = { kind: "single"; value: string | null } | { kind: "range"; value: DateRange };

/** Keeps a calendar on the date it opened with until the person navigates. */
const initialCursor = (selection: CalendarSelection, today: string, { min, max }: Bounds) => {
  const chosen = selection.kind === "single" ? selection.value : (selection.value.from ?? selection.value.to);
  const start = chosen ?? today;
  if (min && start < min) return min;
  if (max && start > max) return max;
  return start;
};

/** Every month takes six rows, so popups keep their height from month to month. */
const MAX_WEEKS = 6;
const paddedWeeks = (date: string) => {
  const weeks = monthWeeks(date);
  return Array.from({ length: MAX_WEEKS }, (_, i) => weeks[i] ?? []);
};

type RangePosition = "start" | "middle" | "end" | "only";

function rangePosition(date: string, from: string | null, to: string | null): RangePosition | undefined {
  if (from && to) {
    if (from === to) return date === from ? "only" : undefined;
    if (date === from) return "start";
    if (date === to) return "end";
    return date > from && date < to ? "middle" : undefined;
  }
  return date === (from ?? to) ? "only" : undefined;
}

/** One month of days, operable with arrow keys, Home, End, Page Up and Page Down. */
export function Calendar({
  selection,
  onPick,
  min,
  max,
  focusRef,
}: Bounds & {
  selection: CalendarSelection;
  onPick: (date: string) => void;
  /** Receives the day that should take focus when the calendar opens. */
  focusRef?: Ref<HTMLButtonElement>;
}) {
  const today = todayIn();
  const [cursor, setCursor] = useState(() => initialCursor(selection, today, { min, max }));
  const [hovered, setHovered] = useState<string | null>(null);
  const grid = useRef<HTMLTableElement>(null);
  const moveFocus = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${cursor}"]`)?.focus();
  }, [cursor]);

  const range = selection.kind === "range" ? selection.value : null;
  const anchor = range?.from && !range.to ? range.from : null;
  const previewTo = anchor && hovered ? hovered : null;
  const shownFrom = anchor && previewTo && previewTo < anchor ? previewTo : (range?.from ?? null);
  const shownTo = anchor && previewTo ? (previewTo < anchor ? anchor : previewTo) : (range?.to ?? null);

  const go = (date: string) => {
    moveFocus.current = true;
    setCursor(date);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const month = e.shiftKey ? 12 : 1;
    const target: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => startOfWeek(cursor),
      End: () => endOfWeek(cursor),
      PageUp: () => addMonths(cursor, -month),
      PageDown: () => addMonths(cursor, month),
    };
    if (!Object.hasOwn(target, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    go(target[e.key]());
  };

  return (
    <div className="calendar">
      <div className="calendar-head">
        <span id={titleId} className="bold" aria-live="polite">
          {monthFmt.format(toUtc(cursor))}
        </span>
        <span className="calendar-nav">
          <ShadButton
            type="button"
            variant="ghost"
            size="icon-sm"
            className="icon-button"
            aria-label="Previous month"
            title="Previous month"
            onClick={() => setCursor(addMonths(cursor, -1))}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </ShadButton>
          <ShadButton
            type="button"
            variant="ghost"
            size="icon-sm"
            className="icon-button"
            aria-label="Next month"
            title="Next month"
            onClick={() => setCursor(addMonths(cursor, 1))}
          >
            <ChevronRightIcon aria-hidden="true" />
          </ShadButton>
        </span>
      </div>
      <table ref={grid} role="grid" aria-labelledby={titleId} className="calendar-grid" onKeyDown={onKeyDown} onPointerLeave={() => setHovered(null)}>
        <thead>
          <tr>
            {WEEKDAYS.map(([short, long]) => (
              <th key={long} scope="col" abbr={long}>
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paddedWeeks(cursor).map((week, i) => (
            <tr key={i}>
              {week.length === 0 && <td colSpan={7} />}
              {week.map((date) => {
                if (date.slice(0, 7) !== cursor.slice(0, 7)) return <td key={date} />;
                const outside = boundsError(date, { min, max }) != null;
                const position = selection.kind === "single" ? (selection.value === date ? "only" : undefined) : rangePosition(date, shownFrom, shownTo);
                return (
                  <td key={date} role="gridcell" aria-selected={position != null} data-range={position}>
                    <ShadButton
                      ref={date === cursor ? focusRef : undefined}
                      type="button"
                      variant="ghost"
                      className="calendar-day"
                      data-date={date}
                      tabIndex={date === cursor ? 0 : -1}
                      aria-label={fullFmt.format(toUtc(date))}
                      aria-current={date === today ? "date" : undefined}
                      aria-disabled={outside || undefined}
                      onPointerEnter={() => setHovered(date)}
                      onClick={() => {
                        if (outside) return;
                        setCursor(date);
                        onPick(date);
                      }}
                    >
                      {Number(date.slice(8))}
                    </ShadButton>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A date typed as text, like "Nov 25", "2026-11-25" or "tomorrow". */
function DateTextInput({
  value,
  onChange,
  min,
  max,
  required,
  className,
  inputRef,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: Bounds &
  FieldControlProps & {
    value: string | null;
    onChange: (value: string | null) => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    className?: string;
    inputRef: React.RefObject<HTMLInputElement | null>;
    onClick?: () => void;
    onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
    "aria-label"?: string;
  }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [typingError, setTypingError] = useState<string | null>(null);
  const errorId = useId();
  const error = typingError ?? (value ? boundsError(value, { min, max }) : null);

  useEffect(() => inputRef.current?.setCustomValidity(error ?? ""), [error, inputRef]);

  // A date picked in the calendar replaces whatever was being typed.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (draft !== null && draft !== value) setDraft(null);
    setTypingError(null);
  }

  const commit = () => {
    if (draft === null) return;
    const text = draft.trim();
    if (text === "") {
      setDraft(null);
      setTypingError(null);
      onChange(null);
      return;
    }
    const parsed = parseDateInput(text, todayIn());
    const problem = parsed ? boundsError(parsed, { min, max }) : "Enter a date like 2026-11-25 or Nov 25.";
    setTypingError(problem);
    if (parsed && !problem) {
      setDraft(null);
      onChange(parsed);
    }
  };

  return (
    <>
      <Input
        ref={inputRef}
        type="text"
        autoComplete="off"
        inputMode={isTouch() ? "none" : undefined}
        className={cx("control", className)}
        required={required}
        aria-invalid={invalid ?? (error ? true : undefined)}
        aria-describedby={cx(describedBy, error && errorId) || undefined}
        value={draft ?? (value ? dayYear(value) : "")}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setDraft(e.target.value);
          setTypingError(null);
          if (isIsoDate(e.target.value) && !boundsError(e.target.value, { min, max })) onChange(e.target.value);
        }}
        onBlur={commit}
        {...props}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          props.onKeyDown?.(e);
        }}
      />
      {error && (
        <span id={errorId} className="field-error control-error">
          {error}
        </span>
      )}
    </>
  );
}

type OpenedBy = "input" | "button";

/** A single date as "YYYY-MM-DD". Type it or pick it from the calendar. An empty value is "". */
export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder = "Pick a date",
  className,
  ...aria
}: Bounds &
  FieldControlProps & {
    value: string;
    onChange: (value: string) => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    className?: string;
    "aria-label"?: string;
  }) {
  const [open, setOpen] = useState(false);
  const openedBy = useRef<OpenedBy>("button");
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const focusDay = useRef<HTMLButtonElement>(null);
  const container = usePortalContainer();
  const today = todayIn();

  const openFrom = (source: OpenedBy) => {
    openedBy.current = source;
    setOpen(true);
  };
  const pick = (date: string) => {
    onChange(date);
    setOpen(false);
  };

  return (
    <div className={cx("control-group", className)} ref={anchor}>
      <DateTextInput
        id={id}
        inputRef={input}
        className="control"
        value={value || null}
        onChange={(v) => onChange(v ?? "")}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        onClick={() => openFrom("input")}
        onKeyDown={(e) => {
          if (e.key === "Enter" && open) setOpen(false);
          if (e.key !== "ArrowDown") return;
          e.preventDefault();
          if (open) focusDay.current?.focus();
          else openFrom("button");
        }}
        {...aria}
      />
      <BasePopover.Root
        open={open}
        onOpenChange={(next, details) => {
          // The text input belongs to the picker, so pressing or focusing it isn't "outside".
          if (!next && details.reason === "outside-press" && details.event.target instanceof Node && anchor.current?.contains(details.event.target)) {
            details.cancel();
            return;
          }
          if (next) openFrom("button");
          else setOpen(false);
        }}
      >
        <BasePopover.Trigger
          render={
            <ShadButton
              type="button"
              variant="ghost"
              size="icon"
              className="control-adornment"
              aria-label="Open calendar"
            />
          }
          disabled={disabled}
        >
          <CalendarIcon aria-hidden="true" />
        </BasePopover.Trigger>
        <BasePopover.Portal container={container}>
          <BasePopover.Positioner {...POPUP_POSITION} anchor={anchor} align="start">
            <BasePopover.Popup
              className={POPOVER_CONTENT_CLASS}
              aria-label="Calendar"
              initialFocus={() => (openedBy.current === "input" ? false : focusDay.current)}
              finalFocus={input}
            >
              <Calendar selection={{ kind: "single", value: value || null }} onPick={pick} min={min} max={max} focusRef={focusDay} />
              <div className="popup-foot">
                <ShadButton variant="ghost" disabled={boundsError(today, { min, max }) != null} onClick={() => pick(today)}>
                  Today
                </ShadButton>
                {!required && value && (
                  <ShadButton variant="ghost" onClick={() => pick("")}>
                    Clear
                  </ShadButton>
                )}
              </div>
            </BasePopover.Popup>
          </BasePopover.Positioner>
        </BasePopover.Portal>
      </BasePopover.Root>
    </div>
  );
}

const sameRange = (a: DateRange, b: DateRange) => a.from === b.from && a.to === b.to;

/** "This week", "Nov 25 – Dec 1", "From Nov 25", or null when both ends are open. */
export function describeRange(range: DateRange, presets: readonly DateRangePreset[] = DATE_RANGE_PRESETS) {
  const preset = presets.find((p) => sameRange(presetRange(p, todayIn()), range));
  if (preset) return DATE_RANGE_PRESET_LABEL[preset];
  if (range.from && range.to) return range.from === range.to ? shortDay(range.from) : `${shortDay(range.from)} – ${shortDay(range.to)}`;
  if (range.from) return `From ${shortDay(range.from)}`;
  if (range.to) return `Until ${shortDay(range.to)}`;
  return null;
}

type RangePanelProps = Bounds & {
  value: DateRange;
  onChange: (value: DateRange) => void;
  presets?: readonly DateRangePreset[];
  focusRef?: Ref<HTMLButtonElement>;
};

/** Presets, typed ends and a calendar. The body of DateRangePicker, reusable in other panels. */
export function DateRangePanel({ value, onChange, presets = DATE_RANGE_PRESETS, min, max, focusRef }: RangePanelProps) {
  const today = todayIn();
  const fromInput = useRef<HTMLInputElement>(null);
  const toInput = useRef<HTMLInputElement>(null);
  const [calendarKey, setCalendarKey] = useState(0);

  const pick = (date: string) => {
    if (!value.from || value.to) onChange({ from: date, to: null });
    else onChange(date < value.from ? { from: date, to: value.from } : { from: value.from, to: date });
  };
  // A fresh calendar jumps to the new range's month.
  const replace = (next: DateRange) => {
    onChange(next);
    setCalendarKey((k) => k + 1);
  };

  return (
    <div className="range-panel">
      {presets.length > 0 && (
        <div className="range-presets">
          {presets.map((p) => {
            const range = presetRange(p, today);
            const active = sameRange(range, value);
            return (
              <ShadButton
                key={p}
                type="button"
                variant={active ? "default" : "outline"}
                className="chip"
                aria-pressed={active}
                onClick={() => replace(active ? { from: null, to: null } : range)}
              >
                {DATE_RANGE_PRESET_LABEL[p]}
              </ShadButton>
            );
          })}
        </div>
      )}
      <div className="range-inputs">
        <div className="control-group">
          <DateTextInput
            inputRef={fromInput}
            className="control"
            aria-label="From"
            placeholder="From"
            value={value.from}
            min={min}
            max={value.to ?? max}
            onChange={(from) => replace({ ...value, from })}
          />
        </div>
        <span aria-hidden="true" className="muted">
          –
        </span>
        <div className="control-group">
          <DateTextInput
            inputRef={toInput}
            className="control"
            aria-label="To"
            placeholder="To"
            value={value.to}
            min={value.from ?? min}
            max={max}
            onChange={(to) => replace({ ...value, to })}
          />
        </div>
      </div>
      <Calendar key={calendarKey} selection={{ kind: "range", value }} onPick={pick} min={min} max={max} focusRef={focusRef} />
    </div>
  );
}

/** A start and end date. Either end can stay open. */
export function DateRangePicker({
  id,
  placeholder = "Any date",
  disabled,
  className,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": describedBy,
  ...panel
}: Omit<RangePanelProps, "focusRef"> &
  FieldControlProps & { placeholder?: string; disabled?: boolean; className?: string; "aria-label"?: string }) {
  const container = usePortalContainer();
  const focusDay = useRef<HTMLButtonElement>(null);
  const text = describeRange(panel.value, panel.presets);
  let footer: ReactNode = null;
  if (panel.value.from || panel.value.to) {
    footer = (
      <div className="popup-foot">
        <ShadButton variant="ghost" onClick={() => panel.onChange({ from: null, to: null })}>
          Clear
        </ShadButton>
      </div>
    );
  }
  return (
    <BasePopover.Root>
      <BasePopover.Trigger
        render={<ShadButton type="button" variant="outline" className={cx("control select-trigger", className)} />}
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={describedBy}
      >
        <span className="select-value" data-placeholder={text == null || undefined}>
          {text ?? placeholder}
        </span>
        <CalendarIcon aria-hidden="true" />
      </BasePopover.Trigger>
      <BasePopover.Portal container={container}>
        <BasePopover.Positioner {...POPUP_POSITION} align="start">
          <BasePopover.Popup className={POPOVER_CONTENT_CLASS} aria-label={ariaLabel ?? "Date range"} initialFocus={focusDay}>
            <DateRangePanel {...panel} focusRef={focusDay} />
            {footer}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
