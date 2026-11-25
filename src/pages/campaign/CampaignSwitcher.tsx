import { useNavigate } from "react-router";
import type { Campaign, CampaignSummary } from "../../../shared/api.ts";
import { CAMPAIGN_STATUS_LABEL } from "../../../shared/domain.ts";
import { useApi } from "../../api.ts";
import { IconButton } from "../../ui/controls.tsx";
import { SelectIcon } from "../../ui/icons.tsx";
import { ComboboxButton } from "../../ui/Select.tsx";
import { useLiveSearchParams } from "../../ui/searchParams.ts";
import { CAMPAIGN_TONE } from "../../ui/tones.ts";
import { byStatus } from "./order.ts";

/** Jumps to another campaign, staying on the same tab. Sits beside the campaign's title. */
export function CampaignSwitcher({ campaign }: { campaign: Campaign }) {
  const q = useApi<CampaignSummary[]>("/campaigns");
  const [params] = useLiveSearchParams();
  const navigate = useNavigate();
  const tab = params.get("tab");
  return (
    <ComboboxButton
      trigger={
        <IconButton label="Switch campaign" className="camp-switch">
          <SelectIcon aria-hidden="true" />
        </IconButton>
      }
      searchLabel="Search campaigns"
      popupClassName="camp-switch-popup"
      options={[...(q.data ?? [])].sort(byStatus).map((c) => ({
        value: c.id,
        label: c.name,
        detail: `${c.client_name} · ${CAMPAIGN_STATUS_LABEL[c.status]}`,
        tone: CAMPAIGN_TONE[c.status],
      }))}
      value={campaign.id}
      onChange={(id) => {
        if (id !== campaign.id) navigate({ pathname: `/campaigns/${id}`, search: tab ? `?tab=${tab}` : "" });
      }}
    />
  );
}
