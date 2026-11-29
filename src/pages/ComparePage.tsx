import { useState } from "react";
import type { CampaignSummary } from "../../shared/api.ts";
import { useApi } from "../api.ts";
import { ButtonLink } from "../ui/controls.tsx";
import { Empty, LoadError, Loading } from "../ui/data.tsx";
import { PageHeader } from "../ui/layout.tsx";
import { useLiveSearchParams } from "../ui/searchParams.ts";
import { ComparePicker } from "./compare/ComparePicker.tsx";
import { CompareView } from "./compare/CompareView.tsx";
import { MAX_COMPARE } from "./compare/palette.ts";
import "./campaign/campaign.css";
import "./compare/compare.css";

export function ComparePage() {
  const [params, updateParams] = useLiveSearchParams();
  const [baselineId, setBaselineId] = useState<number | null>(null);
  const [highlightedId, setHighlightedId] = useState<number | null>(null);

  const ids = params.get("ids") ?? "";
  const q = useApi<CampaignSummary[]>(`/compare?ids=${encodeURIComponent(ids)}`);
  const allCampaigns = useApi<CampaignSummary[]>("/campaigns");

  if (q.isPending || allCampaigns.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  if (allCampaigns.error) return <LoadError error={allCampaigns.error} />;

  const selected = q.data;
  const catalog = allCampaigns.data;
  const activeBaselineId = selected.some((c) => c.id === baselineId) ? baselineId : (selected[0]?.id ?? null);

  const setIds = (nextIds: number[]) => {
    const unique = [...new Set(nextIds)];
    updateParams((p) => {
      if (unique.length > 0) p.set("ids", unique.join(","));
      else p.delete("ids");
    });
  };

  const handleSelectPair = (slot: "a" | "b", id: number) => {
    const curA = selected[0]?.id ?? null;
    const curB = selected[1]?.id ?? null;
    if (slot === "a") {
      if (id === curB) setIds([id, ...(curA != null ? [curA] : [])]);
      else setIds([id, ...(curB != null ? [curB] : [])]);
    } else {
      if (id === curA) setIds([...(curB != null ? [curB] : []), id]);
      else setIds([...(curA != null ? [curA] : []), id]);
    }
  };

  const handleSwap = () => {
    if (selected.length === 2) setIds([selected[1].id, selected[0].id]);
  };

  const handleAdd = (id: number) => {
    if (selected.length >= MAX_COMPARE || selected.some((c) => c.id === id)) return;
    setIds([...selected.map((c) => c.id), id]);
  };

  const handleRemove = (id: number) => {
    setIds(selected.filter((c) => c.id !== id).map((c) => c.id));
  };

  return (
    <div className="cmp-page">
      <PageHeader back={{ to: "/campaigns", label: "Campaigns" }} title="Compare campaigns" />

      {selected.length >= 2 ? (
        <>
          <ComparePicker
            campaigns={catalog}
            selected={selected}
            baselineId={activeBaselineId}
            highlightedId={highlightedId}
            onSelectPair={handleSelectPair}
            onSwap={handleSwap}
            onAdd={handleAdd}
            onRemove={handleRemove}
            onSetBaseline={setBaselineId}
            onHighlight={setHighlightedId}
          />
          <CompareView
            campaigns={selected}
            baselineId={activeBaselineId}
            highlightedId={highlightedId}
            onHighlight={setHighlightedId}
          />
        </>
      ) : (
        <>
          {catalog.length >= 2 && (
            <ComparePicker
              campaigns={catalog}
              selected={selected}
              baselineId={null}
              highlightedId={null}
              onSelectPair={handleSelectPair}
              onSwap={handleSwap}
              onAdd={handleAdd}
              onRemove={handleRemove}
              onSetBaseline={setBaselineId}
              onHighlight={setHighlightedId}
            />
          )}
          <Empty>
            <div className="camp-empty">
              <span>Select at least two campaigns to compare</span>
              <ButtonLink to="/campaigns">Choose campaigns</ButtonLink>
            </div>
          </Empty>
        </>
      )}
    </div>
  );
}
