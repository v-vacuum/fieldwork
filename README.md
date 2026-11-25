# Fieldwork

Operations and profitability dashboard for experiential marketing agencies (working name; the PRD calls it EventSync). Covers one workflow end to end: create a campaign → import events → send booking requests → staff events → log costs, inventory and results → client report and profit summary.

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

Browser checks (server must be running): `npx tsx e2e/verify.ts <screenshot-dir>`.

Sample CSV for import: `public/events-template.csv` (30 events, also downloadable from the import dialog).
