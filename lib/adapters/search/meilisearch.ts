/**
 * Meilisearch search provider (opt-in via SEARCH_PROVIDER=meilisearch). Same interface as Postgres
 * so callers don't change. Configure `workers` index filterable attributes:
 * [verticalSlugs, skills, city, englishLevel, rateType, trustScore, isHidden]. Only constructed
 * when selected. Re-check https://www.meilisearch.com/docs before enabling.
 */
import { requireEnv } from "@/lib/config/env";
import type {
  SearchProvider,
  SearchFilters,
  SearchResult,
  WorkerSearchDoc,
} from "@/lib/adapters/types";

const INDEX = "workers";

export class MeiliSearchProvider implements SearchProvider {
  readonly name = "meilisearch";
  private host = requireEnv("MEILISEARCH_HOST").replace(/\/$/, "");
  private key = requireEnv("MEILISEARCH_KEY");

  private headers() {
    return { "content-type": "application/json", Authorization: `Bearer ${this.key}` };
  }

  async indexWorker(doc: WorkerSearchDoc): Promise<void> {
    const res = await fetch(`${this.host}/indexes/${INDEX}/documents`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify([doc]),
    });
    if (!res.ok) throw new Error(`Meili index failed: ${res.status}`);
  }

  async removeWorker(id: string): Promise<void> {
    await fetch(`${this.host}/indexes/${INDEX}/documents/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: this.headers(),
    });
  }

  async search(query: string, filters: SearchFilters): Promise<SearchResult> {
    const filter: string[] = ["isHidden = false"];
    if (filters.verticalSlug) filter.push(`verticalSlugs = "${filters.verticalSlug}"`);
    if (filters.skillSlug) filter.push(`skills = "${filters.skillSlug}"`);
    if (filters.city) filter.push(`city = "${filters.city}"`);
    if (filters.englishLevel) filter.push(`englishLevel = "${filters.englishLevel}"`);
    if (filters.rateType) filter.push(`rateType = "${filters.rateType}"`);
    if (filters.minTrust) filter.push(`trustScore >= ${filters.minTrust}`);
    if (filters.rateMax) filter.push(`rateAmount <= ${filters.rateMax}`);

    const res = await fetch(`${this.host}/indexes/${INDEX}/search`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        q: query || "",
        filter,
        limit: filters.limit ?? 20,
        offset: filters.offset ?? 0,
      }),
    });
    if (!res.ok) throw new Error(`Meili search failed: ${res.status}`);
    const body = (await res.json()) as { hits: WorkerSearchDoc[]; estimatedTotalHits: number };
    return { items: body.hits ?? [], total: body.estimatedTotalHits ?? 0 };
  }
}
