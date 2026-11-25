import { type ReactNode, type Ref, useId } from "react";
import { ChevronRightIcon } from "../../ui/icons.tsx";

/** A section that folds to one line. Folded content stays mounted, so half-filled forms survive. */
export function Disclosure({
  ref,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  ref?: Ref<HTMLElement>;
  title: string;
  /** What the section amounts to, readable without opening it. */
  summary?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section ref={ref} className="panel-section">
      <h3>
        <button type="button" className="panel-section-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <ChevronRightIcon aria-hidden="true" />
          <span>{title}</span>
          {summary != null && <span className="panel-section-summary">{summary}</span>}
        </button>
      </h3>
      <div id={id} className="panel-section-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
