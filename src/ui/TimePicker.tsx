import { Autocomplete } from "@base-ui/react/autocomplete";
import { useEffect, useRef, useState } from "react";
import { InputGroup, InputGroupButton } from "../components/ui/input-group.tsx";
import { parseTimeInput } from "../../shared/dates.ts";
import { cx } from "./cx.ts";
import { CheckIcon, ClockIcon } from "./icons.tsx";
import { POPUP_POSITION, usePortalContainer } from "./portal.tsx";
import type { FieldControlProps } from "./Select.tsx";

const STEP_MINUTES = 30;
const DAY_MINUTES = 24 * 60;

const TIMES = Array.from({ length: DAY_MINUTES / STEP_MINUTES }, (_, i) => {
  const minutes = i * STEP_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

/** A time of day as 24-hour "HH:MM". Type any time ("9", "2:15pm") or pick a half hour from the list. */
export function TimePicker({
  id,
  value,
  onChange,
  required,
  disabled,
  className,
  ...aria
}: FieldControlProps & {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const container = usePortalContainer();
  const invalid = draft !== null && draft.trim() !== "" && parseTimeInput(draft) === null;

  useEffect(() => input.current?.setCustomValidity(invalid ? "Enter a time like 9:30 or 2pm." : ""), [invalid]);

  useEffect(() => {
    if (!open) return;
    const nearest = TIMES.findLast((t) => t <= value) ?? TIMES[0];
    // The popup gets its height when it's positioned, a frame after it mounts.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const item = popup.current?.querySelector<HTMLElement>(`[data-time="${nearest}"]`);
        if (popup.current && item) popup.current.scrollTop = item.offsetTop - (popup.current.clientHeight - item.offsetHeight) / 2;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, value]);

  const commit = (text: string) => {
    const parsed = parseTimeInput(text);
    if (parsed) {
      onChange(parsed);
      setDraft(null);
    } else if (text.trim() === "") {
      if (!required) onChange("");
      setDraft(null);
    }
  };

  return (
    <Autocomplete.Root
      items={TIMES}
      mode="none"
      openOnInputClick
      open={open}
      onOpenChange={setOpen}
      value={draft ?? value}
      onValueChange={(text, details) => {
        if (details.reason === "item-press") commit(text);
        else setDraft(text);
      }}
      disabled={disabled}
    >
      <InputGroup className={cx("w-full", className)}>
        <Autocomplete.Input
          id={id}
          ref={input}
          data-slot="input-group-control"
          className="h-7 min-w-0 flex-1 rounded-none border-0 bg-transparent px-2 py-0.5 text-xs/relaxed outline-none placeholder:text-muted-foreground focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
          required={required}
          autoComplete="off"
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => draft !== null && commit(draft)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft !== null) commit(draft);
          }}
          {...aria}
          aria-invalid={aria["aria-invalid"] ?? (invalid || undefined)}
        />
        <Autocomplete.Trigger
          render={<InputGroupButton size="icon-xs" aria-label="Show times" tabIndex={-1} />}
        >
          <ClockIcon aria-hidden="true" />
        </Autocomplete.Trigger>
      </InputGroup>
      <Autocomplete.Portal container={container}>
        <Autocomplete.Positioner {...POPUP_POSITION} align="start">
          <Autocomplete.Popup
            ref={popup}
            className="popup popup-list z-50 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none"
          >
            <Autocomplete.List>
              {(time: string) => (
                <Autocomplete.Item
                  key={time}
                  value={time}
                  className="option tabular relative flex cursor-default items-center rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                  data-time={time}
                >
                  <span className="option-label">{time}</span>
                  {time === value && (
                    <span className="option-check">
                      <CheckIcon aria-hidden="true" />
                    </span>
                  )}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
