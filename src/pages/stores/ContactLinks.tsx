import type { Location } from "../../../shared/api.ts";
import { MailIcon, PhoneIcon } from "./icons.tsx";

const NOT_DIALABLE = /[^\d+]/g;

export function ContactLinks({ store }: { store: Pick<Location, "contact_email" | "contact_phone"> }) {
  return (
    <>
      {store.contact_email && (
        <a className="store-contact" href={`mailto:${encodeURIComponent(store.contact_email).replace("%40", "@")}`}>
          <MailIcon />
          <span>{store.contact_email}</span>
        </a>
      )}
      {store.contact_phone && (
        <a className="store-contact" href={`tel:${store.contact_phone.replace(NOT_DIALABLE, "")}`}>
          <PhoneIcon />
          <span>{store.contact_phone}</span>
        </a>
      )}
    </>
  );
}
