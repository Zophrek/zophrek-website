# CLAUDE.md — Zophrek (codename RemotePK)

Two-sided direct-hire directory: Pakistani remote workers ↔ global employers. Employers pay a
**monthly subscription**; searching is free-ish, **messaging is gated behind an active subscription
+ a monthly contact quota**. No commission, no escrow, no salary flow — hiring is direct/off-platform.
The paywall+quota is both the revenue model and the first anti-scam filter.

## Stack
Next.js 16 (App Router, Server Components, TS strict) · Tailwind 4 + shadcn-style UI · Supabase
(Postgres, Auth, RLS, Storage) · Stripe (Billing/Checkout/Portal/Entitlements/webhooks) · Didit KYC
(Shufti Pro fallback) · Resend + React Email · Postgres FTS (tsvector+GIN+pg_trgm) behind a
SearchProvider · Vitest + Playwright + MSW · GitHub Actions CI · Vercel + Supabase deploy.

## Commands
- `npm run dev` — dev server (needs Supabase running: `supabase start` w/ Docker, or hosted).
- `npm run build` / `npm start` — production build (Turbopack).
- `npm run typecheck` · `npm run lint`
- `npm run test` — Vitest unit + integration (integration uses **PGlite**, no Docker).
- `npm run test:unit` · `npm run test:integration`
- `npm run test:e2e` — Playwright (needs full app+Supabase; runs in CI).
- `npm run seed` — load demo data (mock mode).
- `npm run db:reset` — apply all migrations to local Supabase.

## Architecture map
- `lib/config/` — env parsing (`env.ts`), subscription tiers, **trust-score weights**, skill verticals. Single source of truth for tunables.
- `lib/adapters/` — external services behind interfaces, each with **mock + real** impls, selected by env. `index.ts` is the factory. See `docs/integrations.md`.
  - `kyc/` (mock|didit|shufti) · `payments/` (mock|stripe) · `email/` (mock|resend) · `search/` (postgres|meilisearch)
- `lib/trust/` — pure trust-score function over stored signals (unit-tested).
- `lib/supabase/` — SSR client wiring (`client.ts` browser, `server.ts` server, `middleware.ts` refresh). New key names: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` + `SUPABASE_SECRET_KEY`.
- `lib/domain/` — server-side domain logic (contacts/quota, trust recompute, fraud, email service).
- `supabase/migrations/` — SQL migrations. **RLS is the security boundary** — authz lives here, not in UI. See `docs/rls.md`.
- `app/` — routes. Public: `/`, `/workers/[slug]`, `/category/[skill]`. Auth: `/dashboard/*` (worker/employer), `/admin/*`. API/webhooks: `app/api/webhooks/{stripe,kyc}`.
- `components/ui/` — design primitives. `components/` — feature components.
- `tests/` — `unit/`, `integration/` (PGlite harness in `tests/helpers/pg.ts`), `e2e/`.

## Conventions
- **No stubs on core paths** (auth, onboarding, KYC, trust, subscription, paywall/quota, messaging, search, reviews, admin, email). Real adapters make real API calls; mocks are deterministic.
- Mock vs real: gate **only** at the adapter boundary by env. Never branch on env inside business logic. Shared types + a contract test keep mock/real in sync.
- Server-first: mutations are Server Actions or route handlers that call `lib/domain/*`; the DB enforces authz via RLS regardless.
- **Never store raw CNIC** (number or image). Store only the KYC decision + provider ref + non-sensitive fields. Data minimization is a legal requirement (PECA 2016), not a nicety.
- Money/quota: a "contact" is spent once per (employer, worker, billing period). Enforced atomically by the `open_contact()` SECURITY DEFINER function — do not reimplement the check in app code.
- Fetch current official docs before wiring any real integration; log URL+date in `docs/integrations.md` (training data is stale — Next is v16, Tailwind v4).
- Env defaults to **mock**: the app must compile, run, and pass all tests with zero live keys.

## Boundaries / guardrails
- Do NOT deploy to production, touch DNS, spend real money, or send real emails without explicit approval.
- KYC here = document authenticity + biometric match only. **Never claim NADRA-database confirmation** — no vendor can hit live NADRA for a non-licensed foreign entity. Live NADRA/Verisys is a documented FUTURE booster (BYO connector via SECP entity/licensed partner).
- Low trust score = caution + filter, **never** an auto-block on profile creation (protects cold-start supply). Fraud flags go to an admin queue; humans decide.

## Detail docs
`docs/setup.md` (local run) · `docs/integrations.md` (wire real keys + doc log) · `docs/rls.md`
(every policy + threat) · `docs/env.md` (all env vars) · `docs/deploy.md` (Vercel+Supabase).
Living checklist: `PROGRESS.md`. Test report: `QA_REPORT.md`.
