/**
 * Postgres search provider (default). The heavy lifting lives in the SQL function `search_workers`
 * (tsvector + GIN full-text with pg_trgm fuzzy fallback and filters) so it works identically from
 * the app (Supabase RPC) and from integration tests (direct call). Indexing is a no-op here: the
 * `workers.search_tsv` column is maintained by a DB trigger.
 */
import type { SearchProvider, SearchFilters, SearchResult } from "@/lib/adapters/types";

/** Minimal shape we need from a Supabase-like client. */
export interface RpcClient {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): Promise<{ data: unknown; error: { message: string } | null }>;
}

export class PostgresSearchProvider implements SearchProvider {
  readonly name = "postgres";
  constructor(private client: RpcClient) {}

  // search_tsv is trigger-maintained; nothing to push to an external index.
  async indexWorker(): Promise<void> {}
  async removeWorker(): Promise<void> {}

  async search(query: string, filters: SearchFilters): Promise<SearchResult> {
    const { data, error } = await this.client.rpc("search_workers", {
      q: query?.trim() || "",
      p_vertical: filters.verticalSlug ?? null,
      p_skill: filters.skillSlug ?? null,
      p_city: filters.city ?? null,
      p_min_trust: filters.minTrust ?? 0,
      p_english: filters.englishLevel ?? null,
      p_rate_type: filters.rateType ?? null,
      p_rate_max: filters.rateMax ?? null,
      p_limit: filters.limit ?? 20,
      p_offset: filters.offset ?? 0,
    });
    if (error) throw new Error(`search_workers RPC failed: ${error.message}`);
    const result = (data ?? { items: [], total: 0 }) as SearchResult;
    return { items: result.items ?? [], total: result.total ?? 0 };
  }
}
