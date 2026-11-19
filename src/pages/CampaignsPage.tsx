import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { CampaignSummary, Client } from "../../shared/api.ts";
import { CAMPAIGN_STATUSES, CAMPAIGN_STATUS_LABEL, type CampaignStatus } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { CampaignTable } from "../components.tsx";
import { Button, ButtonLink, Field, Select } from "../ui/controls.tsx";
import { LoadError, Loading } from "../ui/data.tsx";
import { PageHeader } from "../ui/layout.tsx";

export function CampaignsPage() {
  const campaigns = useApi<CampaignSummary[]>("/campaigns");
  const clients = useApi<Client[]>("/clients");
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const navigate = useNavigate();
  const client = params.get("client") ?? "";
  const status = (params.get("status") ?? "") as CampaignStatus | "";

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (campaigns.isPending) return <Loading />;
  if (campaigns.error) return <LoadError error={campaigns.error} />;
  const rows = campaigns.data.filter(
    (c) => (!client || c.client_id === Number(client)) && (!status || c.status === status),
  );

  return (
    <>
      <PageHeader
        title="Campaigns"
        actions={
          <>
            <Button disabled={selected.size < 2} onClick={() => navigate(`/compare?ids=${[...selected].join(",")}`)}>
              Compare {selected.size > 0 ? `(${selected.size})` : ""}
            </Button>
            <ButtonLink to="/campaigns/new" variant="primary">
              New campaign
            </ButtonLink>
          </>
        }
      />
      <div className="row">
        <Field label="Client">
          {(p) => (
            <Select {...p} value={client} onChange={(e) => setFilter("client", e.target.value)}>
              <option value="">All clients</option>
              {clients.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {(p) => (
            <Select {...p} value={status} onChange={(e) => setFilter("status", e.target.value)}>
              <option value="">Any status</option>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CAMPAIGN_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <p className="small muted">Select two or more campaigns to compare them side by side.</p>
      <CampaignTable campaigns={rows} selectable selected={selected} onToggle={toggle} />
    </>
  );
}
