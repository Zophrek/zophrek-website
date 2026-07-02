# RLS & authorization — policies and the threats they defend

RLS is **the** security boundary. The UI and server actions are conveniences; every rule below is
enforced in Postgres and proven by `tests/integration/{rls,paywall}.test.ts` (run against real
Postgres via PGlite). `service_role` (webhook handlers, admin client, seed) bypasses RLS by design.

## Helper functions (SECURITY DEFINER, avoid RLS recursion)
- `is_admin()` — caller is an admin. Used across admin-gated policies.
- `is_employer()` — caller has an employer row.
- `has_contact(worker)` — caller (employer) has ever spent a contact on `worker`. Gates contact PII + reviews.

## profiles
- **select**: own row or admin. *Threat:* enumerating other users' identities.
- **update**: own row; `protect_profile_role` trigger prevents changing `role`. *Threat:* self-promotion to admin. (Also blocked in `handle_new_user`, which never honors `role=admin` from signup metadata.)

## workers  (public directory rows)
- **select**: `not is_hidden and not is_suspended` (public) OR own OR admin. *Threat:* hidden/suspended profiles leaking into public search.
- **update**: own or admin; `protect_worker_columns` trigger reverts `trust_score`, `kyc_*`, `liveness/face/device`, `is_flagged`, `is_suspended`, `slug`, `*_verified` for non-privileged callers. *Threat:* a worker faking a Verified badge / high trust / un-suspending themselves.

## worker_contacts  (sensitive PII: phone/whatsapp/email)
- Granted to **authenticated only** (anon has no privilege at all).
- **select**: worker (self) OR admin OR `has_contact(worker)`. *Threat:* the whole point — scraping worker contact details without paying. Only an employer who spent a contact (or the worker/admin) can read them.
- **write**: worker or admin.

## employers
- **select**: own or admin. `stripe_customer_id` change blocked by `protect_employer_columns`.
- `employer_public` view (id, company_name, website only) exposes non-sensitive company info to authenticated users for messaging display — never billing identifiers.

## subscriptions / contact_usage
- **select**: own employer or admin. **No user writes** — only the Stripe webhook (service_role) and `open_contact()` mutate these. *Threat:* an employer editing their own plan/quota/period. Proven: a direct `update contact_usage set contacts_used=0` affects 0 rows.

## contacts / threads  — the paywall
- **select**: participants (employer or worker) or admin.
- **NO insert policy.** The *only* way to create a contact/thread is `open_contact()` (SECURITY DEFINER). *Threat:* bypassing the quota by inserting a contact/thread directly — refused by RLS.

### `open_contact(worker)` — atomic paywall + quota enforcer
Runs as owner (bypasses RLS) but does its own authz. In one transaction it:
1. Requires an authenticated **employer** caller.
2. Requires a subscription with status `active|trialing` and `now()` within `[current_period_start, current_period_end)`.
3. Idempotent: if a contact already exists for `(employer, worker, period)`, returns the existing thread with **no new spend**.
4. Ensures + `FOR UPDATE`-locks the period's `contact_usage` row (serializes concurrent calls → no over-quota race).
5. If `contacts_used >= contact_quota`, raises `P0001`.
6. Otherwise increments usage, inserts the contact + thread, returns the thread id.

Blocks (raise `P0001`): no/inactive subscription, lapsed period, exhausted quota, suspended worker.

## messages
- **select/insert**: thread participants only; `sender_id = auth.uid()` enforced on insert. A worker may always reply to an existing thread; an employer only posts in threads they legitimately opened (a thread only exists after a paid contact). *Threat:* reading or injecting into strangers' conversations.

## reviews
- **select**: non-hidden (public) OR own OR admin.
- **insert**: `employer_id = auth.uid() AND has_contact(worker)`. *Threat:* fake reviews from employers who never engaged the worker.
- **update/delete**: own or admin (admins moderate via `is_hidden`).

## skills / worker_skills
- **skills.select**: public. Writes: service_role only.
- **worker_skills.select**: public (needed for profiles/search). Writes: own worker or admin.

## fraud_signals / email_log / audit_log
- **select**: admin only. Writes: service_role only. *Threat:* users seeing fraud flags, others' emails, or the audit trail.

## Storage (avatars bucket)
Public read; authenticated users may only write to a folder named by their own `auth.uid()`.
