import { useState } from "react";
import type { Agency, EmailRecord } from "../../shared/api.ts";
import { api, useAction, useApi } from "../api.ts";
import { stamp } from "../format.ts";
import { Button, Field, FormError, Input, Select } from "../ui/controls.tsx";
import { type Column, LoadError, Loading, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";
import { useToast } from "../ui/Toast.tsx";

const TIMEZONES = Intl.supportedValuesOf("timeZone");
const MAX_LOGO_BYTES = 200_000;

export function SettingsPage() {
  const q = useApi<Agency>("/settings");
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  return (
    <>
      <PageHeader title="Settings" />
      <DemoReset />
      <AgencyForm agency={q.data} />
      <Outbox />
    </>
  );
}

function DemoReset() {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const reset = useAction(() => api("/demo/reset", { method: "POST" }));
  return (
    <Section title="Demo workspace">
      <p className="muted">
        Everyone with the link shares this workspace and its fictional agency. Resetting puts back the original campaigns, events and
        staff, and removes anything added since.
      </p>
      <div>
        <Button onClick={() => setConfirming(true)}>Reset demo data</Button>
      </div>
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Reset demo data?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={reset.isPending}
              onClick={() =>
                reset.mutate(undefined, {
                  onSuccess: () => {
                    setConfirming(false);
                    toast("Demo data reset.");
                  },
                })
              }
            >
              {reset.isPending ? "Resetting…" : "Reset for everyone"}
            </Button>
          </>
        }
      >
        <p>This replaces all campaigns, events, locations, staff and emails with the starting demo. It can’t be undone.</p>
        <FormError error={reset.error} />
      </Dialog>
    </Section>
  );
}

function AgencyForm({ agency }: { agency: Agency }) {
  const toast = useToast();
  const [form, setForm] = useState(agency);
  const [logoError, setLogoError] = useState<string | null>(null);
  const save = useAction(() => api("/settings", { method: "PATCH", body: form }));

  const onLogo = (file: File | undefined) => {
    setLogoError(null);
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Logo must be under 200 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, logo_data_url: reader.result as string }));
    reader.readAsDataURL(file);
  };

  return (
    <Section title="Agency">
      <form
        className="stack narrow"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined, { onSuccess: () => toast("Settings saved.") });
        }}
      >
        <Field label="Agency name" hint="Shown in booking emails and reports">
          {(p) => <Input {...p} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        </Field>
        <Field label="Time zone" hint="Event dates, times and reminders use this zone">
          {(p) => (
            <Select {...p} value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Reply email" hint="Shown to location contacts in booking emails">
          {(p) => <Input {...p} type="email" value={form.reply_email} onChange={(e) => setForm({ ...form, reply_email: e.target.value })} />}
        </Field>
        <Field label="Logo" hint="Appears on client reports. PNG, JPG or SVG under 200 KB." error={logoError}>
          {(p) => <Input {...p} type="file" accept="image/png,image/jpeg,image/svg+xml" onChange={(e) => onLogo(e.target.files?.[0])} />}
        </Field>
        {form.logo_data_url && (
          <div className="row">
            <img src={form.logo_data_url} alt="Current logo" className="report-logo" />
            <Button variant="ghost" onClick={() => setForm({ ...form, logo_data_url: null })}>
              Remove logo
            </Button>
          </div>
        )}
        <FormError error={save.error} />
        <div>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save settings
          </Button>
        </div>
      </form>
    </Section>
  );
}

const EMAIL_KIND_LABEL: Record<string, string> = {
  booking_request: "Booking requests",
  reminder: "Reminders",
  cancellation: "Cancellations",
};

function Outbox() {
  const q = useApi<EmailRecord[]>("/emails?limit=500");
  const [open, setOpen] = useState<EmailRecord | null>(null);
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const rows = (q.data ?? []).filter(
    (m) => (!kind || m.kind === kind) && (!needle || `${m.subject} ${m.to_address}`.toLowerCase().includes(needle)),
  );
  const columns: Column<EmailRecord>[] = [
    { key: "sent", header: "Sent", cell: (m) => stamp(m.sent_at) },
    { key: "to", header: "To", cell: (m) => m.to_address || "—" },
    { key: "subject", header: "Subject", cell: (m) => <button type="button" className="link-button" onClick={() => setOpen(m)}>{m.subject}</button> },
    { key: "via", header: "Delivery", cell: (m) => (m.delivered_via === "outbox" ? "Not sent (demo outbox)" : m.delivered_via === "resend" ? "Delivered" : m.delivered_via) },
  ];
  return (
    <Section title="Email outbox">
      <p className="small muted">
        Every booking request, reminder and cancellation is logged here. Without a RESEND_API_KEY on the server, emails stay in this outbox
        instead of being delivered. Open one to use its confirm and decline links yourself.
      </p>
      <div className="row">
        <Field label="Type">
          {(p) => (
            <Select {...p} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All emails</option>
              {Object.entries(EMAIL_KIND_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Search">
          {(p) => <Input {...p} type="search" placeholder="Location, brand or email" value={search} onChange={(e) => setSearch(e.target.value)} />}
        </Field>
      </div>
      {q.isPending ? <Loading /> : q.error ? <LoadError error={q.error} /> : (
        <>
          <p className="small muted">{rows.length} emails</p>
          <Table columns={columns} rows={rows} rowKey={(m) => m.id} onRowClick={setOpen} empty="No emails match." />
        </>
      )}
      <Dialog open={open != null} onClose={() => setOpen(null)} title={open?.subject ?? ""} subtitle={open ? `To ${open.to_address}` : undefined}>
        {/* Email HTML is generated by the server from escaped values, so it is safe to render as-is. */}
        {open && <div className="email-preview" dangerouslySetInnerHTML={{ __html: open.html }} />}
      </Dialog>
    </Section>
  );
}
