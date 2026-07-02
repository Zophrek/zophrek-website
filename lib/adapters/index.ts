/**
 * Adapter factory — the ONLY place env decides mock vs real. Business logic imports these getters,
 * never a concrete implementation. In SERVICES_MODE=mock every getter returns a mock (see env.ts).
 */
import {
  kycProvider,
  paymentsProvider,
  emailProvider,
  searchProvider,
} from "@/lib/config/env";
import type {
  KycProvider,
  PaymentsProvider,
  EmailProvider,
  SearchProvider,
} from "@/lib/adapters/types";

import { MockKycProvider } from "@/lib/adapters/kyc/mock";
import { DiditKycProvider } from "@/lib/adapters/kyc/didit";
import { ShuftiKycProvider } from "@/lib/adapters/kyc/shufti";

import { MockPaymentsProvider } from "@/lib/adapters/payments/mock";
import { StripePaymentsProvider } from "@/lib/adapters/payments/stripe";

import { MockEmailProvider } from "@/lib/adapters/email/mock";
import { ResendEmailProvider } from "@/lib/adapters/email/resend";

import { PostgresSearchProvider, type RpcClient } from "@/lib/adapters/search/postgres";
import { MeiliSearchProvider } from "@/lib/adapters/search/meilisearch";

export function getKycProvider(): KycProvider {
  switch (kycProvider()) {
    case "didit":
      return new DiditKycProvider();
    case "shufti":
      return new ShuftiKycProvider();
    default:
      return new MockKycProvider();
  }
}

export function getPaymentsProvider(): PaymentsProvider {
  switch (paymentsProvider()) {
    case "stripe":
      return new StripePaymentsProvider();
    default:
      return new MockPaymentsProvider();
  }
}

export function getEmailProvider(): EmailProvider {
  switch (emailProvider()) {
    case "resend":
      return new ResendEmailProvider();
    default:
      return new MockEmailProvider();
  }
}

/**
 * Search needs a DB client for the Postgres impl (it calls the search_workers RPC). Callers in a
 * server context pass their Supabase server client. Meilisearch ignores it.
 */
export function getSearchProvider(client: RpcClient): SearchProvider {
  if (searchProvider() === "meilisearch") return new MeiliSearchProvider();
  return new PostgresSearchProvider(client);
}

export type { KycProvider, PaymentsProvider, EmailProvider, SearchProvider };
