# Integrations — wiring real services + doc log

Everything runs in **mock** mode by default (`SERVICES_MODE=mock`). To go live, set the env vars
below and flip the relevant `*_PROVIDER`. Each service is behind an adapter in `lib/adapters/`
with a `mock` and a `real` implementation sharing one interface + a contract test.

## Doc-check log (fetched current official docs before wiring)
| Integration | URL | Checked | Key notes |
|---|---|---|---|
| Supabase Auth SSR (Next.js) | https://supabase.com/docs/guides/auth/server-side/nextjs | 2026-07-01 | New keys `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` + `SUPABASE_SECRET_KEY` (legacy anon/service_role deprecated end-2026). `cookies()` is async. Middleware calls `supabase.auth.getClaims()`. `setAll` receives `(cookiesToSet, cacheHeaders)`. |
| shadcn/ui + Tailwind v4 | https://ui.shadcn.com/docs/installation/next | 2026-07-01 | Tailwind v4 is CSS-first (`@import "tailwindcss"`, `@theme`). We hand-authored primitives (Radix + cva + cn) against v4 tokens rather than run the CLI. |
| Stripe Billing/Checkout/Portal | https://stripe.com/docs/billing/subscriptions/build-subscriptions | (fetch before live) | Entitlements are boolean flags — **do not** use for numeric quota. Quota enforced in Postgres. Webhook: verify `Stripe-Signature`. |
| Didit KYC | https://docs.didit.me | (fetch before live) | Full bundle = ID verification + passive liveness + face match + Device/IP. Use Didit MCP/integration prompt. Store decision + ref only. |
| Resend + React Email | https://resend.com/docs | (fetch before live) | React Email templates in `emails/`. Verify sending domain. |

> Before enabling any `real` adapter, re-fetch its doc (APIs drift) and update the date above.

## Supabase
1. Create a project (or `supabase start` locally with Docker).
2. Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (client),
   `SUPABASE_SECRET_KEY` (server/admin only — never sent to browser).
3. Apply migrations: `supabase db reset` (local) or `supabase db push` (remote).
4. Storage bucket `avatars` is created by migration `0002_storage.sql`.

## Payments — Stripe (`PAYMENTS_PROVIDER=stripe`)
- Env: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and one price id per tier:
  `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM`.
- Create 3 recurring monthly Prices in Stripe matching `lib/config/tiers.ts`.
- Webhook endpoint: `POST /api/webhooks/stripe`. Subscribe to
  `checkout.session.completed`, `customer.subscription.updated|deleted`, `invoice.payment_failed`.
- Quota is **not** an Entitlement — it lives in `subscriptions.contact_quota` + `contact_usage`.

## KYC — Didit (`KYC_PROVIDER=didit`) / Shufti (`=shufti`)
- Didit env: `DIDIT_API_KEY`, `DIDIT_WEBHOOK_SECRET`, `DIDIT_WORKFLOW_ID` (the full bundle workflow).
- Shufti env: `SHUFTI_CLIENT_ID`, `SHUFTI_SECRET_KEY`.
- Flow: `createSession(userId)` → redirect worker to hosted `url` → provider posts to
  `POST /api/webhooks/kyc` → we verify signature, store **decision + ref + liveness/faceMatch/deviceRisk only**.
- **NADRA:** we never claim NADRA-database confirmation. Future BYO-Verisys via SECP entity /
  licensed partner (Didit `pak_nadra_verisys` connector) — see README.

## Email — Resend (`EMAIL_PROVIDER=resend`)
- Env: `RESEND_API_KEY`, `EMAIL_FROM` (e.g. `Zophrek <no-reply@zophrek.com>`).
- Verify the sending domain in Resend first. Templates render from `emails/*`.
- Every send is also written to `email_log` for audit (both mock and real).

## Search — Postgres (default) / Meilisearch (`SEARCH_PROVIDER=meilisearch`)
- Postgres impl needs no extra service (tsvector+GIN+pg_trgm in migrations).
- Meilisearch env: `MEILISEARCH_HOST`, `MEILISEARCH_KEY`. Same `SearchProvider` interface.
