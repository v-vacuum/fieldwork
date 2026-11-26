import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { Select as BaseSelect } from "@base-ui/react/select";
import type { ReactElement, ReactNode } from "react";
import {
  Select as ShadcnSelect,
  SelectItem as ShadcnSelectItem,
  SelectTrigger as ShadcnSelectTrigger,
} from "../components/ui/select.tsx";
import { cx } from "./cx.ts";
import { CheckIcon, SearchIcon, SelectIcon } from "./icons.tsx";
import { POPUP_POSITION, usePortalContainer } from "./portal.tsx";
import type { Tone } from "./tones.ts";

export type OptionValue = string | number;

export type Option<V extends OptionValue = string> = {
  value: V;
  label: string;
  /** Quieter text after the label, like a city or a count. Also searchable. */
  detail?: string;
  /** Adds a coloured dot, for values shown as pills elsewhere. */
  tone?: Tone;
  icon?: ReactNode;
  disabled?: boolean;
  /** Stays at the end of the list under a divider and is never filtered out, like "New store". */
  pinned?: boolean;
};

/** Wiring a <Field> render function passes to its control. */
export type FieldControlProps = { id?: string; "aria-invalid"?: true; "aria-describedby"?: string };

type SharedProps<V extends OptionValue> = FieldControlProps & {
  options: readonly Option<V>[];
  placeholder?: string;
  /** Names the control when it isn't inside a <Field>. */
  "aria-label"?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

type SingleProps<V extends OptionValue> = SharedProps<V> & { value: V | null; onChange: (value: V) => void };
type MultiProps<V extends OptionValue> = SharedProps<V> & { value: readonly V[]; onChange: (value: V[]) => void };

/** Past this many options, multi-selects gain a search box. */
const SEARCH_THRESHOLD = 8;

const pinnedLast = <V extends OptionValue>(options: readonly Option<V>[]) => [...options.filter((o) => !o.pinned), ...options.filter((o) => o.pinned)];

function OptionContent<V extends OptionValue>({ option }: { option: Option<V> }) {
  return (
    <>
      {option.tone && <span className="dot" data-tone={option.tone} aria-hidden="true" />}
      {option.icon}
      <span className="option-label">{option.label}</span>
      {option.detail && <span className="option-detail">{option.detail}</span>}
    </>
  );
}

function TriggerValue({ text, placeholder }: { text: string | null; placeholder: string }) {
  return (
    <span className="select-value flex min-w-0 flex-1 items-center text-left" data-slot="select-value" data-placeholder={text == null || undefined}>
      {text ?? placeholder}
    </span>
  );
}

/** "Confirmed, Declined" for a couple of picks, "3 selected" beyond that. */
export function summarize(labels: string[]) {
  if (labels.length === 0) return null;
  return labels.length <= 2 ? labels.join(", ") : `${labels.length} selected`;
}

function SelectPopup<V extends OptionValue>({ options }: { options: readonly Option<V>[] }) {
  const container = usePortalContainer();
  const firstPinned = options.find((o) => o.pinned);
  return (
    <BaseSelect.Portal container={container}>
      <BaseSelect.Positioner {...POPUP_POSITION} align="start" alignItemWithTrigger={false}>
        <BaseSelect.Popup className="popup popup-list relative isolate z-50 max-h-(--available-height) min-w-36 origin-(--transform-origin) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
          <BaseSelect.List>
            {options.map((o) => (
              <ShadcnSelectItem
                key={o.value}
                value={o.value}
                label={o.label}
                disabled={o.disabled}
                className="option"
                data-divided={(o === firstPinned && options.length > 1) || undefined}
              >
                <span className="option-content flex min-w-0 flex-1 items-center gap-2">
                  <OptionContent option={o} />
                </span>
              </ShadcnSelectItem>
            ))}
          </BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  );
}

/** One choice from a short list. Use Combobox when people will want to search. */
export function Select<V extends OptionValue>({
  id,
  options,
  value,
  onChange,
  placeholder = "Select…",
  name,
  required,
  disabled,
  className,
  ...aria
}: SingleProps<V>) {
  const ordered = pinnedLast(options);
  return (
    <div className="select-root">
      <ShadcnSelect<V>
        id={id}
        modal={false}
        name={name}
        required={required}
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          if (next != null) onChange(next);
        }}
      >
        <ShadcnSelectTrigger className={cx("control select-trigger w-full", className)} {...aria}>
          <TriggerValue text={options.find((o) => o.value === value)?.label ?? null} placeholder={placeholder} />
        </ShadcnSelectTrigger>
        <SelectPopup options={ordered} />
      </ShadcnSelect>
    </div>
  );
}

/** Any number of choices. Long lists get a search box. */
export function MultiSelect<V extends OptionValue>(props: MultiProps<V>) {
  return props.options.length > SEARCH_THRESHOLD ? <SearchableMultiSelect {...props} /> : <ShortMultiSelect {...props} />;
}

function selectedText<V extends OptionValue>(options: readonly Option<V>[], value: readonly V[]) {
  return summarize(options.filter((o) => value.includes(o.value)).map((o) => o.label));
}

function ShortMultiSelect<V extends OptionValue>({
  id,
  options,
  value,
  onChange,
  placeholder = "Any",
  name,
  required,
  disabled,
  className,
  ...aria
}: MultiProps<V>) {
  return (
    <div className="select-root">
      <ShadcnSelect<V, true>
        id={id}
        modal={false}
        multiple
        name={name}
        required={required}
        disabled={disabled}
        value={[...value]}
        onValueChange={(next) => onChange(next)}
      >
        <ShadcnSelectTrigger className={cx("control select-trigger w-full", className)} {...aria}>
          <TriggerValue text={selectedText(options, value)} placeholder={placeholder} />
        </ShadcnSelectTrigger>
        <SelectPopup options={pinnedLast(options)} />
      </ShadcnSelect>
    </div>
  );
}

function useOptionFilter<V extends OptionValue>() {
  const { contains } = BaseCombobox.useFilter({ sensitivity: "base" });
  return (option: Option<V>, query: string) => Boolean(option.pinned) || contains(`${option.label} ${option.detail ?? ""}`, query);
}

/** Rows for any Combobox.Root: the searchable popups below and the inline list in filter menus. */
function ComboboxList<V extends OptionValue>({ firstPinned }: { firstPinned?: Option<V> }) {
  return (
    <>
      <BaseCombobox.Empty className="popup-empty">No matches</BaseCombobox.Empty>
      <BaseCombobox.List className="combobox-list">
        {(o: Option<V>) => (
          <BaseCombobox.Item
            key={o.value}
            value={o}
            disabled={o.disabled}
            className="option relative flex w-full cursor-default items-center gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
            data-divided={o === firstPinned || undefined}
          >
            <span className="option-content flex min-w-0 flex-1 items-center gap-2">
              <OptionContent option={o} />
            </span>
            <BaseCombobox.ItemIndicator className="option-check">
              <CheckIcon aria-hidden="true" />
            </BaseCombobox.ItemIndicator>
          </BaseCombobox.Item>
        )}
      </BaseCombobox.List>
    </>
  );
}

function ComboboxSearch({ label }: { label: string }) {
  return (
    <div className="popup-search flex h-9 items-center gap-2 border-b px-2">
      <SearchIcon aria-hidden="true" />
      <BaseCombobox.Input className="popup-search-input h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" placeholder={label} aria-label={label} />
    </div>
  );
}

function ComboboxPopup<V extends OptionValue>({
  searchLabel,
  firstPinned,
  align = "start",
  className,
}: {
  searchLabel: string;
  firstPinned?: Option<V>;
  align?: "start" | "end";
  className?: string;
}) {
  const container = usePortalContainer();
  return (
    <BaseCombobox.Portal container={container}>
      <BaseCombobox.Positioner {...POPUP_POSITION} align={align}>
        <BaseCombobox.Popup
          className={cx(
            "popup popup-combobox z-50 min-w-48 origin-(--transform-origin) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          aria-label={searchLabel}
        >
          <ComboboxSearch label={searchLabel} />
          <ComboboxList firstPinned={firstPinned} />
        </BaseCombobox.Popup>
      </BaseCombobox.Positioner>
    </BaseCombobox.Portal>
  );
}

/** Picking from a multi-select keeps what was typed, so several matches can be picked in a row. */
const keepFilterOnPick = (_text: string, details: BaseCombobox.Root.ChangeEventDetails) => {
  if (details.isItemPress) details.cancel();
};

const sameOption = <V extends OptionValue>(a: Option<V>, b: Option<V>) => a.value === b.value;
const optionLabel = <V extends OptionValue>(o: Option<V>) => o.label;
const optionValue = <V extends OptionValue>(o: Option<V>) => String(o.value);

/** One choice from a long list, found by typing. */
export function Combobox<V extends OptionValue>({
  id,
  options,
  value,
  onChange,
  placeholder = "Select…",
  searchLabel = "Search",
  name,
  required,
  disabled,
  className,
  ...aria
}: SingleProps<V> & { searchLabel?: string }) {
  const filter = useOptionFilter<V>();
  const ordered = pinnedLast(options);
  const selected = ordered.find((o) => o.value === value) ?? null;
  return (
    <div className="select-root">
      <BaseCombobox.Root<Option<V>>
        items={ordered}
        filter={filter}
        value={selected}
        onValueChange={(next) => {
          if (next) onChange(next.value);
        }}
        isItemEqualToValue={sameOption}
        itemToStringLabel={optionLabel}
        itemToStringValue={optionValue}
        autoHighlight
        name={name}
        required={required}
        disabled={disabled}
      >
        <BaseCombobox.Trigger id={id} className={cx("control select-trigger", className)} {...aria}>
          <TriggerValue text={selected?.label ?? null} placeholder={placeholder} />
          <SelectIcon aria-hidden="true" />
        </BaseCombobox.Trigger>
        <ComboboxPopup searchLabel={searchLabel} firstPinned={ordered.find((o) => o.pinned)} />
      </BaseCombobox.Root>
    </div>
  );
}

/** A Combobox opened from a button of your own, for jumping between things rather than filling in a field. */
export function ComboboxButton<V extends OptionValue>({
  trigger,
  options,
  value,
  onChange,
  searchLabel,
  align,
  popupClassName,
}: {
  /** Must render a button. */
  trigger: ReactElement;
  options: readonly Option<V>[];
  value: V | null;
  onChange: (value: V) => void;
  searchLabel: string;
  align?: "start" | "end";
  popupClassName?: string;
}) {
  const filter = useOptionFilter<V>();
  const ordered = pinnedLast(options);
  return (
    <BaseCombobox.Root<Option<V>>
      items={ordered}
      filter={filter}
      value={ordered.find((o) => o.value === value) ?? null}
      onValueChange={(next) => {
        if (next) onChange(next.value);
      }}
      isItemEqualToValue={sameOption}
      itemToStringLabel={optionLabel}
      itemToStringValue={optionValue}
      autoHighlight
    >
      <BaseCombobox.Trigger render={trigger} />
      <ComboboxPopup searchLabel={searchLabel} firstPinned={ordered.find((o) => o.pinned)} align={align} className={popupClassName} />
    </BaseCombobox.Root>
  );
}

function SearchableMultiSelect<V extends OptionValue>({
  id,
  options,
  value,
  onChange,
  placeholder = "Any",
  name,
  required,
  disabled,
  className,
  ...aria
}: MultiProps<V>) {
  const filter = useOptionFilter<V>();
  const ordered = pinnedLast(options);
  return (
    <div className="select-root">
      <BaseCombobox.Root<Option<V>, true>
        items={ordered}
        filter={filter}
        multiple
        onInputValueChange={keepFilterOnPick}
        value={ordered.filter((o) => value.includes(o.value))}
        onValueChange={(next) => onChange(next.map((o) => o.value))}
        isItemEqualToValue={sameOption}
        itemToStringLabel={optionLabel}
        itemToStringValue={optionValue}
        name={name}
        required={required}
        disabled={disabled}
      >
        <BaseCombobox.Trigger id={id} className={cx("control select-trigger", className)} {...aria}>
          <TriggerValue text={selectedText(options, value)} placeholder={placeholder} />
          <SelectIcon aria-hidden="true" />
        </BaseCombobox.Trigger>
        <ComboboxPopup searchLabel="Search" firstPinned={ordered.find((o) => o.pinned)} />
      </BaseCombobox.Root>
    </div>
  );
}

type OptionListProps<V extends OptionValue> = { label: string; options: readonly Option<V>[]; value: readonly V[]; onChange: (value: V[]) => void };

/** A checklist without its own popup, for filter menus and other panels. Long lists get a search box. */
export function MultiOptionList<V extends OptionValue>(props: OptionListProps<V>) {
  return props.options.length > SEARCH_THRESHOLD ? <SearchableOptionList {...props} /> : <ShortOptionList {...props} />;
}

function ShortOptionList<V extends OptionValue>({ label, options, value, onChange }: OptionListProps<V>) {
  return (
    <div role="group" aria-label={label} className="option-list">
      {options.map((o) => (
        <label key={o.value} className="option" data-disabled={o.disabled || undefined}>
          <input
            type="checkbox"
            className="sr-only"
            disabled={o.disabled}
            checked={value.includes(o.value)}
            onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
          />
          <span className="option-content">
            <OptionContent option={o} />
          </span>
          {value.includes(o.value) && (
            <span className="option-check">
              <CheckIcon aria-hidden="true" />
            </span>
          )}
        </label>
      ))}
    </div>
  );
}

function SearchableOptionList<V extends OptionValue>({ label, options, value, onChange }: OptionListProps<V>) {
  const filter = useOptionFilter<V>();
  return (
    <BaseCombobox.Root<Option<V>, true>
      inline
      open
      items={options}
      filter={filter}
      multiple
      onInputValueChange={keepFilterOnPick}
      value={options.filter((o) => value.includes(o.value))}
      onValueChange={(next) => onChange(next.map((o) => o.value))}
      isItemEqualToValue={sameOption}
      itemToStringLabel={optionLabel}
    >
      <ComboboxSearch label={`Search ${label.toLowerCase()}`} />
      <ComboboxList<V> />
    </BaseCombobox.Root>
  );
}

/** Like MultiOptionList, for one choice. Picking the current choice again clears it. */
export function SingleOptionList<V extends OptionValue>({
  value,
  onChange,
  ...list
}: Omit<OptionListProps<V>, "value" | "onChange"> & { value: V | null; onChange: (value: V | null) => void }) {
  return <MultiOptionList {...list} value={value == null ? [] : [value]} onChange={(next) => onChange(next.at(-1) ?? null)} />;
}
