# QA Report — Zophrek (codename RemotePK)

Date: 2026-07-01 · Mode: `SERVICES_MODE=mock` · Zero live third-party keys used anywhere.

## Executive summary

| Suite | Count | Status | Runs on |
|---|---|---|---|
| Unit (Vitest) | 39 | ✅ green | this machine + CI |
| Integration — RLS/paywall/search (Vitest + PGlite) | 39 | ✅ green | this machine + CI |
| E2E (Playwright, production build) | 14 specs | ✍️ written, run in CI | CI (needs Docker/Supabase) |
| Typecheck (`tsc --noEmit`) | — | ✅ clean | this machine + CI |
| Lint (ESLint) | — | ✅ 0 errors 0 warnings | this machine + CI |
| Production build (`next build`) | 24 routes | ✅ clean | this machine + CI |
| Zero-key boot smoke test | 7 routes | ✅ all 200 | this machine |

**78 automated tests executed and green on this machine.** The e2e suite is fully written but
requires the Supabase stack (Docker), which is unavailable on this box — it runs in the `e2e` CI
job (`.github/workflows/ci.yml`), which boots Supabase local, applies migrations, seeds, builds,
and runs Playwright against the production build.

## The highest-priority proof: paywall + quota (DB-enforced)

`tests/integration/paywall.test.ts` runs against **real Postgres** (PGlite) with the **actual
production migrations** and RLS policies, exercising `open_contact()` as the authenticated
employer role:

| Claim | Proof |
|---|---|
| Free employer (no subscription) cannot open a contact | ✅ raises `no active subscription`; usage stays 0 |
| `past_due` subscription blocked | ✅ raises `no active subscription` |
| Active subscription with lapsed period blocked | ✅ raises `period lapsed` |
| Active in-quota employer CAN contact | ✅ thread created, exactly 1 contact + 1 usage row |
| Quota decrements once per distinct worker | ✅ 2 workers → `contacts_used = 2` |
| At-quota employer blocked, no over-count | ✅ raises `quota exhausted`, usage unchanged |
| Idempotent per (employer, worker, period) | ✅ same thread returned, no double spend |
| Quota resets per billing period | ✅ new period row starts fresh; old row preserved |
| No back door: direct INSERT into `contacts` refused | ✅ RLS violation |
| No back door: direct INSERT into `threads` refused | ✅ RLS violation |
| Employer cannot zero their own `contact_usage` | ✅ update affects 0 rows; still blocked |

## RLS security proofs (`tests/integration/rls.test.ts`)

- **Profile isolation**: users see only their own profile row; admins see all.
- **Protected identity columns**: a worker cannot raise their own `trust_score`, set
  `kyc_status='approved'`, un-suspend, or un-flag themselves (trigger reverts silently); only
  service/admin can.
- **Privilege escalation blocked**: signup metadata `role=admin` is ignored by `handle_new_user`
  (schema suite).
- **Public visibility**: anon sees only non-hidden, non-suspended workers; hidden workers still see
  their own row.
- **Contact PII (`worker_contacts`)**: anon has **no table privilege at all**; an employer without
  a spent contact gets zero rows; an entitled employer and the worker themself can read.
- **Messaging**: only thread participants read/post; a worker can always reply; outsiders (other
  workers, other employers) get zero rows and RLS-refused inserts.
- **Reviews**: only employers with a prior contact can insert (RLS-refused otherwise); admin can
  hide; hidden reviews vanish from public reads.
- **Admin-only logs**: `fraud_signals`, `email_log`, `audit_log` return zero rows to non-admins.

## Search proofs (`tests/integration/search.test.ts`)

FTS headline/skill matching, pg_trgm typo tolerance ("Karchi" → Karachi), vertical/city/trust/rate
filters, pagination, and — critically — **hidden and suspended workers never appear in anon
results** (the function is SECURITY INVOKER so RLS applies).

## Unit proofs

- **Trust score** (`trust.test.ts`): weights sum to 100; empty profile ≈ 0; fully-verified veteran
  ≥ 95; KYC contributes exactly its weight; sub-threshold face match earns only the liveness half;
  face-dedup flag costs the dedup half; no credit for absent signals; bounded 0–100; deterministic.
- **Quota math** (`quota.test.ts`): mirrors SQL semantics — no-sub/inactive/expired/over-quota
  blocked, remaining computed, period reset honored.
- **Adapter contracts** (`adapters.contract.test.ts`): the same assertions run against mock (and,
  when creds are present in a live environment, real) adapters — hosted URL shape, decision
  data-minimization (**no cnic/document/image fields — regex-asserted**), webhook signature
  rejection on bad signatures for both KYC and payments, mock webhook round-trips.
- **Email rendering** (`email-render.test.tsx`): all 7 templates render non-empty branded HTML;
  KYC subject varies by outcome.
- **Config invariants** (`config.test.ts`): quota ascends by tier; Stripe price↔plan mapping;
  vertical/sub-skill uniqueness.

## E2E coverage (written; runs in CI)

1. **Worker journey**: signup → complete profile (skills picker) → mock KYC hosted page → approve →
   Verified badge + trust breakdown visible.
2. **Employer journey**: signup → mock Stripe checkout → plan active with `0/30` quota → search →
   open contact → send message → quota shows `1/30`.
3. **Paywall UI**: free employer sees subscribe upsell; seeded over-quota employer (quota 1, spent)
   blocked with "used all your contacts"; past_due employer blocked.
4. **Public/SEO**: WebSite JSON-LD on home; ProfilePage+Person JSON-LD with stable `#person` @id on
   worker profiles; CollectionPage+ItemList on categories; sitemap/robots resolve; anon sees the
   paywall and **no contact PII**.
5. **Admin**: seeded fraud queue shows face-dedup + shared-device cases; suspend → reinstate flow
   (with confirm dialogs); actions in audit log; subscriptions + email log visible.

## Email delivery assertions

Mock provider writes to an in-memory outbox (unit-asserted) and every send is recorded in
`email_log` (admin-visible, e2e-asserted). Send sites: worker/employer welcome (signup), KYC result
(webhook), receipt (checkout), dunning (payment failure), new-message notification. Review-request
template ships and renders; an automated post-contact scheduler is listed as a known gap.

## Known gaps & environment caveats

1. **E2E not executed on this machine** — no Docker → no Supabase local (auth server). The suite is
   written and wired into CI. This is an environment limitation, not a code gap.
2. **PGlite vs real Postgres**: identical SQL semantics for everything tested, but the auth schema
   is a shim (`auth.users` + `auth.uid()`); GoTrue-specific behavior (token refresh, email
   confirmation) is exercised only in e2e.
3. **Storage/photo upload**: bucket + RLS policies are migrated and the UI shows avatar fallbacks;
   an upload widget is not built (profiles work fully without photos; completeness treats photo as
   one of seven factors).
4. **Review-request email** is sent only via admin resend; no automated "N days after contact"
   scheduler yet (would be a cron/edge function in production).
5. **Realtime messaging**: messages appear on refresh/navigation (server-rendered), not via
   websocket push. Supabase Realtime can be layered on later without schema changes.
6. **Rate limiting** on auth/webhook endpoints is left to the platform layer (Vercel/Supabase).

## How to reproduce

```bash
npm ci
npm run typecheck && npm run lint   # clean
npm run test                        # 78 tests green, no Docker, no keys
npm run build                       # 24 routes
# Full stack (needs Docker):
supabase start && npm run db:reset && npm run seed && npm run test:e2e
```
