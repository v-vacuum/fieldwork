import type { EventDetail } from "../../../shared/api.ts";
import type { EventStatus } from "../../../shared/domain.ts";
import { api, useAction } from "../../api.ts";
import { Button, FormError } from "../../ui/controls.tsx";
import { Dialog } from "../../ui/Dialog.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";

/** Statuses the store has been told about and would expect to hear a cancellation for. */
const STORE_EXPECTS_IT: readonly EventStatus[] = ["requested", "confirmed"];

function cancellationNotice(e: EventDetail) {
  const { contact_name, contact_email } = e.location;
  if (!STORE_EXPECTS_IT.includes(e.status)) return "No email will be sent.";
  if (!contact_email) return "No email will be sent, because this store has no contact email.";
  return `A cancellation email will be sent to ${contact_name ? `${contact_name} (${contact_email})` : contact_email}.`;
}

export function CancelDialog({ event: e, open, onClose }: { event: EventDetail; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const cancel = useAction(() => api(`/events/${e.id}/cancel`, { method: "POST" }));
  const close = () => {
    cancel.reset();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Cancel this event?"
      footer={
        <>
          <Button onClick={close}>Keep event</Button>
          <ActionButton
            className="panel-danger"
            pending={cancel.isPending}
            onClick={() =>
              cancel.mutate(undefined, {
                onSuccess: () => {
                  toast("Event cancelled.");
                  close();
                },
              })
            }
          >
            Cancel event
          </ActionButton>
        </>
      }
    >
      <p>{cancellationNotice(e)}</p>
      <FormError error={cancel.error} />
    </Dialog>
  );
}

export function DiscardDialog({ open, onKeep, onDiscard }: { open: boolean; onKeep: () => void; onDiscard: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onKeep}
      title="Discard unsaved changes?"
      footer={
        <>
          <Button onClick={onKeep}>Keep editing</Button>
          <Button className="panel-danger" onClick={onDiscard}>
            Discard
          </Button>
        </>
      }
    >
      <p>Changes to this event haven’t been saved.</p>
    </Dialog>
  );
}
