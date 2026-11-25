import type { MouseEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { usePanel } from "./panelContext.ts";

/** A link out of the panel. Asks first when leaving would lose unsaved changes. */
export function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  const { leave } = usePanel();
  const navigate = useNavigate();
  const onClick = (ev: MouseEvent) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    leave(() => void navigate(to));
  };
  return (
    <Link to={to} onClick={onClick}>
      {children}
    </Link>
  );
}
