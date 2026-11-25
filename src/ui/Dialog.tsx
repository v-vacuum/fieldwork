import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "./controls.tsx";
import { CloseIcon } from "./icons.tsx";
import { PortalProvider } from "./portal.tsx";

const OPEN_POPUP = ".popup[data-open]";

/**
 * Native modal <dialog>: focus trapping, Escape and inert background come from the browser.
 * "side" opens as a full-height sheet on the right, "center" as a form modal.
 */
export function Dialog({
  open,
  onClose,
  beforeClose,
  title,
  subtitle,
  header,
  placement = "center",
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Runs when someone tries to close the dialog. Return false to keep it open, say to ask about unsaved changes. */
  beforeClose?: () => boolean;
  /** Names the dialog. Shown as its heading unless `header` replaces it. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** Replaces the visible title and subtitle. The title still names the dialog for screen readers. */
  header?: ReactNode;
  placement?: "center" | "side";
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [el, setEl] = useState<HTMLDialogElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // Starting on the heading announces the dialog and leaves the close button one Tab away.
      heading.current?.focus();
    }
    if (!open && el.open) el.close();
  }, [el, open]);

  // Closing before it leaves the page lets the browser put focus back where it was.
  useLayoutEffect(() => () => el?.close(), [el]);

  const mayClose = () => beforeClose?.() ?? true;
  const requestClose = () => {
    if (mayClose()) onClose();
  };

  // Escape closes an open popup first. Preventing the default stops the browser from also closing the dialog.
  const onKeyDownCapture = (e: KeyboardEvent) => {
    if (e.key === "Escape" && (el?.querySelector(OPEN_POPUP) || !mayClose())) e.preventDefault();
  };

  // Pressing the backdrop with a popup open only dismisses that popup. It's checked on press, before the popup closes.
  const [pressedBackdrop, setPressedBackdrop] = useState(false);

  return (
    <dialog
      ref={setEl}
      className="dialog"
      data-placement={placement}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDownCapture={onKeyDownCapture}
      onCancel={(e) => {
        if (e.target === el && !mayClose()) e.preventDefault();
      }}
      onPointerDownCapture={(e) => setPressedBackdrop(e.target === el && !el?.querySelector(OPEN_POPUP))}
      onClick={(e) => {
        if (e.target === el && pressedBackdrop) requestClose();
      }}
    >
      {open && (
        <PortalProvider value={el}>
          <div className="dialog-inner">
            <div className="dialog-head">
              {header ? (
                <div className="dialog-header">
                  <h2 ref={heading} id={titleId} tabIndex={-1} className="sr-only">
                    {title}
                  </h2>
                  {header}
                </div>
              ) : (
                <div className="page-header-text">
                  <h2 ref={heading} id={titleId} tabIndex={-1}>
                    {title}
                  </h2>
                  {subtitle && <span className="muted">{subtitle}</span>}
                </div>
              )}
              <IconButton label="Close" className="dialog-close" onClick={requestClose}>
                <CloseIcon aria-hidden="true" />
              </IconButton>
            </div>
            <div className="dialog-body">{children}</div>
            {footer && <div className="dialog-foot">{footer}</div>}
          </div>
        </PortalProvider>
      )}
    </dialog>
  );
}
