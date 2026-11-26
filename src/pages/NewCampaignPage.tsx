import { type FormEvent, type ReactNode, useState } from "react";
import { useNavigate } from "react-router";
import type { Campaign, Client } from "../../shared/api.ts";
import {
  CAMPAIGN_STATUSES,
  CAMPAIGN_STATUS_LABEL,
  GOAL_LABEL,
  HEADLINE_KPI_LABEL,
  PRIMARY_GOALS,
  type CampaignStatus,
  type PrimaryGoal,
} from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card.tsx";
import { pct } from "../format.ts";
import { Button, ButtonLink, Field, FormError, Input } from "../ui/controls.tsx";
import { DatePicker } from "../ui/DatePicker.tsx";
import { PlusIcon } from "../ui/icons.tsx";
import { PageHeader } from "../ui/layout.tsx";
import { Combobox, Select } from "../ui/Select.tsx";
import { CAMPAIGN_TONE } from "../ui/tones.ts";
import { plannedMargin } from "./campaign/Figures.tsx";
import "./campaign/campaign.css";

const NEW_CLIENT = "new";

export type CampaignFormValues = {
  client_id: string;
  new_client: { name: string; contact_name: string; contact_email: string };
  name: string;
  start_date: string;
  end_date: string;
  client_pays: string;
  cost_budget: string;
  primary_goal: PrimaryGoal;
  planned_event_count: string;
  status: CampaignStatus;
};

export const campaignToForm = (c: Campaign): CampaignFormValues => ({
  client_id: String(c.client_id),
  new_client: { name: "", contact_name: "", contact_email: "" },
  name: c.name,
  start_date: c.start_date,
  end_date: c.end_date,
  client_pays: String(c.client_pays),
  cost_budget: String(c.cost_budget),
  primary_goal: c.primary_goal,
  planned_event_count: String(c.planned_event_count),
  status: c.status,
});

const blank: CampaignFormValues = {
  client_id: "",
  new_client: { name: "", contact_name: "", contact_email: "" },
  name: "",
  start_date: "",
  end_date: "",
  client_pays: "",
  cost_budget: "",
  primary_goal: "samples",
  planned_event_count: "",
  status: "draft",
};

export function toPayload(v: CampaignFormValues) {
  return {
    ...(v.client_id === NEW_CLIENT ? { new_client: v.new_client } : { client_id: Number(v.client_id) }),
    name: v.name,
    start_date: v.start_date,
    end_date: v.end_date,
    client_pays: Number(v.client_pays || 0),
    cost_budget: Number(v.cost_budget || 0),
    primary_goal: v.primary_goal,
    planned_event_count: Number(v.planned_event_count || 0),
    status: v.status,
  };
}

export function CampaignFields({
  values,
  onChange,
  allowNewClient = true,
}: {
  values: CampaignFormValues;
  onChange: (v: CampaignFormValues) => void;
  allowNewClient?: boolean;
}) {
  const clients = useApi<Client[]>("/clients");
  const set = <K extends keyof CampaignFormValues>(k: K, v: CampaignFormValues[K]) => onChange({ ...values, [k]: v });
  const setClient = (k: keyof CampaignFormValues["new_client"], v: string) =>
    onChange({ ...values, new_client: { ...values.new_client, [k]: v } });
  const margin = values.client_pays && values.cost_budget ? plannedMargin({ client_pays: Number(values.client_pays), cost_budget: Number(values.cost_budget) }) : null;

  return (
    <div className="camp-form">
      <FormGroup title="Campaign">
        <Field label="Name">{(p) => <Input {...p} required value={values.name} onChange={(e) => set("name", e.target.value)} />}</Field>
        <Field label="Client">
          {(p) => (
            <Combobox
              {...p}
              required
              placeholder="Pick a client"
              searchLabel="Search clients"
              options={[
                ...(clients.data ?? []).map((c) => ({ value: String(c.id), label: c.name })),
                ...(allowNewClient ? [{ value: NEW_CLIENT, label: "New client", icon: <PlusIcon aria-hidden="true" />, pinned: true }] : []),
              ]}
              value={values.client_id || null}
              onChange={(v) => set("client_id", v)}
            />
          )}
        </Field>
        {values.client_id === NEW_CLIENT && (
          <div className="form-grid box">
            <Field label="Client name">
              {(p) => <Input {...p} required value={values.new_client.name} onChange={(e) => setClient("name", e.target.value)} />}
            </Field>
            <Field label="Contact name">
              {(p) => <Input {...p} value={values.new_client.contact_name} onChange={(e) => setClient("contact_name", e.target.value)} />}
            </Field>
            <Field label="Contact email">
              {(p) => (
                <Input {...p} type="email" value={values.new_client.contact_email} onChange={(e) => setClient("contact_email", e.target.value)} />
              )}
            </Field>
          </div>
        )}
        <Field label="Status">
          {(p) => (
            <Select
              {...p}
              options={CAMPAIGN_STATUSES.map((s) => ({ value: s, label: CAMPAIGN_STATUS_LABEL[s], tone: CAMPAIGN_TONE[s] }))}
              value={values.status}
              onChange={(v) => set("status", v)}
            />
          )}
        </Field>
      </FormGroup>
      <FormGroup title="Schedule">
        <div className="grid-2">
          <Field label="Start date">
            {(p) => (
              <DatePicker
                {...p}
                required
                value={values.start_date}
                // An end date left before the new start would only be rejected on save.
                onChange={(v) => onChange({ ...values, start_date: v, end_date: values.end_date && values.end_date < v ? v : values.end_date })}
              />
            )}
          </Field>
          <Field label="End date">
            {(p) => <DatePicker {...p} required min={values.start_date || undefined} value={values.end_date} onChange={(v) => set("end_date", v)} />}
          </Field>
        </div>
      </FormGroup>
      <FormGroup title="Targets">
        <div className="grid-2">
          <Field label="Planned events">
            {(p) => (
              <Input {...p} type="number" min={0} step={1} inputMode="numeric" required value={values.planned_event_count} onChange={(e) => set("planned_event_count", e.target.value)} />
            )}
          </Field>
          <Field label="Primary goal">
            {(p) => (
              <Select
                {...p}
                options={PRIMARY_GOALS.map((g) => ({ value: g, label: GOAL_LABEL[g], detail: HEADLINE_KPI_LABEL[g] }))}
                value={values.primary_goal}
                onChange={(v) => set("primary_goal", v)}
              />
            )}
          </Field>
        </div>
      </FormGroup>
      <FormGroup title="Money">
        <div className="grid-2">
          <Field label="Client pays (CAD)">
            {(p) => (
              <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" required value={values.client_pays} onChange={(e) => set("client_pays", e.target.value)} />
            )}
          </Field>
          <Field label="Cost budget (CAD)">
            {(p) => (
              <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" required value={values.cost_budget} onChange={(e) => set("cost_budget", e.target.value)} />
            )}
          </Field>
        </div>
        {margin != null && (
          <p className="camp-form-margin">
            <span className="muted">Planned margin</span> <output className="bold tabular">{pct(margin)}</output>
          </p>
        )}
      </FormGroup>
    </div>
  );
}

function FormGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="camp-form-group">
      <fieldset className="contents">
        <legend className="sr-only">{title}</legend>
        <CardHeader className="p-0">
          <CardTitle className="camp-form-title" aria-hidden="true">
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="camp-form-fields p-0">{children}</CardContent>
      </fieldset>
    </Card>
  );
}

export function NewCampaignPage() {
  const [values, setValues] = useState(blank);
  const navigate = useNavigate();
  const create = useAction(() => api<{ id: number }>("/campaigns", { body: toPayload(values) }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(undefined, { onSuccess: (r) => navigate(`/campaigns/${r.id}?add=import`) });
  };

  return (
    <>
      <PageHeader
        back={{ to: "/campaigns", label: "Campaigns" }}
        title="New campaign"
      />
      <form className="stack camp-new" onSubmit={submit}>
        <CampaignFields values={values} onChange={setValues} />
        <FormError error={create.error} />
        <div className="row camp-form-actions">
          <Button type="submit" variant="primary" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create and add events"}
          </Button>
          <ButtonLink to="/campaigns" variant="ghost">
            Cancel
          </ButtonLink>
        </div>
      </form>
    </>
  );
}
