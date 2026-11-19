import Anthropic from "@anthropic-ai/sdk";
import { Router } from "express";
import { z } from "zod";
import { EVENT_STATUS_LABEL, HEADLINE_KPI_LABEL } from "../../shared/domain.ts";
import { HttpError, parse } from "../http.ts";
import { attentionItems, loadSnapshot } from "../metrics.ts";

export const ai = Router();

const MODEL = "claude-opus-5-5";

const SYSTEM = `You answer questions about an experiential marketing agency's campaigns, events, locations and staff inside its operations dashboard.
Answer only from the JSON data provided. You are read-only: you cannot change anything, so if asked to make a change, say where in the app to do it.
Be brief: lead with the answer and the relevant numbers (CAD, rounded sensibly), then at most a few short bullet points.
Link the source page for anything you cite with a Markdown link using these paths only:
- campaign: /campaigns/{id}
- event: /campaigns/{campaign_id}?event={id}
- location: /locations/{id}
- staff page: /staff
- events needing results: /events?status=needs_results
A KPI with no data is "—". Never compute ROI; attendance, samples and impressions are not revenue.
If the data doesn't answer the question, say so.`;

const round = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);

async function dataContext() {
  const snap = await loadSnapshot();
  return JSON.stringify({
    today: snap.today,
    campaigns: snap.campaigns.map((c) => {
      const m = snap.campaignMetrics.get(c.id)!;
      return {
        id: c.id,
        name: c.name,
        client: snap.clientById.get(c.client_id)?.name,
        status: c.status,
        dates: `${c.start_date} to ${c.end_date}`,
        client_pays: c.client_pays,
        cost_budget: c.cost_budget,
        primary_goal: c.primary_goal,
        headline_kpi: HEADLINE_KPI_LABEL[c.primary_goal],
        planned_events: c.planned_event_count,
        complete_events: m.completeEvents,
        actual_cost: round(m.cost),
        cost_by_category: Object.fromEntries(Object.entries(m.breakdown).map(([k, v]) => [k, round(v)])),
        budget_utilization: round(m.budgetUtilization),
        profit_margin: round(m.profitMargin),
        confirmation_rate: round(m.confirmationRate),
        headline_value: round(m.headline),
        results: m.results,
        events_over_budget: m.eventsOverBudget,
      };
    }),
    events: snap.events.map((e) => {
      const m = snap.eventMetrics.get(e.id)!;
      return {
        id: e.id,
        campaign_id: e.campaign_id,
        location_id: e.location_id,
        location: snap.locationById.get(e.location_id)?.name,
        date: e.date,
        time: `${e.start_time}-${e.end_time}`,
        status: EVENT_STATUS_LABEL[e.status],
        cost_budget: e.cost_budget,
        cost: round(m.cost),
        labour_cost: round(m.labourCost),
        staff: (snap.assignmentsByEvent.get(e.id) ?? []).map((a) => snap.staffById.get(a.staff_id)?.name),
        results: snap.resultByEvent.get(e.id) ?? null,
        headline_value: round(m.headline),
        decline_reason: e.decline_reason,
      };
    }),
    locations: snap.locations.map((l) => ({ id: l.id, name: l.name, city: l.city, contact: l.contact_name })),
    staff: snap.staff.map((s) => ({ id: s.id, name: s.name, hourly_rate: s.hourly_rate })),
    needs_attention: attentionItems(snap).map((a) => ({ kind: a.kind, title: a.title, detail: a.detail, href: a.href })),
  });
}

const chatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(30)
    .refine((m) => m[0].role === "user", "The conversation must start with a question"),
});

ai.get("/ai/status", (_req, res) => {
  res.json({ enabled: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) });
});

ai.post("/ai/chat", async (req, res) => {
  const { messages } = parse(chatBody, req.body);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    throw new HttpError(503, "AI chat needs ANTHROPIC_API_KEY set on the server.");
  }
  const client = new Anthropic();
  const context = await dataContext();
  const [first, ...rest] = messages;
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: SYSTEM,
    messages: [
      { role: "user", content: [{ type: "text", text: `Agency data:\n${context}` }, { type: "text", text: first.content }] },
      ...rest,
    ],
  });
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  stream.on("text", (delta) => res.write(delta));
  try {
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") res.write("\n\nI can't help with that one.");
  } catch (err) {
    console.error(err);
    res.write(
      err instanceof Anthropic.RateLimitError
        ? "\n\nThe assistant is busy. Try again in a moment."
        : "\n\nThe assistant couldn't answer. Try again.",
    );
  }
  res.end();
});
