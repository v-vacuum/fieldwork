import { useState } from "react";
import { Link } from "react-router";
import type { StaffSummary } from "../../shared/api.ts";
import { api, useAction, useApi } from "../api.ts";
import { day, money, timeRange } from "../format.ts";
import { Button, Field, FormError, Input } from "../ui/controls.tsx";
import { type Column, LoadError, Loading, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";

type Upcoming = StaffSummary["upcoming"][number] & { staff_name: string };

export function StaffPage() {
  const q = useApi<StaffSummary[]>("/staff");
  const [editing, setEditing] = useState<StaffSummary | "new" | null>(null);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;

  const columns: Column<StaffSummary>[] = [
    { key: "name", header: "Name", cell: (s) => <span className="bold">{s.name}</span> },
    { key: "email", header: "Email", cell: (s) => s.email || "—" },
    { key: "rate", header: "Hourly rate", numeric: true, cell: (s) => money(s.hourly_rate) },
    { key: "upcoming", header: "Upcoming shifts", numeric: true, cell: (s) => s.upcoming.length },
    {
      key: "conflicts",
      header: "Conflicts",
      cell: (s) => (s.upcoming.some((u) => u.conflicts.length > 0) ? <span className="bold">Double-booked</span> : "—"),
    },
    { key: "edit", header: <span className="sr-only">Edit</span>, cell: (s) => <Button variant="ghost" onClick={() => setEditing(s)}>Edit</Button> },
  ];

  const shifts: Upcoming[] = q.data
    .flatMap((s) => s.upcoming.map((u) => ({ ...u, staff_name: s.name })))
    .sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));

  const shiftColumns: Column<Upcoming>[] = [
    { key: "date", header: "Date", cell: (u) => day(u.date) },
    { key: "time", header: "Time", cell: (u) => timeRange(u.start_time, u.end_time) },
    { key: "staff", header: "Staff", cell: (u) => u.staff_name },
    {
      key: "where",
      header: "Event",
      cell: (u) => <Link to={`/campaigns/${u.campaign_id}?event=${u.event_id}`}>{u.location_name}</Link>,
    },
    { key: "campaign", header: "Campaign", cell: (u) => u.campaign_name },
    { key: "hours", header: "Hours", numeric: true, cell: (u) => u.scheduled_hours },
    { key: "conflict", header: "Warning", cell: (u) => (u.conflicts.length ? <span className="bold">Overlaps {u.conflicts.join("; ")}</span> : "") },
  ];

  return (
    <>
      <PageHeader title="Staff" actions={<Button variant="primary" onClick={() => setEditing("new")}>Add staff</Button>} />
      <Table columns={columns} rows={q.data} rowKey={(s) => s.id} empty="Add your brand ambassadors and their hourly rates." />
      <Section title={`Upcoming assignments (${shifts.length})`}>
        <Table columns={shiftColumns} rows={shifts} rowKey={(u) => u.id} empty="No upcoming assignments." />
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
