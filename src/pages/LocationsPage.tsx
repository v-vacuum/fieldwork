import { useState } from "react";
import { Link, useParams } from "react-router";
import type { Location, LocationSummary } from "../../shared/api.ts";
import { api, useAction, useApi } from "../api.ts";
import { EventTable } from "../components.tsx";
import { day, money, num } from "../format.ts";
import { Button, FormError } from "../ui/controls.tsx";
import { type Column, LoadError, Loading, Stat, Stats, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";
import { blankLocation, type LocationDraft, LocationFields } from "./EventDialogs.tsx";

type LocationRow = Location & { event_count: number; upcoming_count: number; next_date: string | null };

export function LocationsPage() {
  const q = useApi<LocationRow[]>("/locations");
  const [adding, setAdding] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const columns: Column<LocationRow>[] = [
    { key: "name", header: "Location", cell: (l) => <Link to={`/locations/${l.id}`} className="bold">{l.name}</Link> },
    { key: "city", header: "City", cell: (l) => l.city },
    { key: "contact", header: "Contact", cell: (l) => l.contact_name || "—" },
    { key: "email", header: "Email", cell: (l) => l.contact_email || <span className="muted">Missing</span> },
    { key: "events", header: "Events", numeric: true, cell: (l) => l.event_count },
    { key: "next", header: "Next event", cell: (l) => (l.next_date ? day(l.next_date) : "—") },
  ];
  return (
    <>
      <PageHeader title="Locations" actions={<Button variant="primary" onClick={() => setAdding(true)}>Add location</Button>} />
      <p className="small muted">Locations are shared across campaigns. CSV imports reuse a location when name, address and city match.</p>
      <Table columns={columns} rows={q.data} rowKey={(l) => l.id} empty="No locations yet. They're created when you add or import events." />
      {adding && <LocationDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function LocationDialog({ location, onClose }: { location?: Location; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<LocationDraft>(location ?? blankLocation);
  const save = useAction(() =>
    location ? api(`/locations/${location.id}`, { method: "PATCH", body: draft }) : api("/locations", { body: draft }),
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title={location ? "Edit location" : "Add location"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="location-form" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="location-form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, {
            onSuccess: () => {
              toast("Location saved.");
              onClose();
            },
          });
        }}
      >
        <LocationFields value={draft} onChange={setDraft} />
      </form>
      <FormError error={save.error} />
    </Dialog>
  );
}

export function LocationPage() {
  const { id } = useParams();
  const q = useApi<LocationSummary>(`/locations/${id}`);
  const [editing, setEditing] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const l = q.data;
  const upcoming = l.events.filter((e) => e.date >= l.today && e.status !== "cancelled");
  const past = l.events.filter((e) => e.date < l.today || e.status === "cancelled").reverse();
  return (
    <>
      <PageHeader
        eyebrow={<Link to="/locations">Locations</Link>}
        title={l.name}
        meta={[l.address, l.city].filter(Boolean).join(", ")}
        actions={<Button onClick={() => setEditing(true)}>Edit</Button>}
      />
      <dl className="kv">
        <dt>Contact</dt>
        <dd>{l.contact_name || "—"}</dd>
        <dt>Email</dt>
        <dd>{l.contact_email || "Missing — booking requests can't be sent"}</dd>
        <dt>Phone</dt>
        <dd>{l.contact_phone || "—"}</dd>
      </dl>
      <Stats>
        <Stat label="Events" value={`${l.totals.complete}/${l.totals.events} complete`} />
        <Stat label="Cost" value={money(l.totals.cost)} />
        <Stat label="Interactions" value={num(l.totals.results.interactions)} />
        <Stat label="Samples" value={num(l.totals.results.samples)} />
        <Stat label="Leads" value={num(l.totals.results.leads)} />
      </Stats>
      <Section title={`Upcoming (${upcoming.length})`}>
        <EventTable events={upcoming} showCampaign empty="No upcoming events here." />
      </Section>
      <Section title={`Past (${past.length})`}>
        <EventTable events={past} showCampaign empty="No past events here." />
      </Section>
      {editing && <LocationDialog location={l} onClose={() => setEditing(false)} />}
    </>
  );
}
