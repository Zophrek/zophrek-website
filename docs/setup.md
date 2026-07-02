# Local setup

## Prerequisites
- Node 22+ (tested on 24; supabase-js needs native WebSocket), npm 10+.
- For the **full app + e2e**: Docker + Supabase CLI (`supabase start`). If you don't have Docker,
  you can still run unit + integration (RLS) tests — they use PGlite (in-process Postgres).

## Install
```bash
npm install
```

## Run tests (no Docker needed)
```bash
npm run typecheck
npm run lint
npm run test:unit          # trust score, quota math, adapters, contract tests
npm run test:integration   # RLS + paywall/quota against PGlite
npm run test               # all of the above
```

## Run the app (needs a database)
Option A — local Supabase (Docker):
```bash
supabase start            # prints URL + publishable/secret keys
# copy those into .env.local (see .env.example)
npm run db:reset          # apply migrations
npm run seed              # demo data (mock services)
npm run dev               # http://localhost:3000
```
Option B — hosted Supabase project: put its URL + keys in `.env.local`, then `supabase db push`,
`npm run seed`, `npm run dev`.

Everything runs in `SERVICES_MODE=mock` by default: no Stripe/Didit/Resend keys required. Mock
Stripe checkout auto-completes, mock KYC returns a deterministic decision, mock email is written to
`email_log`.

## E2E (Playwright)
```bash
npx playwright install     # first time
npm run test:e2e           # builds app, seeds, runs against production build (needs Supabase up)
```

## Seed accounts (after `npm run seed`)
- Admin: `ADMIN_EMAIL` (default `admin@zophrek.com`) / `Password123!`
- Employer (Pro, active): `employer.pro@example.com` / `Password123!`
- Employer (free): `employer.free@example.com` / `Password123!`
- Worker (KYC approved): `worker.approved@example.com` / `Password123!`
