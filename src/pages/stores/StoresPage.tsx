import { useDeferredValue, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router";
import type { LocationListItem } from "../../../shared/api.ts";
import { useApi } from "../../api.ts";
import { Button } from "../../ui/controls.tsx";
import { Empty, LoadError, Loading } from "../../ui/data.tsx";
import { PageHeader } from "../../ui/layout.tsx";
import { SearchIcon } from "./icons.tsx";
import { MapSlot, StoresMap } from "./MapSlot.tsx";
import { PinShape } from "./Pin.tsx";
import { placeOf } from "./places.ts";
import { StoreCard } from "./StoreCard.tsx";
import { StoreDialog } from "./StoreDialog.tsx";
import { StoreList } from "./StoreList.tsx";
import "./stores.css";

const FILTERS = ["upcoming", "no_email", "unpinned"] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_LABEL: Record<Filter, string> = {
  upcoming: "Upcoming event",
  no_email: "No contact email",
  unpinned: "Not on the map",
};

const MATCHES: Record<Filter, (s: LocationListItem) => boolean> = {
  upcoming: (s) => s.upcoming_count > 0,
  no_email: (s) => !s.contact_email,
  unpinned: (s) => !placeOf(s),
};

const VIEWS = ["list", "map"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { list: "List", map: "Map" };

/** Below this the list and map can't share a row; keep in step with stores.css. */
const NARROW = "(max-width: 960px)";

function useNarrow() {
  return useSyncExternalStore(
    (onChange) => {
      const media = matchMedia(NARROW);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => matchMedia(NARROW).matches,
  );
}

const matchesSearch = (s: LocationListItem, words: string[]) => {
  const text = [s.name, s.address, s.city, s.contact_name, s.contact_email].join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
};

const PARAM = { search: "q", filter: "show", store: "store" } as const;
const PARAM_KEYS = ["search", "filter", "store"] as const;

export function StoresPage() {
  const q = useApi<LocationListItem[]>("/locations");
  const [adding, setAdding] = useState(false);
  if (q.error) return <LoadError error={q.error} />;
  return (
    <>
      <PageHeader
        title="Stores"
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            Add store
          </Button>
        }
      />
      {q.isPending ? (
        <Loading />
      ) : q.data.length === 0 ? (
        <Empty>No stores yet. Add one, or import events and their stores appear here.</Empty>
      ) : (
        <StoreBrowser all={q.data} />
      )}
      {adding && <StoreDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function StoreBrowser({ all }: { all: LocationListItem[] }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get(PARAM.search) ?? "");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [view, setView] = useState<View>("list");
  const [editing, setEditing] = useState<LocationListItem | null>(null);
  const [focusCard, setFocusCard] = useState(false);
  const narrow = useNarrow();
  const card = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement>(null);

  const filter = FILTERS.find((f) => f === params.get(PARAM.filter)) ?? null;
  const change = (changes: Partial<Record<keyof typeof PARAM, string | null>>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of PARAM_KEYS) {
          const value = changes[key];
          if (value) next.set(PARAM[key], value);
          else if (value !== undefined) next.delete(PARAM[key]);
        }
        return next;
      },
      { replace: true },
    );
  // Narrowing the list starts a new look, so the open card closes.
  const searchFor = (text: string) => {
    setSearch(text);
    change({ search: text, store: null });
  };

  const words = useDeferredValue(search).toLowerCase().split(/\s+/).filter(Boolean);
  const stores = all.filter((s) => (!filter || MATCHES[filter](s)) && matchesSearch(s, words));
  const selected = stores.find((s) => s.id === Number(params.get(PARAM.store))) ?? null;
  const pinned = stores.flatMap((s) => {
    const place = placeOf(s);
    return place ? [{ ...s, place }] : [];
  });
  const unpinned = stores.length - pinned.length;

  const select = (id: number, byKeyboard: boolean) => {
    opener.current = byKeyboard ? (document.activeElement as HTMLElement) : null;
    setFocusCard(byKeyboard);
    change({ store: String(id) });
  };
  const close = () => {
    change({ store: null });
    opener.current?.focus();
    opener.current = null;
  };

  const showList = !narrow || view === "list";
  const showMap = !narrow || view === "map";

  return (
    <div className="stores">
      <div className="stores-bar">
        <label className="stores-search">
          <span className="sr-only">Search stores</span>
          <SearchIcon />
          <input
            className="control"
            type="search"
            placeholder="Search stores"
            value={search}
            onChange={(e) => searchFor(e.target.value)}
          />
        </label>
        {narrow && (
          <div className="stores-view" role="group" aria-label="View">
            {VIEWS.map((v) => (
              <button key={v} type="button" className="store-chip" aria-pressed={view === v} onClick={() => setView(v)}>
                {VIEW_LABEL[v]}
              </button>
            ))}
          </div>
        )}
        <div className="row stores-filters" role="group" aria-label="Show only">
          {FILTERS.map((f) => {
            const count = all.filter(MATCHES[f]).length;
            if (count === 0 && filter !== f) return null;
            return (
              <button
                key={f}
                type="button"
                className="store-chip"
                aria-pressed={filter === f}
                onClick={() => change({ filter: filter === f ? null : f, store: null })}
              >
                {FILTER_LABEL[f]} <span className="tabular">{count}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="sr-only" role="status">
        {stores.length} of {all.length} stores
      </p>
      <div className="stores-split">
        {showList && (
          <div className="stores-list-pane">
            <div className="stores-list-scroll">
              {stores.length === 0 ? (
                <div className="store-none">
                  <p className="muted">No stores match.</p>
                  <Button
                    onClick={() => {
                      setSearch("");
                      change({ search: null, filter: null });
                    }}
                  >
                    Clear search
                  </Button>
                </div>
              ) : (
                <StoreList stores={stores} activeId={activeId} selectedId={selected?.id ?? null} onActive={setActiveId} onSelect={select} />
              )}
            </div>
          </div>
        )}
        {showMap && (
          <div className="stores-map-pane">
            <MapSlot>
              <StoresMap
                stores={pinned}
                activeId={activeId}
                selectedId={selected?.id ?? null}
                onActive={setActiveId}
                onSelect={select}
                onClear={close}
                card={() => card.current}
              />
              <Legend approximate={pinned.some((s) => s.place.approximate)} unpinned={unpinned} />
            </MapSlot>
          </div>
        )}
        {selected && <StoreCard key={selected.id} ref={card} store={selected} autoFocus={focusCard} onClose={close} onEdit={() => setEditing(selected)} />}
      </div>
      {editing && <StoreDialog store={editing} focusEmail onClose={() => setEditing(null)} />}
    </div>
  );
}

function Legend({ approximate, unpinned }: { approximate: boolean; unpinned: number }) {
  return (
    <ul className="map-legend small">
      <li>
        <PinShape filled approximate={false} /> Upcoming event
      </li>
      <li>
        <PinShape filled={false} approximate={false} /> None upcoming
      </li>
      {approximate && (
        <li>
          <PinShape filled={false} approximate /> Approximate
        </li>
      )}
      {unpinned > 0 && <li className="muted">{unpinned} not on the map</li>}
    </ul>
  );
}
