import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button } from "./controls.tsx";

/**
 * Native modal <dialog>: focus trapping, Escape and inert background come from the browser.
 * "side" opens as a full-height sheet on the right, "center" as a form modal.
 */
export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  placement = "center",
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  placement?: "center" | "side";
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      data-placement={placement}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="dialog-inner">
          <div className="dialog-head">
            <div className="page-header-text">
              <h2 id={titleId}>{title}</h2>
              {subtitle && <span className="muted">{subtitle}</span>}
            </div>
            <Button variant="ghost" onClick={onClose} aria-label="Close">
              Close
            </Button>
          </div>
          <div className="dialog-body">{children}</div>
          {footer && <div className="dialog-foot">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
