import { useEffect, useRef, useState } from "react";
import type { Location } from "../../../shared/api.ts";
import { api, useAction } from "../../api.ts";
import { Button, Field, FormError, Input } from "../../ui/controls.tsx";
import { Dialog } from "../../ui/Dialog.tsx";
import { useToast } from "../../ui/Toast.tsx";
import { blankLocation, type LocationDraft, LocationFields } from "../EventDialogs.tsx";
import { MapSlot, PinMap } from "./MapSlot.tsx";
import { approximatePlace, exactPoint, kmBetween, type Point } from "./places.ts";
import "./stores.css";

const FORM_ID = "store-form";
/** A pin further than this from the typed city is probably left over from an old address. */
const FAR_KM = 60;
const PRECISION = 1e6;
const round = (n: number) => Math.round(n * PRECISION) / PRECISION;

function draftOf(store: Location | undefined): LocationDraft {
  if (!store) return blankLocation;
  const { name, address, city, contact_name, contact_email, contact_phone } = store;
  return { name, address, city, contact_name, contact_email, contact_phone };
}

export function StoreDialog({ store, focusEmail, onClose }: { store?: Location; focusEmail?: boolean; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<LocationDraft>(() => draftOf(store));
  const [pin, setPin] = useState<Point | null>(() => (store ? exactPoint(store) : null));
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (focusEmail) form.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus();
  }, [focusEmail]);

  const save = useAction(() => {
    const body = { ...draft, lat: pin ? round(pin.lat) : null, lng: pin ? round(pin.lng) : null };
    return store ? api(`/locations/${store.id}`, { method: "PATCH", body }) : api("/locations", { body });
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={store ? "Edit store" : "Add store"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        ref={form}
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, {
            onSuccess: () => {
              toast("Store saved.");
              onClose();
            },
          });
        }}
      >
        <LocationFields value={draft} onChange={setDraft} />
        <PinField draft={draft} pin={pin} onPin={setPin} />
      </form>
      <FormError error={save.error} />
    </Dialog>
  );
}

function PinField({ draft, pin, onPin }: { draft: LocationDraft; pin: Point | null; onPin: (pin: Point | null) => void }) {
  const approximate = approximatePlace(draft);
  const place = pin ? { ...pin, approximate: false } : approximate;
  const far = pin && approximate && kmBetween(pin, approximate) > FAR_KM;
  return (
    <fieldset className="pin-field">
      <legend className="field-label">Map pin</legend>
      <div className="pin-map">
        <MapSlot fallback={<CoordinateInputs pin={pin} onPin={onPin} />}>
          <PinMap place={place} onMove={onPin} />
        </MapSlot>
      </div>
      <div className="spread" role="status">
        <span className="small">
          {far ? (
            <span className="bold">This pin is far from {draft.city.trim()}</span>
          ) : pin ? (
            "Exact spot"
          ) : approximate ? (
            `Approximate, based on ${draft.city.trim()}`
          ) : (
            "Not on the map yet"
          )}
        </span>
        {pin && (
          <Button variant="ghost" onClick={() => onPin(null)}>
            {approximate ? "Use city instead" : "Remove pin"}
          </Button>
        )}
      </div>
    </fieldset>
  );
}

const COORDINATES = [
  { key: "lat", label: "Latitude", limit: 90 },
  { key: "lng", label: "Longitude", limit: 180 },
] as const;

/** Stands in for the map when it can't run. */
function CoordinateInputs({ pin, onPin }: { pin: Point | null; onPin: (pin: Point | null) => void }) {
  const [text, setText] = useState({ lat: pin ? String(pin.lat) : "", lng: pin ? String(pin.lng) : "" });
  const change = (next: typeof text) => {
    setText(next);
    const [lat, lng] = [Number(next.lat), Number(next.lng)];
    const complete = next.lat !== "" && next.lng !== "" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    onPin(complete ? { lat, lng } : null);
  };
  const started = text.lat !== "" || text.lng !== "";
  return (
    <div className="grid-2">
      {COORDINATES.map(({ key, label, limit }) => (
        <Field key={key} label={label}>
          {(p) => (
            <Input
              {...p}
              type="number"
              step="any"
              min={-limit}
              max={limit}
              required={started}
              value={text[key]}
              onChange={(e) => change({ ...text, [key]: e.target.value })}
            />
          )}
        </Field>
      ))}
    </div>
  );
}
