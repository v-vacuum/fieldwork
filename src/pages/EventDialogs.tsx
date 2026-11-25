import Papa from "papaparse";
import { type ChangeEvent, useState } from "react";
import type { CampaignDetail, CampaignSummary, CsvEventRow, Location } from "../../shared/api.ts";
import { api, useAction, useApi } from "../api.ts";
import { day, money, shortDay } from "../format.ts";
import { Button, Checkbox, Field, FormError, Input } from "../ui/controls.tsx";
import { type Column, Table } from "../ui/data.tsx";
import { DatePicker } from "../ui/DatePicker.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { DownloadIcon, PlusIcon } from "../ui/icons.tsx";
import { Combobox } from "../ui/Select.tsx";
import { TimePicker } from "../ui/TimePicker.tsx";
import { useToast } from "../ui/Toast.tsx";

const NEW_LOCATION = "new";

export type LocationDraft = Omit<Location, "id">;
export const blankLocation: LocationDraft = {
  name: "",
  address: "",
  city: "",
  contact_name: "",
  contact_email: "",
  contact_phone: "",
};

export function LocationFields({ value, onChange }: { value: LocationDraft; onChange: (v: LocationDraft) => void }) {
  const set = (k: keyof LocationDraft) => (e: ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="form-grid">
      <Field label="Store name">{(p) => <Input {...p} required value={value.name} onChange={set("name")} />}</Field>
      <Field label="Address">{(p) => <Input {...p} value={value.address} onChange={set("address")} autoComplete="street-address" />}</Field>
      <Field label="City">{(p) => <Input {...p} value={value.city} onChange={set("city")} />}</Field>
      <Field label="Contact name">{(p) => <Input {...p} value={value.contact_name} onChange={set("contact_name")} />}</Field>
      <Field label="Contact email" hint="Booking requests go here">
        {(p) => <Input {...p} type="email" value={value.contact_email} onChange={set("contact_email")} />}
      </Field>
      <Field label="Contact phone (optional)">
        {(p) => <Input {...p} type="tel" value={value.contact_phone} onChange={set("contact_phone")} />}
      </Field>
    </div>
  );
}

type EventCampaign = Pick<CampaignSummary, "id" | "name" | "client_name" | "start_date" | "end_date">;

/** Pass the campaign the event belongs to, or several to pick from. */
type CampaignChoice =
  | { campaign: EventCampaign; campaigns?: never; preselected?: never }
  | { campaign?: never; campaigns: readonly EventCampaign[]; preselected?: number };

/** Form state starts fresh on mount: remount with a new key to prefill a different slot. */
export function AddEventDialog({
  open,
  onClose,
  slot,
  campaign,
  campaigns = [],
  preselected,
}: { open: boolean; onClose: () => void; slot?: { date: string; start_time?: string; end_time?: string } } & CampaignChoice) {
  const locations = useApi<Location[]>("/locations");
  const toast = useToast();
  const [locationId, setLocationId] = useState("");
  const [draft, setDraft] = useState(blankLocation);
  const [campaignId, setCampaignId] = useState(campaign?.id ?? preselected ?? null);
  const chosen = campaign ?? campaigns.find((c) => c.id === campaignId);
  const [form, setForm] = useState({ date: campaign?.start_date ?? "", start_time: "11:00", end_time: "16:00", cost_budget: "", ...slot });
  const outsideCampaign = chosen && form.date !== "" && (form.date < chosen.start_date || form.date > chosen.end_date);

  const add = useAction(async () => {
    let lid = Number(locationId);
    if (locationId === NEW_LOCATION) lid = (await api<Location>("/locations", { body: draft })).id;
    return api(`/campaigns/${campaignId}/events`, {
      body: { ...form, location_id: lid, cost_budget: Number(form.cost_budget || 0) },
    });
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add event"
      subtitle={campaign?.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="add-event" variant="primary" disabled={add.isPending}>
            Add event
          </Button>
        </>
      }
    >
      <form
        id="add-event"
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(undefined, {
            onSuccess: () => {
              toast("Event added as unscheduled.");
              setLocationId("");
              setDraft(blankLocation);
              onClose();
            },
          });
        }}
      >
        {!campaign && (
          <Field label="Campaign">
            {(p) => (
              <Combobox
                {...p}
                required
                placeholder="Pick a campaign"
                searchLabel="Search campaigns"
                options={campaigns.map((c) => ({ value: c.id, label: c.name, detail: c.client_name }))}
                value={campaignId}
                onChange={setCampaignId}
              />
            )}
          </Field>
        )}
        <Field label="Store">
          {(p) => (
            <Combobox
              {...p}
              required
              placeholder="Pick a store"
              searchLabel="Search stores"
              options={[
                ...(locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name, detail: l.city })),
                { value: NEW_LOCATION, label: "New store", icon: <PlusIcon aria-hidden="true" />, pinned: true },
              ]}
              value={locationId || null}
              onChange={setLocationId}
            />
          )}
        </Field>
        {locationId === NEW_LOCATION && (
          <div className="box">
            <LocationFields value={draft} onChange={setDraft} />
          </div>
        )}
        <div className="form-grid">
          <Field label="Date" hint={outsideCampaign ? `Campaign runs ${shortDay(chosen.start_date)} – ${shortDay(chosen.end_date)}` : undefined}>
            {(p) => <DatePicker {...p} required value={form.date} onChange={(date) => setForm({ ...form, date })} />}
          </Field>
          <Field label="Start time">
            {(p) => <TimePicker {...p} required value={form.start_time} onChange={(start_time) => setForm({ ...form, start_time })} />}
          </Field>
          <Field label="End time">
            {(p) => <TimePicker {...p} required value={form.end_time} onChange={(end_time) => setForm({ ...form, end_time })} />}
          </Field>
          <Field label="Cost budget (CAD)">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={form.cost_budget}
                onChange={(e) => setForm({ ...form, cost_budget: e.target.value })}
              />
            )}
          </Field>
        </div>
      </form>
      <FormError error={add.error} />
    </Dialog>
  );
}

const HEADER_ALIASES: Record<string, keyof CsvEventRow> = {
  date: "date",
  start_time: "start_time",
  start: "start_time",
  end_time: "end_time",
  end: "end_time",
  location_name: "location_name",
  location: "location_name",
  address: "address",
  city: "city",
  contact_name: "contact_name",
  contact_email: "contact_email",
  cost_budget: "cost_budget",
  budget: "cost_budget",
};

const normalizeHeader = (h: string) => HEADER_ALIASES[h.trim().toLowerCase().replace(/[\s-]+/g, "_")] ?? h;

/** Accepts 9:00 or 09:00:00 and returns HH:MM. */
const normalizeTime = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : t.trim();
};

const PREVIEW_ROWS = 5;

export function ImportDialog({ open, onClose, campaign }: { open: boolean; onClose: () => void; campaign: CampaignDetail }) {
  const toast = useToast();
  const [rows, setRows] = useState<CsvEventRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [split, setSplit] = useState(true);
  const upload = useAction(() =>
    api<{ imported: number; existingLocations: number; newLocations: number; updatedContacts: number }>(`/campaigns/${campaign.id}/import`, { body: { rows, split_budget: split } }),
  );

  const reset = () => {
    setRows([]);
    setParseError(null);
    upload.reset();
  };

  const onFile = (file: File | undefined) => {
    reset();
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: normalizeHeader,
      complete: (res) => {
        const missing = (["date", "start_time", "end_time", "location_name"] as const).filter((k) => !res.meta.fields?.includes(k));
        if (missing.length > 0) {
          setParseError(`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
          return;
        }
        setRows(
          res.data.map((r) => ({
            date: (r.date ?? "").trim(),
            start_time: normalizeTime(r.start_time ?? ""),
            end_time: normalizeTime(r.end_time ?? ""),
            location_name: r.location_name ?? "",
            address: r.address ?? "",
            city: r.city ?? "",
            contact_name: r.contact_name ?? "",
            contact_email: r.contact_email ?? "",
            cost_budget: Number((r.cost_budget ?? "0").replace(/[$,\s]/g, "") || 0),
          })),
        );
        const bad = res.data.findIndex((r) => {
          const budget = Number((r.cost_budget ?? "0").replace(/[$,\s]/g, "") || 0);
          return !Number.isFinite(budget) || budget < 0 || !/^\d{4}-\d{2}-\d{2}$/.test((r.date ?? "").trim());
        });
        if (bad >= 0) {
          setRows([]);
          setParseError(`Row ${bad + 2}: dates must be YYYY-MM-DD and cost budget a number of zero or more.`);
        }
      },
      error: (err) => setParseError(err.message),
    });
  };

  const columns: Column<CsvEventRow>[] = [
    { key: "date", header: "Date", cell: (r) => (/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? day(r.date) : r.date) },
    { key: "time", header: "Time", cell: (r) => `${r.start_time}–${r.end_time}` },
    { key: "location", header: "Store", cell: (r) => r.location_name },
    { key: "city", header: "City", cell: (r) => r.city },
    { key: "budget", header: "Budget", numeric: true, cell: (r) => money(r.cost_budget) },
  ];

  return (
    <Dialog
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Import events from CSV"
      subtitle={campaign.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {campaign.events.length === 0 ? "Skip for now" : "Cancel"}
          </Button>
          <Button
            variant="primary"
            disabled={rows.length === 0 || upload.isPending}
            onClick={() =>
              upload.mutate(undefined, {
                onSuccess: (r) => {
                  toast(
                    `Imported ${r.imported} events: ${r.existingLocations} existing and ${r.newLocations} new stores` +
                      (r.updatedContacts > 0 ? `, ${r.updatedContacts} contacts updated from the file.` : "."),
                  );
                  reset();
                  onClose();
                },
              })
            }
          >
            {upload.isPending ? "Importing…" : rows.length > 0 ? `Import ${rows.length} events` : "Import"}
          </Button>
        </>
      }
    >
      <Field
        label="CSV file"
        hint="A row matching an existing store by name, address and city reuses it and replaces its contact details."
      >
        {(p) => <Input {...p} type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />}
      </Field>
      <div>
        <a className="button" href="/events-template.csv" download>
          <DownloadIcon aria-hidden="true" />
          Download template
        </a>
      </div>
      {parseError && <p className="field-error" role="alert">{parseError}</p>}
      {rows.length > 0 && (
        <div className="stack-sm">
          <p>
            <span className="bold">{rows.length} events</span> ready to import as unscheduled.
            {rows.length > PREVIEW_ROWS && ` Showing the first ${PREVIEW_ROWS}.`}
          </p>
          <Table columns={columns} rows={rows.slice(0, PREVIEW_ROWS)} rowKey={(r) => rows.indexOf(r)} />
          <Checkbox
            label={`Split the campaign cost budget (${money(campaign.cost_budget)}) evenly across all events`}
            checked={split}
            onChange={(e) => setSplit(e.target.checked)}
          />
        </div>
      )}
      <FormError error={upload.error} />
    </Dialog>
  );
}
