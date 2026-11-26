import { type ReactNode, useRef, useState } from "react";
import { Button } from "../components/ui/button.tsx";
import {
  Dialog as ShadcnDialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../components/ui/dialog.tsx";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../components/ui/sheet.tsx";
import { CloseIcon } from "./icons.tsx";
import { PortalProvider } from "./portal.tsx";

const OPEN_POPUP = ".popup[data-open]";

/** A centered form dialog or a full-height sheet on the right. */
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
  const [popup, setPopup] = useState<HTMLDivElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const requestClose = () => {
    if (beforeClose?.() ?? true) onClose();
  };

  const onOpenChange = (next: boolean, details: { cancel: () => void }) => {
    if (next) return;
    if (popup?.querySelector(OPEN_POPUP) || !(beforeClose?.() ?? true)) {
      details.cancel();
      return;
    }
    onClose();
  };

  const frame = (
    <PortalProvider value={popup}>
      <div className="dialog-inner flex min-h-0 flex-1 flex-col">
        <div className="dialog-head flex items-start justify-between gap-4 border-b px-4 py-4">
          {header ? (
            <div className="dialog-header min-w-0 flex-1">
              {placement === "side" ? (
                <SheetTitle ref={heading} tabIndex={-1} className="sr-only">
                  {title}
                </SheetTitle>
              ) : (
                <DialogTitle ref={heading} tabIndex={-1} className="sr-only">
                  {title}
                </DialogTitle>
              )}
              {header}
            </div>
          ) : (
            <div className="page-header-text min-w-0 flex-1 space-y-1">
              {placement === "side" ? (
                <SheetTitle ref={heading} tabIndex={-1}>
                  {title}
                </SheetTitle>
              ) : (
                <DialogTitle ref={heading} tabIndex={-1}>
                  {title}
                </DialogTitle>
              )}
              {subtitle &&
                (placement === "side" ? (
                  <SheetDescription className="muted">{subtitle}</SheetDescription>
                ) : (
                  <DialogDescription className="muted">{subtitle}</DialogDescription>
                ))}
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="dialog-close -mr-2 -mt-1 shrink-0"
            aria-label="Close"
            title="Close"
            onClick={requestClose}
          >
            <CloseIcon aria-hidden="true" />
          </Button>
        </div>
        <div className="dialog-body min-h-0 flex-1 overflow-y-auto px-4 py-5">{children}</div>
        {footer && <div className="dialog-foot flex justify-end gap-2 border-t px-4 py-3">{footer}</div>}
      </div>
    </PortalProvider>
  );

  if (placement === "side") {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          ref={setPopup}
          side="right"
          showCloseButton={false}
          initialFocus={heading}
          className="dialog gap-0 p-0 sm:max-w-[var(--sheet)]"
          data-placement="side"
        >
          {frame}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <ShadcnDialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={setPopup}
        showCloseButton={false}
        initialFocus={heading}
        className="dialog max-h-[calc(100dvh-4rem)] gap-0 overflow-hidden p-0 sm:max-w-xl"
        data-placement="center"
      >
        {frame}
      </DialogContent>
    </ShadcnDialog>
  );
}
