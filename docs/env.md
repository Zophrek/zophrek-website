# Environment variables

All optional in **mock** mode except the Supabase connection (needed to run the app/DB).
See `.env.example` for a copy-paste template. `lib/config/env.ts` parses + validates these.

## Mode switches
| Var | Default | Values |
|---|---|---|
| `SERVICES_MODE` | `mock` | `mock` \| `live` |
| `KYC_PROVIDER` | `mock` | `didit` \| `shufti` \| `mock` |
| `PAYMENTS_PROVIDER` | `mock` | `stripe` \| `mock` |
| `EMAIL_PROVIDER` | `mock` | `resend` \| `mock` |
| `SEARCH_PROVIDER` | `postgres` | `postgres` \| `meilisearch` |

`SERVICES_MODE=live` makes each provider default to its real impl unless individually overridden.
`SERVICES_MODE=mock` forces every provider to mock regardless of the individual `*_PROVIDER` vars
(so you can never accidentally hit a paid API in a dev/test build).

## Core
| Var | Notes |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for links/JSON-LD/sitemap. Default `http://localhost:3000`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project/local URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe key (`sb_publishable_…`). |
| `SUPABASE_SECRET_KEY` | Server-only admin key (`sb_secret_…`). Never expose to client. |
| `ADMIN_EMAIL` | Seeded/bootstrapped admin account. |

## Stripe (live payments)
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM`.

## KYC
Didit: `DIDIT_API_KEY`, `DIDIT_WEBHOOK_SECRET`, `DIDIT_WORKFLOW_ID`.
Shufti: `SHUFTI_CLIENT_ID`, `SHUFTI_SECRET_KEY`.
Mock determinism: `KYC_MOCK_SEED` (optional; default `zophrek`).

## Email
`RESEND_API_KEY`, `EMAIL_FROM`. Mock writes to `email_log` + `EMAIL_MOCK_DIR` (default OS temp).

## Search
`MEILISEARCH_HOST`, `MEILISEARCH_KEY` (only for `SEARCH_PROVIDER=meilisearch`).
