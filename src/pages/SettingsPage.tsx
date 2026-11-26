import { useState } from "react";
import type { Agency, EmailRecord } from "../../shared/api.ts";
import { dateIn } from "../../shared/dates.ts";
import { api, useAction, useApi } from "../api.ts";
import { Alert, AlertDescription } from "../components/ui/alert.tsx";
import { Card, CardAction, CardContent, CardDescription, CardHeader } from "../components/ui/card.tsx";
import { stamp } from "../format.ts";
import { Button, Field, FormError, Input } from "../ui/controls.tsx";
import { type Column, LoadError, Loading, Table } from "../ui/data.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { type FilterDef, useFilters } from "../ui/filters.ts";
import { PageHeader, Section } from "../ui/layout.tsx";
import { Combobox } from "../ui/Select.tsx";
import { useToast } from "../ui/Toast.tsx";

const TIMEZONE_OPTIONS = Intl.supportedValuesOf("timeZone").map((tz) => ({ value: tz, label: tz.replaceAll("_", " ") }));
const MAX_LOGO_BYTES = 200_000;

export function SettingsPage() {
  const q = useApi<Agency>("/settings");
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  return (
    <>
      <PageHeader title="Settings" />
      <AgencyForm agency={q.data} />
      <Outbox />
      <DemoReset />
    </>
  );
}

function DemoReset() {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const reset = useAction(() => api("/demo/reset", { method: "POST" }));
  return (
    <Section title="Demo workspace">
      <Card className="max-w-2xl" size="sm">
        <CardHeader>
          <CardDescription>Replace this workspace with the original demo campaigns, events, stores, staff, and emails.</CardDescription>
          <CardAction>
            <Button onClick={() => setConfirming(true)}>Reset demo data</Button>
          </CardAction>
        </CardHeader>
      </Card>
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
        <Alert variant="destructive">
          <AlertDescription>
            This replaces all campaigns, events, stores, staff and emails with the starting demo, for everyone with the link. It can’t be undone.
          </AlertDescription>
        </Alert>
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
      <p className="text-sm text-muted-foreground">These details appear in booking emails and reports.</p>
      <Card className="max-w-2xl shadow-sm">
        <CardContent>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(undefined, { onSuccess: () => toast("Settings saved.") });
            }}
          >
            <Field label="Agency name">
              {(p) => <Input {...p} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
            </Field>
            <Field label="Time zone">
              {(p) => (
                <Combobox
                  {...p}
                  required
                  searchLabel="Search time zones"
                  options={TIMEZONE_OPTIONS}
                  value={form.timezone}
                  onChange={(timezone) => setForm({ ...form, timezone })}
                />
              )}
            </Field>
            <Field label="Reply email" hint="Store contacts reply here">
              {(p) => <Input {...p} type="email" value={form.reply_email} onChange={(e) => setForm({ ...form, reply_email: e.target.value })} />}
            </Field>
            <Field label="Logo" hint="PNG, JPG or SVG under 200 KB" error={logoError}>
              {(p) => <Input {...p} type="file" accept="image/png,image/jpeg,image/svg+xml" onChange={(e) => onLogo(e.target.files?.[0])} />}
            </Field>
            {form.logo_data_url && (
              <div className="row rounded-lg bg-muted/50 p-3">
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
        </CardContent>
      </Card>
    </Section>
  );
}

const EMAIL_KIND_LABEL: Record<string, string> = {
  booking_request: "Booking requests",
  reminder: "Reminders",
  cancellation: "Cancellations",
};

const DELIVERED_VIA_LABEL: Record<string, string> = { outbox: "Not sent (demo)", resend: "Delivered" };
const deliveryLabel = (via: string) => DELIVERED_VIA_LABEL[via] ?? via;

const EMAIL_FILTERS: FilterDef<EmailRecord>[] = [
  {
    kind: "multi",
    key: "kind",
    label: "Type",
    options: Object.entries(EMAIL_KIND_LABEL).map(([value, label]) => ({ value, label })),
    get: (m) => m.kind,
  },
  { kind: "date", key: "sent", label: "Sent", get: (m) => dateIn(m.sent_at), presets: [] },
];

function Outbox() {
  const q = useApi<EmailRecord[]>("/emails?limit=500");
  const [open, setOpen] = useState<EmailRecord | null>(null);
  const filters = useFilters(EMAIL_FILTERS, (m) => `${m.subject} ${m.to_address}`);
  const rows = filters.apply(q.data ?? []);
  const columns: Column<EmailRecord>[] = [
    { key: "sent", header: "Sent", cell: (m) => stamp(m.sent_at) },
    { key: "to", header: "To", cell: (m) => m.to_address || "—" },
    { key: "subject", header: "Subject", primary: true, cell: (m) => m.subject },
    { key: "via", header: "Delivery", cell: (m) => deliveryLabel(m.delivered_via) },
  ];
  return (
    <Section title="Email outbox">
      <FilterBar filters={filters} searchLabel="Search emails" count={`${rows.length} email${rows.length === 1 ? "" : "s"}`} />
      {q.isPending ? <Loading /> : q.error ? <LoadError error={q.error} /> : <Table columns={columns} rows={rows} rowKey={(m) => m.id} onRowClick={setOpen} empty="No emails match." caption="Emails" />}
      <Dialog open={open != null} onClose={() => setOpen(null)} title={open?.subject ?? ""} subtitle={open ? `To ${open.to_address}` : undefined}>
        {/* Email HTML is generated by the server from escaped values, so it is safe to render as-is. */}
        {open && <div className="email-preview" dangerouslySetInnerHTML={{ __html: open.html }} />}
      </Dialog>
    </Section>
  );
}
