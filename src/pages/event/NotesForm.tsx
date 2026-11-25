import type { FormEvent } from "react";
import type { EventDetail } from "../../../shared/api.ts";
import { api, useAction } from "../../api.ts";
import { FormError, Textarea } from "../../ui/controls.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { useDraft } from "./forms.ts";

export function NotesForm({ event: e }: { event: EventDetail }) {
  const toast = useToast();
  const { draft, set, markSaved } = useDraft({ notes: e.notes });
  const save = useAction((form: typeof draft) => api(`/events/${e.id}`, { method: "PATCH", body: form }));
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (save.isPending) return;
    const submitted = draft;
    save.mutate(submitted, {
      onSuccess: () => {
        markSaved(submitted);
        toast("Notes saved.");
      },
    });
  };
  return (
    <form className="stack" onSubmit={submit}>
      <Textarea aria-label="Notes" value={draft.notes} onChange={(ev) => set({ notes: ev.target.value })} />
      <FormError error={save.error} />
      <div>
        <ActionButton type="submit" pending={save.isPending}>
          Save notes
        </ActionButton>
      </div>
    </form>
  );
}
