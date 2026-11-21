import type { ReactNode } from "react";
import { IconButton } from "./controls.tsx";
import { CloseIcon } from "./icons.tsx";

/**
 * Actions for checked rows. Floats over the bottom of the page, so showing it never moves the
 * table. Renders nothing visible until something is selected.
 */
export function SelectionBar({ count, noun, onClear, children }: { count: number; noun: string; onClear: () => void; children: ReactNode }) {
  const things = `${noun}${count === 1 ? "" : "s"}`;
  return (
    <>
      <span className="sr-only" role="status">
        {count > 0 ? `${count} ${things} selected` : ""}
      </span>
      {count > 0 && (
        <div className="selection-bar no-print" role="region" aria-label="Selected rows">
          <span className="selection-count tabular">
            {count} <span className="selection-noun">{things} </span>selected
          </span>
          <div className="row">{children}</div>
          <IconButton label="Clear selection" onClick={onClear}>
            <CloseIcon aria-hidden="true" />
          </IconButton>
        </div>
      )}
    </>
  );
}
