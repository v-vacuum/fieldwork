import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type DateRange, type DateRangePreset, isIsoDate } from "../../shared/dates.ts";
import { describeRange } from "./DatePicker.tsx";
import { describeNumberRange, type NumberRange, type NumberUnit } from "./RangeSlider.tsx";
import { useLiveSearchParams } from "./searchParams.ts";
import type { Option, OptionValue } from "./Select.tsx";

type FilterBase = {
  /** The search param, and the filter's identity. */
  key: string;
  label: string;
};

/** What a row holds for a choice filter: one value, several, or none. */
type Choice = OptionValue | null | undefined;

export type FilterDef<T> =
  | (FilterBase & { kind: "multi"; options: readonly Option<OptionValue>[]; get: (row: T) => Choice | readonly Choice[] })
  | (FilterBase & { kind: "single"; options: readonly Option<OptionValue>[]; get: (row: T) => Choice | readonly Choice[] })
  | (FilterBase & {
      kind: "date";
      /** A date, or a span that matches when it overlaps the chosen range. */
      get: (row: T) => string | { from: string; to: string } | null | undefined;
      min?: string;
      max?: string;
      presets?: readonly DateRangePreset[];
      /** Search params for the two ends. Defaults to `${key}_from` and `${key}_to`. */
      params?: readonly [from: string, to: string];
    })
  | (FilterBase & {
      kind: "number";
      get: (row: T) => number | null | undefined;
      min: number;
      max: number;
      step?: number;
      unit?: NumberUnit;
    });

export type FilterValue =
  | { kind: "multi"; values: string[] }
  | { kind: "single"; value: string }
  | ({ kind: "date" } & DateRange)
  | ({ kind: "number" } & NumberRange);

/** Only filters that are set have an entry. */
export type FilterValues = Readonly<Record<string, FilterValue>>;

const LIST_SEPARATOR = ",";
const SEARCH_PARAM = "q";

function paramNames<T>(def: FilterDef<T>): string[] {
  switch (def.kind) {
    case "multi":
    case "single":
      return [def.key];
    case "date":
      return [...(def.params ?? [`${def.key}_from`, `${def.key}_to`])];
    case "number":
      return [`${def.key}_min`, `${def.key}_max`];
    default: {
      const exhaustive: never = def;
      return exhaustive;
    }
  }
}

const readDate = (text: string | null) => (text && isIsoDate(text) ? text : null);
const readNumber = (text: string | null) => (text != null && text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null);

function readFilter<T>(def: FilterDef<T>, params: URLSearchParams): FilterValue | null {
  const [first, second] = paramNames(def);
  switch (def.kind) {
    case "multi": {
      const values = (params.get(first) ?? "").split(LIST_SEPARATOR).filter(Boolean);
      return values.length > 0 ? { kind: "multi", values } : null;
    }
    case "single": {
      const value = params.get(first);
      return value ? { kind: "single", value } : null;
    }
    case "date": {
      const from = readDate(params.get(first));
      const to = readDate(params.get(second));
      return from || to ? { kind: "date", from, to } : null;
    }
    case "number": {
      const min = readNumber(params.get(first));
      const max = readNumber(params.get(second));
      return min != null || max != null ? { kind: "number", min, max } : null;
    }
    default: {
      const exhaustive: never = def;
      return exhaustive;
    }
  }
}

function writeFilter<T>(def: FilterDef<T>, value: FilterValue | null, params: URLSearchParams) {
  const names = paramNames(def);
  for (const n of names) params.delete(n);
  if (!value) return;
  const put = (name: string, v: string | number | null) => {
    if (v != null && v !== "") params.set(name, String(v));
  };
  switch (value.kind) {
    case "multi":
      put(names[0], value.values.join(LIST_SEPARATOR));
      break;
    case "single":
      put(names[0], value.value);
      break;
    case "date":
      put(names[0], value.from);
      put(names[1], value.to);
      break;
    case "number":
      put(names[0], value.min);
      put(names[1], value.max);
      break;
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

export function readFilters<T>(defs: readonly FilterDef<T>[], params: URLSearchParams): FilterValues {
  const out: Record<string, FilterValue> = {};
  for (const def of defs) {
    const value = readFilter(def, params);
    if (value) out[def.key] = value;
  }
  return out;
}

function choices(value: Choice | readonly Choice[]): string[] {
  const list: readonly Choice[] = Array.isArray(value) ? value : [value as Choice];
  return list.filter((v) => v != null).map(String);
}

function matches<T>(row: T, def: FilterDef<T>, value: FilterValue): boolean {
  if (def.kind === "multi" && value.kind === "multi") return choices(def.get(row)).some((v) => value.values.includes(v));
  if (def.kind === "single" && value.kind === "single") return choices(def.get(row)).includes(value.value);
  if (def.kind === "date" && value.kind === "date") {
    const got = def.get(row);
    if (!got) return false;
    const span = typeof got === "string" ? { from: got, to: got } : got;
    return (!value.from || span.to >= value.from) && (!value.to || span.from <= value.to);
  }
  if (def.kind === "number" && value.kind === "number") {
    const got = def.get(row);
    return got != null && (value.min == null || got >= value.min) && (value.max == null || got <= value.max);
  }
  return true;
}

const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** Keeps rows that match every set filter and contain every word of the search, ignoring case and accents. */
export function filterRows<T>(
  rows: readonly T[],
  { defs, values, search = "", searchText }: { defs: readonly FilterDef<T>[]; values: FilterValues; search?: string; searchText?: (row: T) => string },
): T[] {
  const words = normalize(search).split(/\s+/).filter(Boolean);
  const active = defs.flatMap((def) => (values[def.key] ? [{ def, value: values[def.key] }] : []));
  return rows.filter((row) => {
    if (!active.every(({ def, value }) => matches(row, def, value))) return false;
    if (words.length === 0 || !searchText) return true;
    const text = normalize(searchText(row));
    return words.every((w) => text.includes(w));
  });
}

/** A set filter in words, like "Confirmed, Declined" or "$100 – $500". */
export function describeFilter<T>(def: FilterDef<T>, value: FilterValue): string {
  const labelOf = (v: string) =>
    (def.kind === "multi" || def.kind === "single" ? def.options.find((o) => String(o.value) === v)?.label : undefined) ?? v;
  switch (value.kind) {
    case "multi": {
      const labels = value.values.map(labelOf);
      return labels.length <= 2 ? labels.join(", ") : `${labels[0]} +${labels.length - 1}`;
    }
    case "single":
      return labelOf(value.value);
    case "date":
      return describeRange(value, def.kind === "date" ? def.presets : undefined) ?? "";
    case "number":
      return describeNumberRange(value, def.kind === "number" ? def.unit : undefined) ?? "";
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

export type Filters<T> = {
  defs: readonly FilterDef<T>[];
  values: FilterValues;
  /** Filters currently set, in definition order. */
  active: readonly FilterDef<T>[];
  search: string;
  /** False when the list has no text search. */
  searchable: boolean;
  set: (key: string, value: FilterValue | null) => void;
  setSearch: (text: string) => void;
  /** Removes every filter and the search. */
  clear: () => void;
  apply: (rows: readonly T[]) => T[];
};

const URL_DELAY_MS = 200;

/** Filter and search state for a list, kept in the URL so it's linkable and survives reloads. */
export function useFilters<T>(defs: readonly FilterDef<T>[], searchText?: (row: T) => string): Filters<T> {
  const [params, updateParams] = useLiveSearchParams();
  const urlSearch = params.get(SEARCH_PARAM) ?? "";
  const [search, setSearchState] = useState(urlSearch);
  const written = useRef(urlSearch);

  const update = (change: (next: URLSearchParams) => void) => updateParams(change, { replace: true });

  const writeSearch = useEffectEvent((text: string) => {
    written.current = text;
    update((next) => {
      if (text) next.set(SEARCH_PARAM, text);
      else next.delete(SEARCH_PARAM);
    });
  });

  // Back, forward and links change the URL from outside; typing changes it from here.
  useEffect(() => {
    if (urlSearch === written.current) return;
    written.current = urlSearch;
    setSearchState(urlSearch);
  }, [urlSearch]);

  // Browsers rate-limit history writes, so typing reaches the URL once it pauses.
  useEffect(() => {
    if (search === written.current) return;
    const timer = setTimeout(() => writeSearch(search), URL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const values = readFilters(defs, params);
  return {
    defs,
    values,
    active: defs.filter((d) => values[d.key]),
    search,
    searchable: searchText != null,
    set: (key, value) => {
      const def = defs.find((d) => d.key === key);
      if (def) update((next) => writeFilter(def, value, next));
    },
    setSearch: setSearchState,
    clear: () => {
      written.current = "";
      setSearchState("");
      update((next) => {
        for (const def of defs) writeFilter(def, null, next);
        next.delete(SEARCH_PARAM);
      });
    },
    apply: (rows) => filterRows(rows, { defs, values, search, searchText }),
  };
}
