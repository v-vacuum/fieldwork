import type { ComponentProps } from "react";
import { Button } from "../../ui/controls.tsx";

/** A button that shows work in progress. It stays focusable meanwhile, so keyboard focus isn't lost. */
export function ActionButton({ pending, onClick, children, ...props }: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button
      {...props}
      aria-disabled={pending || undefined}
      onClick={(ev) => {
        if (pending) ev.preventDefault();
        else onClick?.(ev);
      }}
    >
      {pending && <span className="panel-spinner" aria-hidden="true" />}
      {children}
    </Button>
  );
}
