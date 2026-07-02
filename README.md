# Zophrek — direct-hire directory for Pakistani remote talent

Employers pay a **monthly subscription** to search a verified worker directory and message
candidates within a **monthly contact quota**. No commissions, no escrow — hiring and payment
happen directly between employer and worker. The paywall + quota is both the revenue model and the
first anti-scam filter.

**Stack:** Next.js 16 (App Router, TS strict) · Tailwind 4 · Supabase (Postgres/Auth/RLS/Storage) ·
Stripe · Didit KYC (Shufti fallback) · Resend + React Email · Postgres FTS · Vitest + Playwright.

## Quick start (mock mode — zero third-party keys)

```bash
npm ci
npm run test          # 78 unit+integration tests (real Postgres via PGlite, no Docker needed)
npm run build         # production build
```

Run the full app (needs a database):

```bash
supabase start        # local Supabase via Docker; prints keys
cp .env.example .env.local   # paste the printed URL + keys
npm run db:reset      # apply migrations
npm run seed          # 51 demo workers, employers on every tier, threads, reviews, fraud cases
npm run dev           # http://localhost:3000
```

Seed logins (password `Password123!`): `admin@zophrek.com` (admin) ·
`employer.pro@example.com` (Pro, active) · `employer.free@example.com` (free) ·
`employer.overquota@example.com` (quota exhausted) · `worker.approved@example.com` (worker).

In mock mode, Stripe checkout and the KYC hosted flow are simulated in-app
(`/billing/mock-checkout`, `/kyc/simulate`) — both fire the **same signed-webhook code path** as
the real providers.

## Going live (`SERVICES_MODE=live`)

Full runbook: [docs/integrations.md](docs/integrations.md) (exactly where each key goes) and
[docs/deploy.md](docs/deploy.md) (Vercel + Supabase). Summary:

1. **Supabase**: create a project, `supabase db push`, set
   `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY`
   (the new key format — legacy anon/service_role keys are deprecated end-2026).
2. **Stripe** (`PAYMENTS_PROVIDER=stripe`): create 3 monthly Prices matching
   [lib/config/tiers.ts](lib/config/tiers.ts); set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
   `STRIPE_PRICE_STARTER|PRO|PREMIUM`; webhook → `/api/webhooks/stripe`.
   Note: contact quotas are enforced **in Postgres** (`open_contact()`), *not* via Stripe
   Entitlements (those are boolean flags and cannot express numeric quotas).
3. **Didit KYC** (`KYC_PROVIDER=didit`): create the full-bundle workflow (ID verification +
   passive liveness + face match + Device/IP); set `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`,
   `DIDIT_WEBHOOK_SECRET`; webhook → `/api/webhooks/kyc`. Fallback: `KYC_PROVIDER=shufti` with
   `SHUFTI_CLIENT_ID`/`SHUFTI_SECRET_KEY`. **Re-fetch the provider docs before enabling** — see the
   doc-check log in docs/integrations.md.
4. **Resend** (`EMAIL_PROVIDER=resend`): verify your sending domain, set `RESEND_API_KEY` and
   `EMAIL_FROM`.
5. **Search**: Postgres FTS needs nothing. To swap to Meilisearch later:
   `SEARCH_PROVIDER=meilisearch` + `MEILISEARCH_HOST`/`MEILISEARCH_KEY` — same `SearchProvider`
   interface, no caller changes.

## The NADRA limitation (read before making identity claims)

KYC here verifies **document authenticity + biometric match** (liveness + face match). It is
**not** a NADRA database lookup: no KYC vendor can query live NADRA records on behalf of a
non-licensed foreign entity. Marketing, UI, and legal copy must never claim
"NADRA-verified" — this codebase deliberately says "identity-verified" instead.

**Future booster (not a launch requirement):** a live NADRA check (Verisys) becomes possible via
an SECP-incorporated Pakistani entity or a licensed local partner — e.g. Didit's BYO
`pak_nadra_verisys` connector using your own credentials. The adapter interface
(`lib/adapters/types.ts → KycProvider`) already accommodates it: implement it as a second decision
signal and add a weighted component in `lib/config/trust.ts`.

**Data minimization is enforced in the schema**: there are no CNIC columns anywhere; we store only
decision + provider ref + scores. The contract test regex-asserts no document fields ever appear
in a decision object.

## Architecture in one paragraph

External services live behind adapters (`lib/adapters/`) with mock + real implementations selected
by env (`SERVICES_MODE=mock` forces all-mock; nothing can hit a paid API from dev/CI). Authorization
lives in **Postgres RLS** ([docs/rls.md](docs/rls.md) documents every policy and its threat) — the
messaging paywall is a `SECURITY DEFINER` function, `open_contact()`, which atomically checks
active subscription + billing period + quota, spends a contact, and opens the thread; there is no
user INSERT policy on `contacts`/`threads`, so there is no way around it. Trust scoring is a pure
function (`lib/trust/score.ts`) over stored signals with weights in `lib/config/trust.ts`. Public
worker profiles and category pages are server-rendered with ProfilePage/Person and ItemList JSON-LD;
incomplete profiles and thin categories are noindexed.

## Docs

[docs/setup.md](docs/setup.md) · [docs/env.md](docs/env.md) ·
[docs/integrations.md](docs/integrations.md) · [docs/rls.md](docs/rls.md) ·
[docs/deploy.md](docs/deploy.md) · [PROGRESS.md](PROGRESS.md) · [QA_REPORT.md](QA_REPORT.md)

## Commands

`npm run dev` · `npm run build` · `npm run typecheck` · `npm run lint` · `npm run test`
(unit+integration, no Docker) · `npm run test:e2e` (needs Supabase) · `npm run seed` ·
`npm run db:reset`
