# Deploy (Vercel + Supabase)

> Do not deploy to production without the owner's explicit go-ahead. This is a runbook, not an action.

## 1. Supabase (data)
1. Create a production project.
2. Link + push migrations: `supabase link --project-ref <ref>` then `supabase db push`.
3. Create Storage bucket `avatars` (migration handles policies).
4. Grab `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
5. Set Auth → URL config → Site URL = your production origin; add redirect URLs.

## 2. Stripe
- Create 3 monthly Prices; put ids in `STRIPE_PRICE_*`.
- Add webhook → `https://<domain>/api/webhooks/stripe`; copy signing secret to `STRIPE_WEBHOOK_SECRET`.

## 3. KYC (Didit) + Email (Resend)
- Didit: create the full-bundle workflow, set `DIDIT_*`, webhook → `/api/webhooks/kyc`.
- Resend: verify sending domain, set `RESEND_API_KEY` + `EMAIL_FROM`.

## 4. Vercel (frontend)
1. Import the repo. Framework preset: Next.js.
2. Set all env vars from `docs/env.md`. Set `SERVICES_MODE=live` and each `*_PROVIDER`.
3. `NEXT_PUBLIC_SITE_URL=https://<domain>`.
4. Deploy. Verify webhooks receive events (Stripe/Didit dashboards).

## 5. Post-deploy checks
- Public profile renders with JSON-LD (view-source). `/sitemap.xml` + `/robots.txt` resolve.
- A test employer can subscribe (real Stripe test mode first), open a contact within quota, message.
- Admin can log in and see the KYC/fraud queue.

## DNS
Point the apex/subdomain to Vercel per its dashboard instructions. **Owner action only.**
