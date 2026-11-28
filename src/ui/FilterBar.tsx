import { Popover } from "@base-ui/react/popover";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Badge } from "../components/ui/badge.tsx";
import { Button } from "../components/ui/button.tsx";
import { Tabs as ShadTabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs.tsx";
import type { DateRange } from "../../shared/dates.ts";
import { DateRangePanel } from "./DatePicker.tsx";
import { describeFilter, type FilterDef, type Filters, type FilterValue } from "./filters.ts";
import { CloseIcon, FilterIcon } from "./icons.tsx";
import { POPUP_POSITION, usePortalContainer } from "./portal.tsx";
import { type NumberRange, RangeSlider } from "./RangeSlider.tsx";
import { SearchInput } from "./SearchInput.tsx";
import { MultiOptionList, SingleOptionList } from "./Select.tsx";

/**
 * Search, one button holding every filter, and a removable tag per set filter. The bar's height
 * is fixed: tags that don't fit fold into "+N", so content below never moves.
 */
export function FilterBar<T>({
  filters,
  searchLabel = "Search",
  count,
  afterFilter,
  children,
}: {
  filters: Filters<T>;
  searchLabel?: string;
  /** What's showing, like "24 events". Announced when it changes. */
  count?: ReactNode;
  /** Optional compact control or hint placed directly beside the filter button. */
  afterFilter?: ReactNode;
  /** Controls at the end of the bar, like a view switch. */
  children?: ReactNode;
}) {
  const [menu, setMenu] = useState<{ open: boolean; key: string }>({ open: false, key: filters.defs[0]?.key ?? "" });
  const openAt = (key: string) => setMenu({ open: true, key });
  const anySet = filters.active.length > 0 || filters.search !== "";
  return (
    <div className="filter-bar no-print">
      {filters.searchable && <SearchInput className="filter-search" label={searchLabel} value={filters.search} onChange={filters.setSearch} />}
      {(filters.defs.length > 0 || afterFilter) && (
        <div className="filter-actions">
          {filters.defs.length > 0 && (
            <FilterMenu filters={filters} open={menu.open} current={menu.key} onOpenChange={(open) => setMenu((m) => ({ ...m, open }))} onCurrentChange={openAt} />
          )}
          {afterFilter}
        </div>
      )}
      <div className="filter-state">
        <FilterTags filters={filters} onOpen={openAt} />
        {anySet && (
          <Button variant="ghost" onClick={filters.clear}>
            Clear
          </Button>
        )}
        {count != null && (
          <span className="filter-count small muted tabular" role="status">
            {count}
          </span>
        )}
      </div>
      {children && <div className="filter-end">{children}</div>}
    </div>
  );
}

function FilterTags<T>({ filters, onOpen }: { filters: Filters<T>; onOpen: (key: string) => void }) {
  const list = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState({ hidden: 0, slack: 0 });
  const { active } = filters;

  // The list wraps inside a one-line-tall clip, so tags that don't fit sit on later lines, out of view.
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      const tags = [...el.children].filter((c) => c instanceof HTMLElement);
      const firstLine = tags[0]?.offsetTop ?? 0;
      const fit = tags.filter((t) => t.offsetTop === firstLine).length;
      for (const [i, tag] of tags.entries()) tag.inert = i >= fit;
      const last = tags[fit - 1];
      const hidden = tags.length - fit;
      const slack = last && hidden > 0 ? Math.floor(el.getBoundingClientRect().right - last.getBoundingClientRect().right) : 0;
      setOverflow((prev) => (prev.hidden === hidden && prev.slack === slack ? prev : { hidden, slack }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  });

  if (active.length === 0) return null;
  return (
    <>
      <ul className="filter-tags" ref={list} aria-label="Filters">
        {active.map((def) => {
          const text = describeFilter(def, filters.values[def.key]);
          return (
            <li key={def.key} className="tag">
              <button type="button" className="tag-label" onClick={() => onOpen(def.key)} title={`${def.label}: ${text}`}>
                <span className="muted">{def.label}</span> <span className="tag-value">{text}</span>
              </button>
              <button type="button" className="tag-remove" aria-label={`Remove ${def.label} filter`} onClick={() => filters.set(def.key, null)}>
                <CloseIcon aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {overflow.hidden > 0 && (
        <button
          type="button"
          className="tag tag-more"
          style={{ translate: -overflow.slack }}
          aria-label={`${overflow.hidden} more filters`}
          onClick={() => onOpen(active[active.length - overflow.hidden].key)}
        >
          +{overflow.hidden}
        </button>
      )}
    </>
  );
}

function FilterMenu<T>({
  filters,
  open,
  current,
  onOpenChange,
  onCurrentChange,
}: {
  filters: Filters<T>;
  open: boolean;
  current: string;
  onOpenChange: (open: boolean) => void;
  onCurrentChange: (key: string) => void;
}) {
  const container = usePortalContainer();
  const activeCount = filters.active.length;
  return (
    <Popover.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Popover.Trigger
        render={
          <Button
            variant="outline"
            className="filter-button"
            data-active={activeCount > 0 || undefined}
            aria-label={activeCount > 0 ? `Filters, ${activeCount} set` : "Filters"}
          >
            <FilterIcon aria-hidden="true" />
            {activeCount > 0 && <Badge className="filter-badge tabular">{activeCount}</Badge>}
          </Button>
        }
      />
      <Popover.Portal container={container}>
        <Popover.Positioner {...POPUP_POSITION} align="start">
          <Popover.Popup
            className="popup filter-menu z-50 rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none"
            aria-label="Filters"
          >
            <ShadTabs value={current} onValueChange={(key: string) => onCurrentChange(key)} orientation="vertical" className="filter-menu-body">
              <TabsList className="filter-menu-list" activateOnFocus>
                {filters.defs.map((def) => (
                  <TabsTrigger key={def.key} value={def.key} className="filter-menu-tab">
                    <span className="option-label">{def.label}</span>
                    {filters.values[def.key] && <span className="filter-menu-value">{describeFilter(def, filters.values[def.key])}</span>}
                  </TabsTrigger>
                ))}
              </TabsList>
              {filters.defs.map((def) => (
                <TabsContent key={def.key} value={def.key} className="filter-menu-panel" aria-label={def.label} tabIndex={-1}>
                  <FilterControl def={def} value={filters.values[def.key]} onChange={(next) => filters.set(def.key, next)} />
                </TabsContent>
              ))}
            </ShadTabs>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const dateValue = (range: DateRange): FilterValue | null => (range.from || range.to ? { kind: "date", ...range } : null);
const numberValue = (range: NumberRange): FilterValue | null => (range.min != null || range.max != null ? { kind: "number", ...range } : null);

function FilterControl<T>({ def, value, onChange }: { def: FilterDef<T>; value: FilterValue | undefined; onChange: (value: FilterValue | null) => void }) {
  switch (def.kind) {
    case "multi": {
      const chosen = value?.kind === "multi" ? value.values : [];
      const options = def.options.map((o) => ({ ...o, value: String(o.value) }));
      return (
        <MultiOptionList label={def.label} options={options} value={chosen} onChange={(values) => onChange(values.length > 0 ? { kind: "multi", values } : null)} />
      );
    }
    case "single": {
      const options = def.options.map((o) => ({ ...o, value: String(o.value) }));
      return (
        <SingleOptionList
          label={def.label}
          options={options}
          value={value?.kind === "single" ? value.value : null}
          onChange={(next) => onChange(next ? { kind: "single", value: next } : null)}
        />
      );
    }
    case "date":
      return (
        <DateRangePanel
          value={value?.kind === "date" ? { from: value.from, to: value.to } : { from: null, to: null }}
          onChange={(range) => onChange(dateValue(range))}
          presets={def.presets}
          min={def.min}
          max={def.max}
        />
      );
    case "number":
      return (
        <RangeSlider
          label={def.label}
          min={def.min}
          max={def.max}
          step={def.step}
          unit={def.unit}
          value={value?.kind === "number" ? { min: value.min, max: value.max } : { min: null, max: null }}
          onChange={(range) => onChange(numberValue(range))}
        />
      );
    default: {
      const exhaustive: never = def;
      return exhaustive;
    }
  }
}
