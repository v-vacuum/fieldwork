import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { EventDetail } from "../../../shared/api.ts";
import { useApi } from "../../api.ts";
import { LoadError, Loading } from "../../ui/data.tsx";
import { Dialog } from "../../ui/Dialog.tsx";
import { useLiveSearchParams } from "../../ui/searchParams.ts";
import { StoreDialog } from "../stores/StoreDialog.tsx";
import { CancelDialog, DiscardDialog } from "./dialogs.tsx";
import { EventBody } from "./EventBody.tsx";
import { EventHeader } from "./EventHeader.tsx";
import { PanelProvider } from "./panelContext.ts";
import "./panel.css";

export function EventPanel() {
  const [params, updateParams] = useLiveSearchParams();
  const eventId = params.get("event");
  const q = useApi<EventDetail>(eventId ? `/events/${eventId}` : null);
  // Forms are seeded from the data once, so each opening waits for a fresh fetch.
  const [opened, setOpened] = useState({ id: eventId, at: 0 });
  const [cancelling, setCancelling] = useState(false);
  const [addingEmail, setAddingEmail] = useState(false);
  const [leaving, setLeaving] = useState<{ go: () => void; returnTo: Element | null } | null>(null);
  if (opened.id !== eventId) {
    setOpened({ id: eventId, at: Date.now() });
    setCancelling(false);
    setAddingEmail(false);
    setLeaving(null);
  }
  const { refetch } = q;
  useEffect(() => {
    if (eventId) void refetch();
  }, [eventId, refetch]);
  const e = q.data && q.dataUpdatedAt >= opened.at ? q.data : undefined;

  const dirtyForms = useRef(new Set<string>());

  const setDirty = useCallback((form: string, dirty: boolean) => {
    if (dirty) dirtyForms.current.add(form);
    else dirtyForms.current.delete(form);
  }, []);

  /** False when there are unsaved changes, after asking what to do with them. */
  const mayLeave = useCallback((go: () => void) => {
    const focused = document.activeElement;
    // Some fields commit when they lose focus. Doing that first means their edits are counted.
    if (focused instanceof HTMLInputElement) flushSync(() => focused.blur());
    if (dirtyForms.current.size === 0) return true;
    setLeaving({ go, returnTo: focused });
    return false;
  }, []);

  const actions = useMemo(
    () => ({
      setDirty,
      leave: (go: () => void) => {
        if (mayLeave(go)) go();
      },
      askToCancel: () => setCancelling(true),
      addContactEmail: () => setAddingEmail(true),
    }),
    [setDirty, mayLeave],
  );

  useEffect(() => {
    const warn = (ev: BeforeUnloadEvent) => {
      if (dirtyForms.current.size > 0) ev.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // Closing the dialog reports back once more when it's already closed, which mustn't add a history entry.
  const close = () => {
    if (eventId != null) updateParams((next) => next.delete("event"));
  };

  return (
    <PanelProvider value={actions}>
      <Dialog
        open={eventId != null}
        onClose={close}
        beforeClose={() => mayLeave(close)}
        placement="side"
        title={e ? e.location_name : "Event"}
        header={
          e ? (
            <EventHeader event={e} />
          ) : (
            <span className="panel-store" aria-hidden="true">
              Event
            </span>
          )
        }
      >
        {!e && !q.error && <Loading />}
        {!e && q.error && <LoadError error={q.error} />}
        {e && <EventBody key={`${e.id}-${opened.at}`} event={e} />}
      </Dialog>
      {e && <CancelDialog key={e.id} event={e} open={cancelling} onClose={() => setCancelling(false)} />}
      {e && addingEmail && <StoreDialog store={e.location} focusEmail onClose={() => setAddingEmail(false)} />}
      <DiscardDialog
        open={leaving != null}
        onKeep={() => {
          setLeaving(null);
          if (leaving?.returnTo instanceof HTMLElement) leaving.returnTo.focus();
        }}
        onDiscard={() => {
          setLeaving(null);
          leaving?.go();
        }}
      />
    </PanelProvider>
  );
}
