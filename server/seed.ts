import { migrate, one, pool, query } from "./db.ts";
import { sendBookingRequest } from "./email.ts";
import { agencyToday, refreshStatuses } from "./metrics.ts";

const RANDOM_SEED = 42;
let state = RANDOM_SEED;
const rand = () => {
  state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
  return state / 2_147_483_648;
};
const between = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo));

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const STORES = [
  ["Prairie Fresh", "Kensington", "1120 Kensington Rd NW", "Calgary", 51.053, -114.0865],
  ["Prairie Fresh", "Signal Hill", "5570 Signal Hill Ctr SW", "Calgary", 51.0185, -114.1755],
  ["Riverbend Market", "Inglewood", "1402 9 Ave SE", "Calgary", 51.0412, -114.0265],
  ["Riverbend Market", "Crowfoot", "600 Crowfoot Cres NW", "Calgary", 51.1225, -114.205],
  ["Summit Foods", "Marda Loop", "2020 33 Ave SW", "Calgary", 51.0243, -114.1085],
  ["Summit Foods", "Seton", "19489 Seton Cres SE", "Calgary", 50.8815, -113.9525],
  ["Maple Grocer", "Beltline", "1035 12 Ave SW", "Calgary", 51.042, -114.086],
  ["Maple Grocer", "Tuscany", "11300 Tuscany Blvd NW", "Calgary", 51.127, -114.252],
  ["Prairie Fresh", "Whyte Ave", "8210 104 St NW", "Edmonton", 53.5187, -113.4968],
  ["Prairie Fresh", "Windermere", "6155 Currents Dr NW", "Edmonton", 53.435, -113.608],
  ["Riverbend Market", "Oliver", "11730 Jasper Ave", "Edmonton", 53.5415, -113.5235],
  ["Summit Foods", "Terwillegar", "14315 Terwillegar Dr NW", "Edmonton", 53.447, -113.579],
  ["Maple Grocer", "Downtown", "10150 104 St NW", "Edmonton", 53.5418, -113.499],
  ["Summit Foods", "Gaetz", "4910 Gaetz Ave", "Red Deer", 52.27, -113.8125],
  ["Maple Grocer", "Southpoint", "3305 Mayor Magrath Dr S", "Lethbridge", 49.664, -112.797],
  ["Riverbend Market", "Bow Valley", "700 Bow Valley Trail", "Canmore", 51.0915, -115.356],
] as const;

const CONTACTS = ["Priya Natarajan", "Marcus Bell", "Hannah Ostrowski", "Diego Ramos", "Aiko Tanaka", "Sam Okafor", "Lena Fischer", "Owen Clarke"];

const STAFF = [
  ["Avery Chen", 24],
  ["Jordan Blake", 22],
  ["Riley Moreau", 26],
  ["Taylor Singh", 22],
  ["Casey Nguyen", 28],
  ["Morgan Lee", 24],
  ["Jamie Ortiz", 30],
  ["Quinn Patel", 22],
] as const;

/** Replaces all data with the demo agency. Emails are only logged, never delivered. */
export async function seed() {
  const resendKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    await seedData();
  } finally {
    if (resendKey) process.env.RESEND_API_KEY = resendKey;
  }
}

async function seedData() {
  // Same sequence every time, so a reset gives the identical demo.
  state = RANDOM_SEED;
  await migrate();
  await query(
    "truncate emails, results, expenses, inventory_records, inventory_items, assignments, staff, events, locations, campaigns, clients, agency restart identity cascade",
  );
  await query("insert into agency (name, timezone, reply_email) values ('Northfield Activations', 'America/Edmonton', 'ops@northfield.example')");

  const today = await agencyToday();

  const locationIds: number[] = [];
  for (const [i, [brand, branch, address, city, lat, lng]] of STORES.entries()) {
    const contact = CONTACTS[i % CONTACTS.length];
    const row = await one<{ id: number }>(
      "insert into locations (name, address, city, contact_name, contact_email, contact_phone, lat, lng) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id",
      [
        `${brand} ${branch}`,
        address,
        city,
        contact,
        `${contact.split(" ")[0].toLowerCase()}.${branch.toLowerCase().replace(/\s+/g, "")}@example.com`,
        i % 3 === 0 ? "" : `403-555-${String(1000 + i * 37).slice(-4)}`,
        lat,
        lng,
      ],
    );
    locationIds.push(row!.id);
  }

  const staffIds: number[] = [];
  for (const [name, rate] of STAFF) {
    const row = await one<{ id: number }>("insert into staff (name, email, hourly_rate) values ($1, $2, $3) returning id", [
      name,
      `${name.split(" ")[0].toLowerCase()}@northfield.example`,
      rate,
    ]);
    staffIds.push(row!.id);
  }

  const client = async (name: string, contact: string, email: string) =>
    (await one<{ id: number }>("insert into clients (name, contact_name, contact_email) values ($1, $2, $3) returning id", [name, contact, email]))!.id;
  const brightwave = await client("Brightwave Beverages", "Nadia Kowalski", "nadia@brightwave.example");
  const peak = await client("Peak Snacks", "Theo Marchetti", "theo@peaksnacks.example");
  const lumen = await client("Lumen Skincare", "Grace Adeyemi", "grace@lumen.example");
  const ridgeline = await client("Ridgeline Outdoor", "Ben Hartley", "ben@ridgeline.example");

  type Plan = "complete" | "needs_results" | "confirmed" | "confirmed_nostaff" | "requested" | "requested_old" | "declined" | "unscheduled";

  const campaign = async (c: {
    client: number;
    name: string;
    start: string;
    end: string;
    pays: number;
    budget: number;
    goal: "interactions" | "samples" | "leads";
    planned: number;
    status: "draft" | "active" | "completed";
  }) =>
    (await one<{ id: number }>(
      `insert into campaigns (client_id, name, start_date, end_date, client_pays, cost_budget, primary_goal, planned_event_count, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [c.client, c.name, c.start, c.end, c.pays, c.budget, c.goal, c.planned, c.status],
    ))!.id;

  const items = async (campaignId: number, names: string[]) => {
    const ids: number[] = [];
    for (const n of names) {
      ids.push((await one<{ id: number }>("insert into inventory_items (campaign_id, name) values ($1, $2) returning id", [campaignId, n]))!.id);
    }
    return ids;
  };

  async function addEvent(o: {
    campaignId: number;
    goal: "interactions" | "samples" | "leads";
    date: string;
    location: number;
    plan: Plan;
    budget: number;
    itemIds: number[];
    staff?: number[];
    costScale?: number;
    start?: string;
    end?: string;
  }) {
    const start = o.start ?? (rand() > 0.5 ? "11:00" : "12:00");
    const end = o.end ?? (start === "11:00" ? "16:00" : "17:00");
    const e = (await one<{ id: number }>(
      "insert into events (campaign_id, location_id, date, start_time, end_time, cost_budget) values ($1, $2, $3, $4, $5, $6) returning id",
      [o.campaignId, o.location, o.date, start, end, o.budget],
    ))!.id;
    const hours = Number(end.slice(0, 2)) - Number(start.slice(0, 2)) + 1;
    const booked = o.plan !== "unscheduled";
    if (booked) {
      await sendBookingRequest(e);
      const sentDaysAgo = o.plan === "requested_old" ? 5 : o.plan === "requested" ? 1 : between(8, 20);
      await query("update events set requested_at = now() - make_interval(days => $2) where id = $1", [e, sentDaysAgo]);
    }
    if (["complete", "needs_results", "confirmed", "confirmed_nostaff"].includes(o.plan)) {
      await query("update events set status = 'confirmed', confirmed_at = requested_at + interval '1 day', responded_at = requested_at + interval '1 day' where id = $1", [e]);
    }
    if (o.plan === "declined") {
      await query("update events set status = 'declined', responded_at = now() - interval '1 day', decline_reason = 'Store reset that weekend — any date the following week works.' where id = $1", [e]);
    }
    if (o.plan !== "unscheduled" && o.plan !== "confirmed_nostaff" && o.plan !== "declined") {
      for (const s of o.staff ?? [staffIds[between(0, 7)]]) {
        await query("insert into assignments (event_id, staff_id, scheduled_hours) values ($1, $2, $3) on conflict do nothing", [e, s, hours]);
      }
    }
    for (const item of o.itemIds) {
      await query("insert into inventory_records (event_id, item_id, quantity_sent) values ($1, $2, $3)", [e, item, between(6, 12) * 10]);
    }
    if (o.plan === "complete") {
      const scale = o.costScale ?? 1;
      await query("update assignments set actual_hours = scheduled_hours + $2 where event_id = $1", [e, rand() > 0.7 ? 1 : 0]);
      await query("insert into expenses (event_id, category, amount, note) values ($1, 'travel', $2, 'Mileage'), ($1, 'materials', $3, 'Ice, cups, signage')", [
        e,
        Math.round(between(40, 120) * scale),
        Math.round(between(60, 160) * scale),
      ]);
      if (rand() > 0.6) await query("insert into expenses (event_id, category, amount, note) values ($1, 'vendor', $2, 'Table rental')", [e, Math.round(between(80, 200) * scale)]);
      await query(
        "update inventory_records set quantity_left = greatest(0, quantity_sent - $2) where event_id = $1",
        [e, between(40, 100)],
      );
      const interactions = between(120, 420);
      await query("insert into results (event_id, interactions, samples, leads, sales) values ($1, $2, $3, $4, $5)", [
        e,
        interactions,
        o.goal === "samples" ? Math.round(interactions * (0.8 + rand() * 0.6)) : between(0, 60),
        o.goal === "leads" ? between(15, 70) : between(0, 20),
        null,
      ]);
      await query("update events set status = 'complete', completed_at = (date + end_time) + interval '1 day', notes = $2 where id = $1", [
        e,
        rand() > 0.75 ? "Busy foot traffic around lunch; ran out of cups at 3pm." : "",
      ]);
    }
    return e;
  }

  const fallStart = addDays(today, -24);
  const fall = await campaign({
    client: brightwave,
    name: "Fall Retail Sampling",
    start: fallStart,
    end: addDays(today, 24),
    pays: 38_000,
    budget: 25_000,
    goal: "samples",
    planned: 30,
    status: "active",
  });
  const fallItems = await items(fall, ["Product cases", "Sample cups", "Promo flyers"]);
  const fallPlans: Plan[] = [
    ...Array<Plan>(15).fill("complete"),
    "needs_results",
    "needs_results",
    "needs_results",
    "confirmed",
    "confirmed",
    "confirmed",
    "confirmed",
    "confirmed_nostaff",
    "confirmed_nostaff",
    "requested",
    "requested_old",
    "requested_old",
    "declined",
    "unscheduled",
    "unscheduled",
  ];
  const fallIds: number[] = [];
  for (const [i, plan] of fallPlans.entries()) {
    const past = plan === "complete" || plan === "needs_results";
    const date = past ? addDays(today, -22 + i) : addDays(today, 1 + (i - 18) * 1);
    fallIds.push(
      await addEvent({
        campaignId: fall,
        goal: "samples",
        date: plan === "needs_results" ? addDays(today, -(19 - i)) : date,
        location: locationIds[i % 13],
        plan,
        budget: 25_000 / 30,
        itemIds: fallItems,
        costScale: i === 4 || i === 9 ? 4 : 1,
      }),
    );
  }

  // Two upcoming shifts for the same ambassador that overlap, to demo the double-booking warning.
  const tomorrow = addDays(today, 2);
  await query("update events set date = $2, start_time = '11:00', end_time = '16:00' where id = any($1)", [[fallIds[19], fallIds[20]], tomorrow]);
  await query("delete from assignments where event_id = any($1)", [[fallIds[19], fallIds[20]]]);
  for (const ev of [fallIds[19], fallIds[20]]) {
    await query("insert into assignments (event_id, staff_id, scheduled_hours) values ($1, $2, 6)", [ev, staffIds[2]]);
  }

  const campus = await campaign({
    client: peak,
    name: "Campus Snack Tour",
    start: addDays(today, -70),
    end: addDays(today, -40),
    pays: 18_000,
    budget: 14_000,
    goal: "interactions",
    planned: 12,
    status: "completed",
  });
  const campusItems = await items(campus, ["Snack cases", "Tote bags"]);
  for (let i = 0; i < 12; i++) {
    await addEvent({
      campaignId: campus,
      goal: "interactions",
      date: addDays(today, -70 + i * 2),
      location: locationIds[(i * 3) % 16],
      plan: "complete",
      budget: 14_000 / 12,
      itemIds: campusItems,
      staff: [staffIds[i % 8], staffIds[(i + 3) % 8], staffIds[(i + 5) % 8]],
      costScale: 3.2,
      start: "10:00",
      end: "17:00",
    });
  }

  const holiday = await campaign({
    client: lumen,
    name: "Holiday Pop-ups",
    start: addDays(today, -12),
    end: addDays(today, 30),
    pays: 22_000,
    budget: 15_000,
    goal: "leads",
    planned: 10,
    status: "active",
  });
  const holidayItems = await items(holiday, ["Gift sets", "QR cards"]);
  const holidayPlans: Plan[] = ["complete", "complete", "complete", "needs_results", "confirmed", "confirmed", "requested", "unscheduled"];
  for (const [i, plan] of holidayPlans.entries()) {
    await addEvent({
      campaignId: holiday,
      goal: "leads",
      date: plan === "complete" || plan === "needs_results" ? addDays(today, -12 + i * 3) : addDays(today, 4 + i * 3),
      location: locationIds[(i * 2 + 3) % 16],
      plan,
      budget: 1_500,
      itemIds: holidayItems,
      staff: [staffIds[(i + 1) % 8], staffIds[(i + 4) % 8]],
      start: "12:00",
      end: "18:00",
    });
  }

  await campaign({
    client: ridgeline,
    name: "Spring Trail Days",
    start: addDays(today, 120),
    end: addDays(today, 160),
    pays: 30_000,
    budget: 20_000,
    goal: "interactions",
    planned: 10,
    status: "draft",
  });

  await refreshStatuses();
  console.log("Seeded the demo agency.");
}

if (process.argv[1]?.endsWith("seed.ts")) {
  await seed();
  await pool.end();
}
