import { useMemo, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "react-router";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const readAddress = () => window.location.search;

/**
 * Search params that are never stale. The router applies navigations in a transition, so for a
 * moment after a change its params (and the argument of its functional updates) are the old ones;
 * a second change in that window would undo the first. The address bar changes immediately, so
 * both reads and updates go by it.
 */
export function useLiveSearchParams() {
  // Subscribes to router navigations; the address itself has no change event for them.
  const [, setRouted] = useSearchParams();
  const search = useSyncExternalStore(subscribe, readAddress);
  const params = useMemo(() => new URLSearchParams(search), [search]);

  const update = (change: (params: URLSearchParams) => void, options?: { replace?: boolean }) => {
    const next = new URLSearchParams(readAddress());
    change(next);
    setRouted(next, options);
    // Rendered now, so a second change handled in the same task builds on this one.
    flushSync(() => {
      for (const notify of listeners) notify();
    });
  };

  return [params, update] as const;
}
