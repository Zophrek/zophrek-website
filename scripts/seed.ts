/**
 * Seed realistic demo data (mock mode): ~50 workers across 6 verticals with varied KYC/trust
 * states, employers on different plan tiers (active/past_due/free), sample threads/messages,
 * reviews, and two intentionally flagged multi-account cases for the admin queue.
 *
 * Run: npm run seed   (needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY in .env.local)
 * Idempotent-ish: skips users whose email already exists.
 *
 * NOTE: deliberately self-contained — no lib/domain imports ("server-only" blocks plain Node).
 */
import { config as dotenv } from "dotenv";
dotenv({ path: ".env.local" });
dotenv({ path: ".env" });

import { createClient } from "@supabase/supabase-js";
import { computeTrustScore, profileCompleteness, type TrustSignals } from "../lib/trust/score";
import { VERTICALS } from "../lib/config/skills";
import { quotaForPlan, type PlanId } from "../lib/config/tiers";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;
if (!URL_ || !KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY. See docs/setup.md.");
  process.exit(1);
}
const db = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } });

const PASSWORD = "Password123!";
const DAY = 86_400_000;
const now = Date.now();

/* ------------------------------------------------------------------ data ---- */

const FIRST = ["Ahmed","Ayesha","Bilal","Fatima","Hassan","Hira","Imran","Khadija","Usman","Zainab","Ali","Mariam","Danish","Sana","Fahad","Rabia","Hamza","Nida","Kamran","Sadia","Talha","Amna","Waqas","Iqra","Shahzaib"];
const LAST = ["Khan","Ahmed","Malik","Hussain","Raza","Sheikh","Butt","Qureshi","Siddiqui","Chaudhry","Baig","Javed","Akhtar","Farooq","Abbasi"];
const CITIES = ["Karachi","Lahore","Islamabad","Rawalpindi","Faisalabad","Multan","Peshawar","Sialkot"];

const HEADLINES: Record<string, string[]> = {
  "virtual-assistant": [
    "Executive VA — inbox zero, calendar, and travel for busy founders",
    "Virtual assistant with 5+ years supporting US real-estate teams",
    "Detail-obsessed VA for research, data entry, and CRM upkeep",
  ],
  "ecommerce-ops": [
    "Shopify store manager — listings, apps, and order flow",
    "Amazon FBA specialist: PPC, listings, and inventory planning",
    "E-commerce ops for DTC brands — fulfilment and support",
  ],
  bookkeeping: [
    "QuickBooks-certified bookkeeper for US small businesses",
    "Xero bookkeeper — monthly close, AP/AR, and clean reconciliations",
    "Bookkeeper & payroll support for agencies and e-commerce",
  ],
  "customer-support": [
    "Customer support agent — Zendesk, 60+ WPM, US hours",
    "Bilingual support pro for SaaS — chat, email, and phone",
    "E-commerce support specialist: returns, disputes, reviews",
  ],
  development: [
    "Full-stack developer — React, Node, Postgres",
    "WordPress & WooCommerce developer for agencies",
    "Python developer — automation, scraping, and APIs",
  ],
  design: [
    "Brand & social designer — Figma and Adobe CC",
    "UI/UX designer for web and mobile apps",
    "Video editor & motion designer for YouTube brands",
  ],
};

const BIOS: Record<string, string> = {
  "virtual-assistant":
    "I keep founders out of their inbox. Over the past five years I have supported executives in the US and UK with calendar management, travel booking, meeting notes, and research. I work US East Coast hours, reply fast, and document everything in Notion so nothing falls through the cracks. Tools: Google Workspace, Notion, Asana, HubSpot, Calendly.",
  "ecommerce-ops":
    "I run day-to-day operations for e-commerce brands: product listings, inventory syncing, order issues, and marketplace hygiene across Shopify and Amazon. I have managed catalogs of 2,000+ SKUs, cut order-defect rates, and built repeatable SOPs the whole team can follow. Comfortable with Helium 10, Sellerboard, and ShipStation.",
  bookkeeping:
    "Bookkeeper with a CA-inter background and seven years of remote work for US small businesses. Monthly close, AP/AR, payroll support, and clean, audit-ready reconciliations in QuickBooks Online and Xero. I send a monthly management pack so you always know your numbers.",
  "customer-support":
    "Customer support specialist with 4+ years on Zendesk and Intercom for SaaS and e-commerce. I handle email, chat, and phone queues, keep CSAT above 95%, and write help-center articles that cut repeat tickets. Fluent English, neutral accent, and reliable fiber internet with power backup.",
  development:
    "Software engineer with 6 years of experience shipping web apps for startups in the US and EU. Frontend in React/Next.js, backend in Node and Postgres, deployed on Vercel and AWS. I write tested, documented code and communicate progress daily. Recent work: a booking platform, a Stripe-billed SaaS dashboard, and several API integrations.",
  design:
    "Designer helping brands look sharp everywhere: logos, brand kits, social templates, landing pages, and short-form video. I work in Figma and Adobe CC, deliver source files, and iterate fast. My clients include US coaching businesses, e-commerce brands, and two YouTube channels with 500k+ subscribers.",
};

/* --------------------------------------------------------------- helpers ---- */

async function createUser(
  email: string,
  role: "worker" | "employer",
  meta: Record<string, string>,
): Promise<string | null> {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { role, ...meta },
  });
  if (error) {
    if (/already/i.test(error.message)) return null; // idempotent re-run
    throw new Error(`createUser ${email}: ${error.message}`);
  }
  return data.user.id;
}

function pick<T>(arr: T[] | readonly T[], i: number): T {
  return arr[i % arr.length];
}

async function setTrust(workerId: string, signals: TrustSignals) {
  const t = computeTrustScore(signals);
  await db
    .from("workers")
    .update({ trust_score: t.score, trust_breakdown: t.components })
    .eq("id", workerId);
  return t.score;
}

/* ------------------------------------------------------------------ main ---- */

async function main() {
  console.log(`Seeding ${URL_} (mode: ${process.env.SERVICES_MODE ?? "mock"})…`);

  // --- skills from config ---
  for (const v of VERTICALS) {
    for (const s of v.subSkills) {
      await db.from("skills").upsert(
        { slug: s.slug, name: s.name, vertical_slug: v.slug },
        { onConflict: "slug" },
      );
    }
  }
  const { data: skillRows } = await db.from("skills").select("id, slug, vertical_slug");
  const skillsByVertical = new Map<string, { id: string; slug: string }[]>();
  for (const s of skillRows ?? []) {
    const list = skillsByVertical.get(s.vertical_slug as string) ?? [];
    list.push({ id: s.id as string, slug: s.slug as string });
    skillsByVertical.set(s.vertical_slug as string, list);
  }
  console.log(`  skills: ${skillRows?.length ?? 0}`);

  // --- admin ---
  const adminEmail = process.env.ADMIN_EMAIL || "admin@zophrek.com";
  const { data: adminUser, error: adminErr } = await db.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { role: "worker", full_name: "Zophrek Admin" },
  });
  if (!adminErr && adminUser) {
    await db.from("profiles").update({ role: "admin" }).eq("id", adminUser.user.id);
    // Admins aren't directory workers — remove the auto-created worker rows.
    await db.from("worker_contacts").delete().eq("worker_id", adminUser.user.id);
    await db.from("workers").delete().eq("id", adminUser.user.id);
    console.log(`  admin: ${adminEmail}`);
  } else {
    console.log(`  admin: ${adminEmail} (exists)`);
  }

  // --- workers: 8-9 per vertical ≈ 51 ---
  const workerIds: { id: string; vertical: string; i: number; name: string }[] = [];
  let n = 0;
  for (const v of VERTICALS) {
    const perVertical = v.slug === "virtual-assistant" ? 9 : 8;
    for (let k = 0; k < perVertical; k++) {
      const name = `${pick(FIRST, n)} ${pick(LAST, n * 3 + k)}`;
      const email =
        k === 0 && v.slug === "virtual-assistant"
          ? "worker.approved@example.com"
          : `worker.${v.slug.replace(/-/g, "")}.${k}@example.com`;
      const id = await createUser(email, "worker", { full_name: name });
      if (!id) { n++; continue; }
      workerIds.push({ id, vertical: v.slug, i: n, name });
      n++;
    }
  }
  console.log(`  workers created: ${workerIds.length}`);

  // --- flesh out worker profiles ---
  for (const w of workerIds) {
    const headline = pick(HEADLINES[w.vertical], w.i);
    const city = pick(CITIES, w.i);
    const rateType = w.i % 3 === 0 ? "monthly" : "hourly";
    const rateAmount = rateType === "hourly" ? 5 + (w.i % 20) : 400 + (w.i % 10) * 150;
    const englishLevels = ["conversational", "fluent", "fluent", "native"] as const;
    const english = pick(englishLevels, w.i);

    // KYC distribution: 60% approved, 15% pending, 10% declined, 15% none.
    const bucket = w.i % 20;
    const kyc =
      bucket < 12 ? "approved" : bucket < 15 ? "pending" : bucket < 17 ? "declined" : "none";
    const faceMatch = kyc === "approved" ? 0.85 + (w.i % 10) / 100 : kyc === "none" ? null : 0.45;
    const deviceRisk = (w.i % 10) / 20; // 0 .. 0.45

    await db
      .from("workers")
      .update({
        headline,
        city,
        bio: BIOS[w.vertical],
        rate_type: rateType,
        rate_amount: rateAmount,
        availability: w.i % 2 ? "Full-time, flexible hours" : "Part-time, 20 hrs/week",
        english_level: english,
        portfolio_links: w.vertical === "development" ? [`https://github.com/${w.name.toLowerCase().replace(/ /g, "")}`] : [],
        kyc_status: kyc,
        kyc_ref: kyc === "none" ? null : `seedref_${w.i}`,
        liveness_passed: kyc === "approved",
        face_match_score: faceMatch,
        device_risk_score: deviceRisk,
        face_dedup_group: `seed_face_${w.i}`,
        phone_verified: w.i % 2 === 0,
        created_at: new Date(now - (30 + w.i * 9) * DAY).toISOString(),
      })
      .eq("id", w.id);

    // contact PII
    await db
      .from("worker_contacts")
      .update({ phone: `+92 30${w.i % 10} ${1000000 + w.i * 7919}`, whatsapp: `+92 30${w.i % 10} ${1000000 + w.i * 7919}` })
      .eq("worker_id", w.id);

    // 3-5 skills from their vertical
    const pool = skillsByVertical.get(w.vertical) ?? [];
    const skills = pool.slice(0, 3 + (w.i % Math.max(1, pool.length - 2)));
    if (skills.length) {
      await db.from("worker_skills").upsert(
        skills.map((s) => ({ worker_id: w.id, skill_id: s.id, years: 1 + (w.i % 6) })),
        { onConflict: "worker_id,skill_id" },
      );
    }

    await setTrust(w.id, {
      kycStatus: kyc as TrustSignals["kycStatus"],
      livenessPassed: kyc === "approved",
      faceMatchScore: faceMatch,
      deviceRiskScore: deviceRisk,
      faceDedupClean: true,
      profileCompleteness: profileCompleteness({
        headline, bio: BIOS[w.vertical], city, photoPath: null,
        rateAmount, englishLevel: english, skillCount: skills.length,
      }),
      emailVerified: true,
      phoneVerified: w.i % 2 === 0,
      reviewCount: 0,
      avgRating: null,
      accountAgeDays: 30 + w.i * 9,
    });
  }
  console.log("  worker profiles fleshed out");

  // --- employers across tiers ---
  const employers: { email: string; company: string; plan: PlanId | null; status: string; expired?: boolean }[] = [
    { email: "employer.pro@example.com", company: "Brightline Commerce", plan: "pro", status: "active" },
    { email: "employer.starter@example.com", company: "Neat Books LLC", plan: "starter", status: "active" },
    { email: "employer.premium@example.com", company: "ScaleOps Agency", plan: "premium", status: "active" },
    { email: "employer.pastdue@example.com", company: "Lapsed Media", plan: "pro", status: "past_due" },
    { email: "employer.expired@example.com", company: "Oldtimer GmbH", plan: "starter", status: "active", expired: true },
    { email: "employer.overquota@example.com", company: "Maxed Out Ltd", plan: "starter", status: "active" },
    { email: "employer.free@example.com", company: "Curious Startup", plan: null, status: "none" },
  ];
  const employerIds = new Map<string, string>();
  for (const e of employers) {
    const id = await createUser(e.email, "employer", { company_name: e.company });
    if (!id) continue;
    employerIds.set(e.email, id);
    await db.from("employers").update({ stripe_customer_id: `cus_seed_${id.slice(0, 8)}` }).eq("id", id);
    if (e.plan) {
      const start = e.expired ? new Date(now - 45 * DAY) : new Date(now - 5 * DAY);
      const end = e.expired ? new Date(now - 15 * DAY) : new Date(now + 25 * DAY);
      await db.from("subscriptions").upsert(
        {
          employer_id: id,
          stripe_sub_id: `sub_seed_${id.slice(0, 8)}`,
          plan: e.plan,
          status: e.status,
          current_period_start: start.toISOString(),
          current_period_end: end.toISOString(),
          contact_quota: quotaForPlan(e.plan),
        },
        { onConflict: "employer_id" },
      );
    }
  }
  console.log(`  employers: ${employerIds.size}`);

  // Over-quota demo: quota of 1, already spent on the first worker → next contact is blocked.
  const overId = employerIds.get("employer.overquota@example.com");
  if (overId && workerIds[2]) {
    const { data: overSub } = await db
      .from("subscriptions")
      .select("current_period_start, current_period_end")
      .eq("employer_id", overId)
      .single();
    if (overSub?.current_period_start) {
      await db.from("subscriptions").update({ contact_quota: 1 }).eq("employer_id", overId);
      await db.from("contact_usage").upsert(
        {
          employer_id: overId,
          period_start: overSub.current_period_start,
          period_end: overSub.current_period_end,
          contacts_used: 1,
        },
        { onConflict: "employer_id,period_start" },
      );
      await db.from("contacts").upsert(
        { employer_id: overId, worker_id: workerIds[2].id, period_start: overSub.current_period_start },
        { onConflict: "employer_id,worker_id,period_start", ignoreDuplicates: true },
      );
      await db
        .from("threads")
        .upsert({ employer_id: overId, worker_id: workerIds[2].id }, { onConflict: "employer_id,worker_id", ignoreDuplicates: true });
    }
  }

  // --- contacts, threads, messages, reviews (service-role writes, mirroring open_contact) ---
  const proId = employerIds.get("employer.pro@example.com");
  const premiumId = employerIds.get("employer.premium@example.com");
  const contactPairs: { empId: string; workerIdx: number; review?: { rating: number; body: string } }[] = [
    { empId: proId!, workerIdx: 0, review: { rating: 5, body: "Ayesha reorganized our whole back office in two weeks. Fast, proactive, zero hand-holding." } },
    { empId: proId!, workerIdx: 3, review: { rating: 4, body: "Solid Shopify work and good communication across time zones." } },
    { empId: proId!, workerIdx: 10 },
    { empId: premiumId!, workerIdx: 1, review: { rating: 5, body: "Best bookkeeper we've worked with — clean month-end close, every month." } },
    { empId: premiumId!, workerIdx: 20 },
  ];
  let threadCount = 0;
  for (const c of contactPairs) {
    if (!c.empId || !workerIds[c.workerIdx]) continue;
    const workerId = workerIds[c.workerIdx].id;
    const { data: sub } = await db.from("subscriptions").select("current_period_start, current_period_end").eq("employer_id", c.empId).single();
    if (!sub?.current_period_start) continue;

    await db.from("contact_usage").upsert(
      { employer_id: c.empId, period_start: sub.current_period_start, period_end: sub.current_period_end, contacts_used: 0 },
      { onConflict: "employer_id,period_start", ignoreDuplicates: true },
    );
    const { error: cErr } = await db.from("contacts").insert({ employer_id: c.empId, worker_id: workerId, period_start: sub.current_period_start });
    if (!cErr) {
      // count the spend like open_contact would
      const { data: cu } = await db.from("contact_usage").select("contacts_used").eq("employer_id", c.empId).eq("period_start", sub.current_period_start).single();
      await db.from("contact_usage").update({ contacts_used: (cu?.contacts_used ?? 0) + 1 }).eq("employer_id", c.empId).eq("period_start", sub.current_period_start);
    }

    const { data: thread } = await db
      .from("threads")
      .upsert({ employer_id: c.empId, worker_id: workerId }, { onConflict: "employer_id,worker_id" })
      .select("id")
      .single();
    if (thread) {
      threadCount++;
      const { data: existing } = await db.from("messages").select("id").eq("thread_id", thread.id).limit(1);
      if (!existing?.length) {
        await db.from("messages").insert([
          { thread_id: thread.id, sender_id: c.empId, body: "Hi! We came across your profile and would love to talk about a long-term role. Are you available this week for a quick call?", created_at: new Date(now - 3 * DAY).toISOString() },
          { thread_id: thread.id, sender_id: workerId, body: "Hi, thanks for reaching out! Yes — I am available Tuesday to Thursday after 6pm PKT. Happy to share references as well.", created_at: new Date(now - 3 * DAY + 3600_000).toISOString() },
        ]);
      }
    }

    if (c.review) {
      await db.from("reviews").upsert(
        { employer_id: c.empId, worker_id: workerId, rating: c.review.rating, body: c.review.body },
        { onConflict: "employer_id,worker_id" },
      );
      // refresh that worker's trust with reviews included
      const { data: w } = await db.from("workers").select("*").eq("id", workerId).single();
      const { data: revs } = await db.from("reviews").select("rating").eq("worker_id", workerId).eq("is_hidden", false);
      const { count: skillCount } = await db.from("worker_skills").select("*", { count: "exact", head: true }).eq("worker_id", workerId);
      if (w) {
        await setTrust(workerId, {
          kycStatus: w.kyc_status, livenessPassed: w.liveness_passed,
          faceMatchScore: w.face_match_score, deviceRiskScore: w.device_risk_score,
          faceDedupClean: true,
          profileCompleteness: profileCompleteness({
            headline: w.headline, bio: w.bio, city: w.city, photoPath: w.photo_path,
            rateAmount: w.rate_amount, englishLevel: w.english_level, skillCount: skillCount ?? 0,
          }),
          emailVerified: true, phoneVerified: w.phone_verified,
          reviewCount: revs?.length ?? 0,
          avgRating: revs?.length ? revs.reduce((a, r) => a + (r.rating as number), 0) / revs.length : null,
          accountAgeDays: Math.floor((now - new Date(w.created_at).getTime()) / DAY),
        });
      }
    }
  }
  console.log(`  threads: ${threadCount}, reviews: ${contactPairs.filter((c) => c.review).length}`);

  // --- flagged multi-account cases for the admin queue ---
  // Case 1: two workers sharing a face-dedup group (same person, two profiles).
  const dupA = workerIds[5], dupB = workerIds[15];
  if (dupA && dupB) {
    await db.from("workers").update({ face_dedup_group: "seed_face_DUP1", is_flagged: true }).eq("id", dupA.id);
    await db.from("workers").update({ face_dedup_group: "seed_face_DUP1", is_flagged: true }).eq("id", dupB.id);
    await db.from("fraud_signals").insert({
      worker_id: dupB.id, face_dedup_group: "seed_face_DUP1", reason: "face_dedup_match",
      status: "open", risk: { matches: [dupA.id], note: "seeded demo case" },
    });
  }
  // Case 2: two workers signed up from the same device/IP.
  const devA = workerIds[8], devB = workerIds[22];
  if (devA && devB) {
    const hash = "seeddevicehash1234567890abcdef00";
    await db.from("fraud_signals").insert([
      { worker_id: devA.id, device_hash: hash, ip: "203.0.113.7", reason: "signup", status: "reviewed", risk: {} },
      { worker_id: devB.id, device_hash: hash, ip: "203.0.113.7", reason: "device_ip_match", status: "open", risk: { matches: [devA.id] } },
    ]);
    await db.from("workers").update({ is_flagged: true }).eq("id", devB.id);
  }
  console.log("  fraud demo cases: 2 (face-dedup pair, shared-device pair)");

  // --- sample email log entries so the admin email page has content ---
  await db.from("email_log").insert([
    { template: "worker_welcome", to_email: "worker.approved@example.com", vars: { name: "Ayesha" }, provider: "mock" },
    { template: "employer_welcome", to_email: "employer.pro@example.com", vars: { companyName: "Brightline Commerce" }, provider: "mock" },
  ]);

  console.log("\nSeed complete ✅");
  console.log(`  Admin:    ${adminEmail} / ${PASSWORD}`);
  console.log(`  Employer: employer.pro@example.com / ${PASSWORD} (Pro, active)`);
  console.log(`  Employer: employer.free@example.com / ${PASSWORD} (free)`);
  console.log(`  Worker:   worker.approved@example.com / ${PASSWORD}`);
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
