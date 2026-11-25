import { useState } from "react";
import { Link } from "react-router";
import type { CampaignDetail, Location } from "../../../shared/api.ts";
import { daysBetween } from "../../../shared/dates.ts";
import { isLive } from "../../../shared/domain.ts";
import { api, useAction, useApi } from "../../api.ts";
import { day, money, timeRange } from "../../format.ts";
import { Button, Field, FormError } from "../../ui/controls.tsx";
import { Badge } from "../../ui/data.tsx";
import { DatePicker } from "../../ui/DatePicker.tsx";
import { Dialog } from "../../ui/Dialog.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { WARNING_TONE } from "../../ui/tones.ts";
import { CampaignFields, campaignToForm, toPayload } from "../NewCampaignPage.tsx";
import { plural } from "./work.ts";

export function BookingDialog({ campaign, eventIds, onClose, onSent }: { campaign: CampaignDetail; eventIds: readonly number[]; onClose: () => void; onSent: () => void }) {
  const toast = useToast();
  const stores = useApi<Location[]>("/locations");
  const events = campaign.events.filter((e) => eventIds.includes(e.id));
  const unreachable = new Set((stores.data ?? []).filter((s) => !s.contact_email).map((s) => s.id));
  const targets = events.filter((e) => !unreachable.has(e.location_id));
  const send = useAction(() => api<{ sent: number }>(`/campaigns/${campaign.id}/booking-requests`, { body: { event_ids: targets.map((e) => e.id) } }));

  return (
    <Dialog
      open
      onClose={onClose}
      title="Send booking requests"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={targets.length === 0 || stores.isPending || send.isPending}
            onClick={() =>
              send.mutate(undefined, {
                onSuccess: (r) => {
                  toast(`Sent ${plural(r.sent, "booking request")}.`);
                  onSent();
                  onClose();
                },
              })
            }
          >
            {send.isPending ? "Sending…" : `Send ${plural(targets.length, "request")}`}
          </Button>
        </>
      }
    >
      <p>Each store contact gets an email with a calendar invite and buttons to confirm or decline.</p>
      <ul className="list camp-recipients" aria-label="Events">
        {events.map((e) => (
          <li key={e.id} className="camp-recipient">
            <span>{e.location_name}</span>
            {unreachable.has(e.location_id) && (
              <Link to={`/stores/${e.location_id}`}>
                <Badge tone={WARNING_TONE}>No contact email</Badge>
              </Link>
            )}
            <span className="small muted nowrap tabular">
              {day(e.date)}, {timeRange(e.start_time, e.end_time)}
            </span>
          </li>
        ))}
      </ul>
      <FormError error={stores.error ?? send.error} />
    </Dialog>
  );
}

export function SplitBudgetDialog({ campaign, onClose }: { campaign: CampaignDetail; onClose: () => void }) {
  const toast = useToast();
  const split = useAction(() => api(`/campaigns/${campaign.id}/split-budget`, { method: "POST" }));
  const count = campaign.events.filter((e) => isLive(e.status)).length;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Split budget evenly"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={count === 0 || split.isPending}
            onClick={() =>
              split.mutate(undefined, {
                onSuccess: () => {
                  toast("Budget split evenly.");
                  onClose();
                },
              })
            }
          >
            Split budget
          </Button>
        </>
      }
    >
      <p>
        {count === 0
          ? "Add events before splitting the budget."
          : `Replaces the budget of ${count === 1 ? "the one event" : `all ${count} events`} with ${money(campaign.cost_budget / count)} each.`}
      </p>
      <FormError error={split.error} />
    </Dialog>
  );
}

export function DuplicateDialog({ campaign, onClose, onDone }: { campaign: CampaignDetail; onClose: () => void; onDone: (id: number) => void }) {
  const [start, setStart] = useState(campaign.start_date);
  const duplicate = useAction(() => api<{ id: number }>(`/campaigns/${campaign.id}/duplicate`, { body: { start_date: start } }));
  const shift = start ? daysBetween(campaign.start_date, start) : 0;
  const events = plural(campaign.events.filter((e) => isLive(e.status)).length, "event");
  return (
    <Dialog
      open
      onClose={onClose}
      title="Duplicate campaign"
      subtitle={campaign.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!start || duplicate.isPending} onClick={() => duplicate.mutate(undefined, { onSuccess: (r) => onDone(r.id) })}>
            Duplicate campaign
          </Button>
        </>
      }
    >
      <p>Copies {events} and the inventory items into a new draft. Staff, costs and results stay behind.</p>
      <Field label="New start date" hint={shift === 0 ? "Events keep their dates" : `Events move ${plural(Math.abs(shift), "day")} ${shift > 0 ? "later" : "earlier"}`}>
        {(p) => <DatePicker {...p} required value={start} onChange={setStart} />}
      </Field>
      <FormError error={duplicate.error} />
    </Dialog>
  );
}

export function EditCampaignDialog({ campaign, onClose }: { campaign: CampaignDetail; onClose: () => void }) {
  const [values, setValues] = useState(() => campaignToForm(campaign));
  const toast = useToast();
  const save = useAction(() => api(`/campaigns/${campaign.id}`, { method: "PATCH", body: toPayload(values) }));
  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit campaign"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-campaign" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="edit-campaign"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, {
            onSuccess: () => {
              toast("Campaign saved.");
              onClose();
            },
          });
        }}
      >
        <CampaignFields values={values} onChange={setValues} allowNewClient={false} />
      </form>
      <FormError error={save.error} />
    </Dialog>
  );
}
