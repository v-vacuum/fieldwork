import { useState } from "react";
import type { StaffSummary } from "../../shared/api.ts";
import { api, useAction, useApi } from "../api.ts";
import { useEventHref } from "../components.tsx";
import { day, money, timeRange } from "../format.ts";
import { Button, Field, FormError, Input } from "../ui/controls.tsx";
import { Badge, type Column, LoadError, Loading, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { type FilterDef, useFilters } from "../ui/filters.ts";
import { PlusIcon } from "../ui/icons.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";
import { ATTENTION_TONE } from "../ui/tones.ts";

type Upcoming = StaffSummary["upcoming"][number] & { staff_name: string };

const isDoubleBooked = (s: StaffSummary) => s.upcoming.some((u) => u.conflicts.length > 0);

const shiftFilters = (shifts: Upcoming[]): FilterDef<Upcoming>[] => [
  {
    kind: "multi",
    key: "staff",
    label: "Staff",
    options: [...new Map(shifts.map((u) => [u.staff_id, u.staff_name]))].map(([value, label]) => ({ value, label })),
    get: (u) => u.staff_id,
  },
  { kind: "date", key: "date", label: "Date", params: ["from", "to"], get: (u) => u.date },
  {
    kind: "multi",
    key: "campaign",
    label: "Campaign",
    options: [...new Map(shifts.map((u) => [u.campaign_id, u.campaign_name]))].map(([value, label]) => ({ value, label })),
    get: (u) => u.campaign_id,
  },
  {
    kind: "single",
    key: "conflict",
    label: "Conflicts",
    options: [{ value: "yes", label: "Double-booked", tone: ATTENTION_TONE.double_booked }],
    get: (u) => (u.conflicts.length > 0 ? "yes" : "no"),
  },
];

export function StaffPage() {
  const q = useApi<StaffSummary[]>("/staff");
  const [editing, setEditing] = useState<StaffSummary | "new" | null>(null);
  const eventHref = useEventHref();
  const shifts: Upcoming[] = (q.data ?? [])
    .flatMap((s) => s.upcoming.map((u) => ({ ...u, staff_name: s.name })))
    .sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
  const filters = useFilters(shiftFilters(shifts), (u) => `${u.staff_name} ${u.location_name} ${u.campaign_name}`);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const shownShifts = filters.apply(shifts);

  const columns: Column<StaffSummary>[] = [
    { key: "name", header: "Name", primary: true, cell: (s) => s.name, secondary: (s) => s.email },
    { key: "rate", header: "Hourly rate", numeric: true, cell: (s) => money(s.hourly_rate) },
    { key: "upcoming", header: "Upcoming shifts", numeric: true, cell: (s) => s.upcoming.length },
    {
      key: "conflicts",
      header: "Conflicts",
      cell: (s) => isDoubleBooked(s) && <Badge tone={ATTENTION_TONE.double_booked}>Double-booked</Badge>,
    },
  ];

  const shiftColumns: Column<Upcoming>[] = [
    { key: "date", header: "Date", cell: (u) => <span className="nowrap">{day(u.date)}</span>, secondary: (u) => <span className="nowrap tabular">{timeRange(u.start_time, u.end_time)}</span> },
    { key: "staff", header: "Staff", cell: (u) => u.staff_name },
    { key: "where", header: "Event", primary: true, cell: (u) => u.location_name, secondary: (u) => u.campaign_name },
    { key: "hours", header: "Hours", numeric: true, cell: (u) => u.scheduled_hours },
    {
      key: "conflict",
      header: "Conflict",
      cell: (u) => u.conflicts.length > 0 && <Badge tone={ATTENTION_TONE.double_booked}>Overlaps {u.conflicts.join("; ")}</Badge>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff"
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden="true" />
            Add staff
          </Button>
        }
      />
      <Section title="Team">
        <Table columns={columns} rows={q.data} rowKey={(s) => s.id} onRowClick={setEditing} caption="Staff" empty="Add your brand ambassadors and their hourly rates." />
      </Section>
      <Section title="Upcoming shifts">
        <FilterBar filters={filters} searchLabel="Search shifts" count={`${shownShifts.length} shift${shownShifts.length === 1 ? "" : "s"}`} />
        <Table
          columns={shiftColumns}
          rows={shownShifts}
          rowKey={(u) => u.id}
          rowHref={(u) => eventHref(u.event_id)}
          caption="Upcoming shifts"
          empty={shifts.length === 0 ? "No upcoming shifts." : "No shifts match."}
        />
      </Section>
      {editing && <StaffDialog staff={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function StaffDialog({ staff, onClose }: { staff?: StaffSummary; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: staff?.name ?? "", email: staff?.email ?? "", hourly_rate: staff?.hourly_rate.toString() ?? "" });
  const save = useAction(() => {
    const body = { ...form, hourly_rate: Number(form.hourly_rate || 0) };
    return staff ? api(`/staff/${staff.id}`, { method: "PATCH", body }) : api("/staff", { body });
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={staff ? "Edit staff" : "Add staff"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="staff-form"
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, {
            onSuccess: () => {
              toast("Staff saved.");
              onClose();
            },
          });
        }}
      >
        <Field label="Name">{(p) => <Input {...p} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
        <Field label="Email">{(p) => <Input {...p} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
        <Field label="Hourly rate (CAD)" hint="Changing a rate updates labour cost on every event this person is on">
          {(p) => (
            <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" required value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} />
          )}
        </Field>
      </form>
      <FormError error={save.error} />
    </Dialog>
  );
}
