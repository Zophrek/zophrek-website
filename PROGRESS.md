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

## P1 — Auth + data model + RLS + seed
- [ ] Migrations: profiles, workers, employers, skills, subscriptions, contact_usage, contacts, threads, messages, reviews, fraud_signals, email_log, audit_log
- [ ] RLS policies on every table (documented in docs/rls.md)
- [ ] `open_contact()` SECURITY DEFINER fn (atomic quota check+increment+thread)
- [ ] Seed script (~50 workers, employers across tiers, threads, reviews, flagged cases)
- [ ] Auth flows (signup/login, role routing)
- [ ] RLS integration tests via PGlite green

## P2 — Worker onboarding + KYC + trust score
- [ ] Worker profile CRUD + photo upload
- [ ] KYC hosted-flow start → webhook → store decision (no raw CNIC)
- [ ] Trust score recompute on events; admin breakdown

## P3 — Employer + Stripe(mock) + subscriptions
- [ ] Employer org, plan selection, checkout (mock), customer portal
- [ ] Webhook → subscriptions table sync

## P4 — Paywall/quota RLS + gated messaging (HIGHEST RISK)
- [ ] `open_contact` enforcement + messaging RLS
- [ ] Integration proofs: free/expired/over-quota BLOCKED; active in-quota ALLOWED; decrement+reset correct

## P5 — Search + public SEO profiles/category pages + JSON-LD
- [ ] Postgres FTS (tsvector+GIN) + pg_trgm behind SearchProvider
- [ ] Public SSR profiles + category pages, ProfilePage/Person + ItemList JSON-LD
- [ ] Thin pages noindexed (<5 workers), sitemap.xml + robots.txt

## P6 — Reviews + anti-fraud/multi-account + admin
- [ ] Reviews (only prior-contact employers), feeds trust score
- [ ] Device/IP fingerprint + face-dedup flagging → admin queue (no auto-ban)
- [ ] Admin dashboard

## P7 — Email
- [ ] All transactional templates + email_log asserts

## P8 — Full test pass + QA + docs + CI
- [ ] QA_REPORT.md, docs complete, CI config green
- [ ] README: flip to live, NADRA limitation + future BYO-Verisys

## CURRENT STATUS
Phase: **P0 done, starting P1**. Foundation solid: 39 unit tests green, typecheck+lint+build clean.
Next action: write migrations (tables + RLS + open_contact) → PGlite supabase shim test harness →
RLS integration tests → seed script → auth pages.
