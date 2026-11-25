import { type FormEvent, useRef, useState } from "react";
import type { AppConfig, EventDetail } from "../../../shared/api.ts";
import { parseMeetUrl } from "../../../shared/meet.ts";
import { api, useAction, useApi } from "../../api.ts";
import { Button, Field, FormError, IconButton, Input } from "../../ui/controls.tsx";
import { CalendarIcon, CalendarPlusIcon, CloseIcon, DownloadIcon, DuplicateIcon, ExternalLinkIcon, VideoIcon } from "../../ui/icons.tsx";
import { Menu, type MenuItem } from "../../ui/Popover.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { ActionButton } from "./ActionButton.tsx";
import { googleCalendarUrl, icsUrl, outlookCalendarUrl } from "./calendarLinks.ts";
import { useDraft } from "./forms.ts";
import { addWithMeet } from "./googleCalendar.ts";

const saveMeet = (eventId: number, meet_url: string | null) => api(`/events/${eventId}`, { method: "PATCH", body: { meet_url } });

export function CalendarActions({ event: e, showCalendar }: { event: EventDetail; showCalendar: boolean }) {
  const toast = useToast();
  const config = useApi<AppConfig>("/config");
  const clientId = config.data?.google_client_id ?? null;
  const [pasting, setPasting] = useState(false);
  // Saving, cancelling and removing all take away the control that had focus.
  const box = useRef<HTMLDivElement>(null);
  const donePasting = () => {
    setPasting(false);
    box.current?.focus();
  };

  // The event's own values are captured, so switching events mid-way can't save a link to the wrong one.
  const addToGoogle = useAction(async ({ client, event }: { client: string; event: EventDetail }) => {
    const link = await addWithMeet(client, event.id, event.calendar);
    await saveMeet(event.id, link);
  });
  // A ref, because a second click can land before the pending state renders.
  const adding = useRef(false);
  const startGoogle = () => {
    if (adding.current || !clientId) return;
    adding.current = true;
    addToGoogle.mutate(
      { client: clientId, event: e },
      {
        onSuccess: () => toast("Added to your Google Calendar with a Meet link."),
        onSettled: () => {
          adding.current = false;
        },
      },
    );
  };
  const removeMeet = useAction(() => saveMeet(e.id, null));

  const items: MenuItem[] = [
    { kind: "external", label: "Google Calendar", icon: <CalendarIcon aria-hidden="true" />, href: googleCalendarUrl(e.calendar) },
  ];
  if (clientId && !e.meet_url) {
    items.push({ kind: "action", label: "Google Calendar with Meet link", icon: <VideoIcon aria-hidden="true" />, disabled: addToGoogle.isPending, onSelect: startGoogle });
  }
  items.push(
    { kind: "external", label: "Outlook.com", icon: <ExternalLinkIcon aria-hidden="true" />, href: outlookCalendarUrl(e.calendar) },
    { kind: "external", label: "Download .ics", icon: <DownloadIcon aria-hidden="true" />, href: icsUrl(e.id), download: true },
  );

  return (
    <div ref={box} className="panel-calendar" role="group" aria-label="Calendar and meeting" tabIndex={-1}>
      {!pasting && (
        <div className="row">
          {showCalendar && (
            <Menu
              align="start"
              trigger={
                <Button aria-busy={addToGoogle.isPending || undefined}>
                  {addToGoogle.isPending ? <span className="panel-spinner" aria-hidden="true" /> : <CalendarPlusIcon aria-hidden="true" />}
                  {addToGoogle.isPending ? "Adding to Google Calendar" : "Add to calendar"}
                </Button>
              }
              items={items}
            />
          )}
          {e.meet_url ? (
            <span className="panel-meet">
              <a className="button" href={e.meet_url} target="_blank" rel="noopener noreferrer">
                <VideoIcon aria-hidden="true" />
                Join Meet
              </a>
              <CopyLink url={e.meet_url} />
              <IconButton
                label="Remove Meet link"
                disabled={removeMeet.isPending}
                onClick={() =>
                  removeMeet.mutate(undefined, {
                    onSuccess: () => {
                      toast("Meet link removed.");
                      box.current?.focus();
                    },
                  })
                }
              >
                <CloseIcon aria-hidden="true" />
              </IconButton>
            </span>
          ) : (
            !addToGoogle.isPending && (
              <Button variant="ghost" onClick={() => setPasting(true)}>
                <VideoIcon aria-hidden="true" />
                Paste a Meet link
              </Button>
            )
          )}
        </div>
      )}
      {pasting && <MeetForm event={e} onDone={donePasting} />}
      <FormError error={removeMeet.error} />
      {addToGoogle.error && !addToGoogle.isPending && !e.meet_url && (
        <div className="row">
          <FormError error={addToGoogle.error} />
          <Button onClick={startGoogle}>Try again</Button>
        </div>
      )}
    </div>
  );
}

function CopyLink({ url }: { url: string }) {
  const toast = useToast();
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => toast("Meet link copied."),
      () => toast("Couldn’t copy the link. Open it and copy it from the address bar."),
    );
  return (
    <IconButton label="Copy Meet link" onClick={() => void copy()}>
      <DuplicateIcon aria-hidden="true" />
    </IconButton>
  );
}

const HAS_SCHEME = /^[a-z]+:/i;

function MeetForm({ event: e, onDone }: { event: EventDetail; onDone: () => void }) {
  const toast = useToast();
  const { draft, set } = useDraft({ link: "" });
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const save = useAction((url: string) => saveMeet(e.id, url));
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (save.isPending) return;
    const text = draft.link.trim();
    const url = parseMeetUrl(HAS_SCHEME.test(text) ? text : `https://${text}`);
    if (!url) {
      setError("Enter a link like meet.google.com/abc-defg-hij");
      input.current?.focus();
      return;
    }
    save.mutate(url, {
      onSuccess: () => {
        toast("Meet link saved.");
        onDone();
      },
    });
  };
  return (
    <form className="panel-meet-form" noValidate onSubmit={submit}>
      <Field label="Meet link" error={error}>
        {(p) => (
          <Input
            {...p}
            ref={input}
            type="url"
            autoFocus
            autoComplete="off"
            placeholder="meet.google.com/abc-defg-hij"
            value={draft.link}
            onChange={(ev) => {
              set({ link: ev.target.value });
              setError(null);
            }}
          />
        )}
      </Field>
      <FormError error={save.error} />
      <div className="row">
        <ActionButton type="submit" pending={save.isPending}>
          Save link
        </ActionButton>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
