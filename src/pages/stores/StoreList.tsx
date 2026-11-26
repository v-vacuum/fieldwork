import { useEffect, useRef } from "react";
import type { LocationListItem } from "../../../shared/api.ts";
import { day } from "../../format.ts";
import { AlertIcon } from "./icons.tsx";

export function StoreList({
  stores,
  activeId,
  selectedId,
  onActive,
  onSelect,
}: {
  stores: LocationListItem[];
  activeId: number | null;
  selectedId: number | null;
  onActive: (id: number | null) => void;
  onSelect: (id: number, byKeyboard: boolean) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>(`[data-store="${selectedId}"]`);
    const scroll = list.current?.closest(".stores-list-scroll");
    if (row && scroll instanceof HTMLElement) scroll.scrollTop = row.offsetTop;
  }, [selectedId]);

  return (
    <ul ref={list} className="store-list" aria-label="Stores">
      {stores.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            className="store-row"
            data-store={s.id}
            data-active={s.id === activeId}
            aria-pressed={s.id === selectedId}
            onMouseEnter={() => onActive(s.id)}
            onMouseLeave={() => onActive(null)}
            onFocus={() => onActive(s.id)}
            onBlur={() => onActive(null)}
            onClick={(e) => onSelect(s.id, e.detail === 0)}
          >
            <span className="store-row-text">
              <span className="bold">{s.name}</span>
              <span className="small muted">{[s.address, s.city].filter(Boolean).join(", ") || "No address"}</span>
              {!s.contact_email && <NoEmailTag />}
            </span>
            <span className="store-row-next small tabular">
              {s.next_event ? (
                <>
                  <span className="sr-only">Next event </span>
                  {day(s.next_event.date)}
                </>
              ) : (
                <span className="muted">None upcoming</span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export const NoEmailTag = () => (
  <span className="store-flag small">
    <AlertIcon />
    No contact email
  </span>
);
