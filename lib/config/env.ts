/**
 * Central env parsing + provider resolution.
 *
 * Rule: `SERVICES_MODE=mock` (the default) forces EVERY external provider to its mock, so a dev/CI
 * build can never accidentally hit a paid API. `SERVICES_MODE=live` lets each `*_PROVIDER` choose,
 * defaulting to the real implementation. Search is independent of mode (Postgres works everywhere).
 */

export type ServicesMode = "mock" | "live";
export type KycProviderName = "didit" | "shufti" | "mock";
export type PaymentsProviderName = "stripe" | "mock";
export type EmailProviderName = "resend" | "mock";
export type SearchProviderName = "postgres" | "meilisearch";

function pick<T extends string>(
  val: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return val && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

const MODE: ServicesMode = pick(
  process.env.SERVICES_MODE,
  ["mock", "live"] as const,
  "mock",
);

// Canonical origin: explicit NEXT_PUBLIC_SITE_URL wins; on Vercel fall back to the deployment URL
// so links/JSON-LD/sitemap are correct without extra config; localhost otherwise.
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

export const env = {
  mode: MODE,
  isMock: MODE === "mock",
  siteUrl: SITE_URL.replace(/\/$/, ""),
  adminEmail: process.env.ADMIN_EMAIL || "admin@zophrek.com",
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
    secretKey: process.env.SUPABASE_SECRET_KEY || "",
  },
  kycMockSeed: process.env.KYC_MOCK_SEED || "zophrek",
  emailFrom: process.env.EMAIL_FROM || "Zophrek <no-reply@zophrek.com>",
  emailMockDir: process.env.EMAIL_MOCK_DIR || "",
} as const;

export function kycProvider(): KycProviderName {
  if (MODE === "mock") return "mock";
  return pick(process.env.KYC_PROVIDER, ["didit", "shufti", "mock"] as const, "didit");
}

export function paymentsProvider(): PaymentsProviderName {
  if (MODE === "mock") return "mock";
  return pick(process.env.PAYMENTS_PROVIDER, ["stripe", "mock"] as const, "stripe");
}

export function emailProvider(): EmailProviderName {
  if (MODE === "mock") return "mock";
  return pick(process.env.EMAIL_PROVIDER, ["resend", "mock"] as const, "resend");
}

export function searchProvider(): SearchProviderName {
  return pick(process.env.SEARCH_PROVIDER, ["postgres", "meilisearch"] as const, "postgres");
}

/** Throw with a clear message if a required var is missing. Used only by real adapters. */
export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `Missing required env var ${name}. It is needed for a 'live' adapter. ` +
        `Set it, or run in SERVICES_MODE=mock. See docs/env.md.`,
    );
  }
  return v;
}
