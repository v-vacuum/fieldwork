# Fieldwork

Operations and profitability dashboard for experiential marketing agencies (working name; the PRD calls it EventSync). Covers one workflow end to end: create a campaign → import events → send booking requests → staff events → log costs, inventory and results → client report and profit summary.

**Live demo:** [fieldwork-silk.vercel.app](https://fieldwork-silk.vercel.app). No sign-in; everyone shares one demo agency, Northfield Activations. Settings → Reset demo data restores it.

## The problem

Small and mid-sized experiential agencies (about 5–50 people) run recurring brand activations across dozens of stores with contract staff. The work is spread across spreadsheets, email threads and calendar invites, so:

- booking each store means chasing confirmations by hand
- costs, hours and inventory are entered in several places and reconciled late
- nobody knows a campaign's margin until it's over
- client reports are assembled manually at the end

Fieldwork has each number entered once, at the event, and rolls it up to the campaign, client and agency.

## Who it's for

| Role | What they do in Fieldwork |
| --- | --- |
| Campaign manager | Creates campaigns, watches spend and performance, sends client reports |
| Ops coordinator | Books stores, assigns staff, logs inventory and results |
| Agency owner | Watches margin across clients and campaigns |
| Store contact (no account) | Confirms or declines a booking from an email |
| Brand client (no account) | Receives the exported report |

## Features

**Campaign setup**
- One form creates the campaign and, if needed, a new client
- The primary goal (interactions, samples or leads) sets the headline KPI everywhere
- Import events from CSV; matching stores are reused, new ones created
- Split the cost budget evenly across events; duplicate a campaign with shifted dates

**Booking**
- Send booking requests for one, selected or all unscheduled events
- Each email has the event details, Confirm / Decline links and a calendar invite (.ics)
- Contacts answer without an account; status updates with a timestamp
- Unanswered requests after 3 days and declines surface under Needs attention
- Rescheduling re-requests automatically; reminders go out the day before
- Add any event to Google Calendar (optionally with a Meet link), Outlook or .ics

**Staff, inventory and close-out**
- Staff roster with hourly rates; labour cost is added to the event as soon as someone is assigned
- Double-booking warnings in the assign picker, the event panel and the staff page
- Inventory items per campaign: quantity sent before, quantity left at close-out, used rolled up per event, store and campaign
- Close-out grid for every event that needs results: hours, expenses, inventory left and results, with keyboard navigation and required fields matched to the campaign goal

**Monitoring and reporting**
- Overview: KPI strip, Needs attention list, campaigns, margin by client; resizable bento layout
- Campaign page: next-step guidance, KPI strip, Events / Budget / Performance / Inventory / Report tabs
- Calendar of all events (month, week and list) and a Stores page with a map
- Side-by-side campaign comparison
- Client report that leaves out client fee, margin and staff rates; export to PDF and event-level CSV; agency logo
- "Ask a question": read-only AI chat that answers with numbers and links to the source page

## KPIs

| KPI | Formula | Levels |
| --- | --- | --- |
| Budget used | cost ÷ cost budget | event, campaign, agency |
| Cost per interaction / sample / lead | cost ÷ result (completed events only) | event, store, campaign |
| Margin | (client pays − cost) ÷ client pays | campaign, client, agency |
| Labour share | labour cost ÷ total cost | event, campaign |
| Completion | complete events ÷ planned events | campaign |
| Confirmation rate | confirmed ÷ requested | campaign |

A KPI with a zero or empty denominator shows "—". ROI is not calculated.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, React Router, TanStack Query, Vite, Tailwind CSS 4, Base UI / shadcn components, Phosphor icons, MapLibre |
| Backend | Node 22, Express 5, Zod validation, run with tsx |
| Database | Postgres (Neon in production); schema in `server/schema.ts`, applied on boot |
| Email | Resend REST API; without a key, emails are kept in an in-app outbox |
| AI | Anthropic API (Claude) for the read-only chat panel |
| Hosting | Vercel: static site plus one Node function for `/api`, with a daily cron |

## Project structure

```
src/            React app
  pages/        one file or folder per screen (overview, campaign, calendar, stores, close-out, report…)
  ui/           shared components: pickers, dialogs, filter bar, tables, toasts
server/         Express API
  routes/       campaigns, events, directory (stores, staff, settings), ai
  metrics.ts    loads a snapshot and computes every KPI and attention item
  email.ts      booking requests, reminders, .ics invites
  schema.ts     database schema
  seed.ts       demo agency with four campaigns, one of them 30 events
shared/         types, statuses, KPI helpers and date helpers used by both sides
e2e/            Playwright browser checks and the screenshot script for the walkthrough
scripts/        Vercel build
```

## Data model

`client` → `campaign` → `event` ← `location` (stores are reused across campaigns). Each event has `assignment`s (staff and hours), `inventory_record`s (sent and left per campaign item), `expense`s (travel, materials, vendor, other) and `results` (interactions, samples, leads, sales). Event status runs unscheduled → requested → confirmed / declined → needs results (set automatically once the event ends) → complete, or cancelled.

## Run locally

Needs Node 22+, pnpm and Postgres.

```sh
pnpm install
createdb fieldwork          # or set DATABASE_URL
pnpm seed                   # fictional agency with a 30-event campaign
pnpm dev                    # http://localhost:3000
```

There is no sign-in: everyone opens the same demo workspace. Settings → Reset demo data restores it.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://localhost:5432/fieldwork` | Postgres connection |
| `PORT` | `3000` | HTTP port |
| `APP_URL` | `http://localhost:$PORT` | Base URL used in confirm / decline email links |
| `RESEND_API_KEY` | unset | Sends real email through Resend. Unset: emails are logged to Settings → Email outbox |
| `EMAIL_FROM` | `Fieldwork <onboarding@resend.dev>` | Sender address for Resend |
| `ANTHROPIC_API_KEY` | unset | Turns on the "Ask a question" chat panel |
| `GOOGLE_CLIENT_ID` | unset | Google OAuth web client id, with the Calendar API enabled and the app's URL as an authorized JavaScript origin. Turns on adding events to Google Calendar with a new Meet link. Sign-in stays in the browser; no Google tokens reach the server |
| `SEED_DEMO` | `true` | An empty database is seeded with the demo agency on first boot. `false` starts blank |

## Production

```sh
pnpm build && pnpm start
```

## Vercel

`pnpm build:vercel` writes `.vercel/output` (static site plus one Node function for `/api`), and `vercel.json` runs it on deploy. The project needs a Postgres `DATABASE_URL` (for example Neon from the Vercel Marketplace). The first request creates the schema and the demo agency. A daily cron at `/api/cron/jobs` sends event reminders; set `CRON_SECRET` to protect it.

## Checks

- `pnpm typecheck`
- Browser checks (server must be running): `npx tsx e2e/verify.ts <screenshot-dir>` and `npx tsx e2e/journeys.ts`
- Annotated walkthrough screenshots: `npx tsx e2e/guide.ts <outdir>` against a freshly seeded server

Sample CSV for import: `public/events-template.csv` (30 events, also downloadable from the import dialog).

## License

[MIT](LICENSE)
