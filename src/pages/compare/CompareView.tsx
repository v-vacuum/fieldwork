import type { CampaignSummary } from "../../../shared/api.ts";
import { Tabs, useTab } from "../../ui/layout.tsx";
import { CostMixTab } from "./CostMixTab.tsx";
import { RatesTab } from "./RatesTab.tsx";
import { SummaryTab } from "./SummaryTab.tsx";

const COMPARE_TABS = ["summary", "cost", "rates"] as const;
type CompareTab = (typeof COMPARE_TABS)[number];

const COMPARE_TAB_LABELS: Record<CompareTab, string> = {
  summary: "Summary",
  cost: "Cost mix & margin",
  rates: "Rates & unit economics",
};

export function CompareView({
  campaigns,
  baselineId,
  highlightedId,
  onHighlight,
}: {
  campaigns: CampaignSummary[];
  baselineId: number | null;
  highlightedId: number | null;
  onHighlight: (id: number | null) => void;
}) {
  const tab = useTab(COMPARE_TABS);

  return (
    <>
      <Tabs tabs={COMPARE_TABS} labels={COMPARE_TAB_LABELS} current={tab} />
      {tab === "summary" && (
        <SummaryTab campaigns={campaigns} baselineId={baselineId} highlightedId={highlightedId} onHighlight={onHighlight} />
      )}
      {tab === "cost" && <CostMixTab campaigns={campaigns} highlightedId={highlightedId} onHighlight={onHighlight} />}
      {tab === "rates" && <RatesTab campaigns={campaigns} highlightedId={highlightedId} onHighlight={onHighlight} />}
    </>
  );
}
