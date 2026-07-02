# PROGRESS — Zophrek (codename RemotePK)

Direct-hire subscription directory connecting Pakistani remote workers to global employers.
Employers pay a monthly subscription; messaging is gated behind an active sub + monthly contact quota.

**Rule:** rewrite this file before/after each task. State lives in git + this file, never only in context.
Never mark [x] until the code exists AND its tests run green.

## Environment facts (this machine)
- Node 24, npm 11. Next.js **16.2.10**, React 19.2, Tailwind **4**, Vitest 4, Zod 4 (all latest stable — ahead of training data).
- **No Docker here** → Supabase-local can't run. Integration/RLS tests use **PGlite** (in-process Postgres, verified working). E2E (Playwright) needs full Supabase stack → runs in CI, not this box.
- `SERVICES_MODE=mock` default. Zero live third-party keys needed to build/test.

## Legend: [ ] todo · [~] in progress · [x] done & verified

## P0 — Repo, adapters, mocks, CI  ✅ DONE
- [x] Scaffold Next 16 + TS strict + Tailwind 4 (create-next-app), verified `next build` green
- [x] Install deps (supabase, stripe, resend, zod, radix, vitest, playwright, msw, pglite)
- [x] Verify PGlite RLS enforcement (roles + GUC auth.uid())
- [x] CLAUDE.md (<200 lines), docs/ skeleton (setup/integrations/env/deploy/rls), .env.example
- [x] Config layer: env parse, tiers, trust weights, skill verticals
- [x] Adapter interfaces + shared types (lib/adapters/types.ts)
- [x] KYC adapter: mock + didit + shufti (data-min: decision+scores only)
- [x] Payments adapter: mock + stripe (quota in Postgres, NOT entitlements)
- [x] Email adapter: mock + resend (React Email templates in emails/)
- [x] Search adapter: postgres (RPC) + meilisearch
- [x] Supabase client/server/admin/middleware wiring (new publishable/secret keys)
- [x] Design system: cn(), Tailwind-4 globals.css theme, 11 ui primitives
- [x] Vitest + Playwright config
- [x] CI workflow (typecheck, lint, unit, integration via PGlite, build, e2e via Supabase)
- [x] Contract tests + trust/quota/config/email unit tests — **39 tests green**, typecheck+lint+build clean

## P1 — Auth + data model + RLS + seed  ✅ DONE
- [x] Migrations 0001-0004: all tables (PII split into worker_contacts), enums, indexes, tsvector
- [x] RLS policies on every table + protect triggers (documented in docs/rls.md)
- [x] `open_contact()` SECURITY DEFINER fn (atomic quota check+increment+thread, idempotent)
- [x] PGlite Supabase-shim harness + factories
- [x] RLS integration tests via PGlite green (schema+paywall+rls+search suites)
- [x] Seed script: 51 workers/6 verticals, 6 employers across tiers (active/past_due/expired/free), threads, reviews, 2 flagged multi-account cases
- [x] Auth flows: signup/login/logout server actions + pages, role routing, device fingerprint at signup

## P2 — Worker onboarding + KYC + trust score  ✅ DONE
- [x] Worker profile editor (headline/city/bio/rates/skills picker/PII/hide), completeness meter
- [x] KYC: hosted-flow start → /kyc/simulate (mock hosted page) → signed webhook → decision stored (no raw CNIC) → trust recompute → result email
- [x] Trust breakdown visible to worker (kyc page) + admin (trust inspector)

## P3 — Employer + Stripe(mock) + subscriptions  ✅ DONE
- [x] Employer overview (plan/quota/renewal), billing page, checkout via /billing/mock-checkout (same signed-webhook path as Stripe), customer portal action
- [x] Webhook /api/webhooks/stripe → subscriptions sync (quota from config, NOT entitlements)

## P4 — Paywall/quota RLS + gated messaging  ✅ DONE (proven in P1 tests)
- [x] ContactWorker CTA → open_contact RPC → paywall reasons surfaced with upsell
- [x] Messaging UI: thread list + conversation + composer; worker can always reply
- [x] Integration proofs green: free/expired/past_due/over-quota BLOCKED; active in-quota ALLOWED; decrement+reset+idempotency; no direct-INSERT back door

## P5 — Search + public SEO  ✅ DONE
- [x] search_workers SQL fn (weighted tsvector + pg_trgm fuzzy + filters) behind SearchProvider; 8 integration tests incl. RLS visibility
- [x] /talent search w/ filters+pagination; SSR public profiles (ProfilePage+Person JSON-LD, @id per worker); category pages (ItemList JSON-LD, unique counts/rates)
- [x] Thin-page noindex (incomplete/unverified profiles; categories <5 workers), sitemap (indexable-only), robots

## P6 — Reviews + anti-fraud + admin  ✅ DONE
- [x] ReviewForm (contact-gated by RLS), feeds trust; upsert per (employer,worker)
- [x] Device/IP fingerprint at signup + face-dedup flagging → open flags in admin queue; flag-not-ban
- [x] Admin: review queue w/ stats, user search + trust inspector + hide/suspend/reinstate (confirm dialogs), review moderation, subscription viewer w/ usage, email log + resend, audit log. All actions audited.

## P7 — Email  ✅ DONE
- [x] 7 React Email templates; sends wired at: signup (worker/employer welcome), KYC result, checkout receipt, dunning, new message; all recorded in email_log; render-tested

## P8 — Full test pass + QA + docs + CI
- [~] E2E specs (Playwright) — being written; run in CI (needs Docker/Supabase)
- [ ] QA_REPORT.md, README (live wiring, NADRA limitation), final verification sweep

## CURRENT STATUS
**39 unit + 39 integration = 78 tests green.** Typecheck/lint/build clean. All product surface built.
Next action: e2e specs → QA_REPORT.md → README → final full verification → done.
