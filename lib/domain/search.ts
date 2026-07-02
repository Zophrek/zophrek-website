import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSearchProvider } from "@/lib/adapters";
import type { RpcClient } from "@/lib/adapters/search/postgres";
import type { SearchFilters, SearchResult } from "@/lib/adapters/types";

/** Search public workers via the configured provider (Postgres FTS by default). RLS keeps hidden/
 *  suspended workers out for anon + employer callers. */
export async function searchWorkers(query: string, filters: SearchFilters): Promise<SearchResult> {
  const supabase = await createClient();
  const provider = getSearchProvider(supabase as unknown as RpcClient);
  return provider.search(query, filters);
}

/** Count of indexable (public) workers in a vertical — drives category-page noindex for thin pages. */
export async function countWorkersInVertical(verticalSlug: string): Promise<number> {
  const { total } = await searchWorkers("", { verticalSlug, limit: 1 });
  return total;
}
