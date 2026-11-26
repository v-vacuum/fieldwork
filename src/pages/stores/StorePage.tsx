import { useState } from "react";
import { useParams } from "react-router";
import type { LocationSummary } from "../../../shared/api.ts";
import { isLive } from "../../../shared/domain.ts";
import { useApi } from "../../api.ts";
import { EventTable } from "../../components.tsx";
import { money, num } from "../../format.ts";
import { Button } from "../../ui/controls.tsx";
import { LoadError, Loading, Stat, Stats } from "../../ui/data.tsx";
import { PageHeader, Section } from "../../ui/layout.tsx";
import { ContactLinks } from "./ContactLinks.tsx";
import { AlertIcon } from "./icons.tsx";
import { MapSlot, MiniMap } from "./MapSlot.tsx";
import { STORES_PATH } from "./paths.ts";
import { placeOf } from "./places.ts";
import { StoreDialog } from "./StoreDialog.tsx";
import "./stores.css";

type Editing = "details" | "email";

export function StorePage() {
  const { id } = useParams();
  const q = useApi<LocationSummary>(`/locations/${id}`);
  const [editing, setEditing] = useState<Editing | null>(null);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const l = q.data;
  const upcoming = l.events.filter((e) => e.date >= l.today && isLive(e.status));
  const past = l.events.filter((e) => e.date < l.today || !isLive(e.status)).reverse();
  const place = placeOf(l);
  const { complete, events, cost, results } = l.totals;
  return (
    <>
      <PageHeader
        back={{ to: STORES_PATH, label: "Stores" }}
        title={l.name}
        meta={[l.address, l.city].filter(Boolean).join(", ")}
        actions={<Button onClick={() => setEditing("details")}>Edit</Button>}
      />
      <div className="store-top">
        <section className="store-contact-panel" aria-label="Contact">
          <h2>Contact</h2>
          {l.contact_name && <p className="store-contact-name">{l.contact_name}</p>}
          <ContactLinks store={l} />
          {!l.contact_email && (
            <div className="store-missing">
              <span className="store-flag">
                <AlertIcon />
                No email, so booking requests can’t be sent
              </span>
              <Button variant="primary" onClick={() => setEditing("email")}>
                Add email
              </Button>
            </div>
          )}
        </section>
        <section className="store-mini" aria-label="Map">
          {place ? (
            <>
              <MapSlot>
                <MiniMap key={`${place.lat},${place.lng}`} name={l.name} place={place} upcoming={upcoming.length > 0} />
              </MapSlot>
              {place.approximate && (
                <div className="store-mini-note">
                  <span className="small">Approximate spot</span>
                  <Button onClick={() => setEditing("details")}>Place pin</Button>
                </div>
              )}
            </>
          ) : (
            <div className="map">
              <div className="map-message">
                <span className="muted">Not on the map</span>
                <Button onClick={() => setEditing("details")}>Place pin</Button>
              </div>
            </div>
          )}
        </section>
      </div>
      <Stats>
        <Stat label="Events" value={`${complete}/${events} complete`} />
        <Stat label="Cost" value={money(cost)} />
        <Stat label="Interactions" value={num(results.interactions)} />
        <Stat label="Samples" value={num(results.samples)} />
        <Stat label="Leads" value={num(results.leads)} />
      </Stats>
      <Section title={`Upcoming (${upcoming.length})`}>
        <EventTable events={upcoming} showCampaign hideStore empty="No upcoming events here." />
      </Section>
      <Section title={`Past (${past.length})`}>
        <EventTable events={past} showCampaign hideStore empty="No past events here." />
      </Section>
      {editing && <StoreDialog store={l} focusEmail={editing === "email"} onClose={() => setEditing(null)} />}
    </>
  );
}
