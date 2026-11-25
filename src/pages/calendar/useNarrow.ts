import { useSyncExternalStore } from "react";

/** Below this a seven-column grid can't hold event names; keep in step with calendar.css. */
const NARROW = "(max-width: 760px)";

const subscribe = (onChange: () => void) => {
  const media = matchMedia(NARROW);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

export const useNarrow = () => useSyncExternalStore(subscribe, () => matchMedia(NARROW).matches);
