import { type FormEvent, useState } from "react";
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
import { Button, ButtonLink, Field, FormError, Input, Select } from "../ui/controls.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";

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

  return (
    <div className="stack">
      <Field label="Client">
        {(p) => (
          <Select {...p} required value={values.client_id} onChange={(e) => set("client_id", e.target.value)}>
            <option value="" disabled>
              Pick a client
            </option>
            {clients.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            {allowNewClient && <option value={NEW_CLIENT}>+ New client</option>}
          </Select>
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
      <Field label="Campaign name">
        {(p) => <Input {...p} required value={values.name} onChange={(e) => set("name", e.target.value)} />}
      </Field>
      <div className="form-grid">
        <Field label="Start date">
          {(p) => <Input {...p} type="date" required value={values.start_date} onChange={(e) => set("start_date", e.target.value)} />}
        </Field>
        <Field label="End date">
          {(p) => (
            <Input
              {...p}
              type="date"
              required
              min={values.start_date || undefined}
              value={values.end_date}
              onChange={(e) => set("end_date", e.target.value)}
            />
          )}
        </Field>
        <Field label="Client pays (CAD)" hint="What the brand pays the agency">
          {(p) => (
            <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" required value={values.client_pays} onChange={(e) => set("client_pays", e.target.value)} />
          )}
        </Field>
        <Field label="Cost budget (CAD)" hint="What the agency plans to spend">
          {(p) => (
            <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" required value={values.cost_budget} onChange={(e) => set("cost_budget", e.target.value)} />
          )}
        </Field>
        <Field label="Primary goal" hint={`Headline KPI: ${HEADLINE_KPI_LABEL[values.primary_goal].toLowerCase()}`}>
          {(p) => (
            <Select {...p} value={values.primary_goal} onChange={(e) => set("primary_goal", e.target.value as PrimaryGoal)}>
              {PRIMARY_GOALS.map((g) => (
                <option key={g} value={g}>
                  {GOAL_LABEL[g]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Planned events">
          {(p) => (
            <Input {...p} type="number" min={0} step={1} inputMode="numeric" required value={values.planned_event_count} onChange={(e) => set("planned_event_count", e.target.value)} />
          )}
        </Field>
        <Field label="Status">
          {(p) => (
            <Select {...p} value={values.status} onChange={(e) => set("status", e.target.value as CampaignStatus)}>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CAMPAIGN_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </div>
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
      <PageHeader title="New campaign" />
      <form className="stack narrow" onSubmit={submit}>
        <Section title="Details">
          <CampaignFields values={values} onChange={setValues} />
        </Section>
        <FormError error={create.error} />
        <div className="row">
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
