// A replacement probe cannot publish prices. Legacy prices observed by another
// job in the same time window cannot be attributed to this run.
type KimiRunSummary = {
  collection_outcome?: "kimi_review_only" | "no_matching_prices" | "kimi_repair_skipped";
  matched_items?: number;
  matched_storefronts?: number;
};

export function kimiRunSummary(
  product: string | null, kind: string | null, status: string, raw: unknown,
): KimiRunSummary | null {
  if (product !== "kimi" || kind !== "app_store" || !raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const payload = raw as Record<string,unknown>;
  const noMatches = payload.collection_outcome === "no_matching_prices" && status === "failed";
  if (payload.app_store_id === "6474233312" && noMatches) return { collection_outcome: "no_matching_prices" };
  if (payload.app_store_id !== "6826112518") return null;
  if (status === "skipped" && payload.collection_outcome === "kimi_repair_skipped"
    && payload.review_only === true && payload.publication_eligible === false) {
    return { collection_outcome: "kimi_repair_skipped" };
  }
  if (payload.review_only !== true || payload.publication_eligible !== false || payload.developer_id !== "6825736926"
    || payload.inserted_observation_count !== 0 || payload.published_price_count !== 0) return {};
  const { matched_items: items, matched_storefronts: stores } = payload;
  if (noMatches && items === 0 && stores === 0) return { collection_outcome: "no_matching_prices" };
  if (status !== "succeeded" || payload.collection_outcome !== "kimi_review_only"
    || typeof stores !== "number" || !Number.isInteger(stores) || stores < 1 || stores > 39
    || typeof items !== "number" || !Number.isInteger(items) || items < stores || items > 8 * stores) return {};
  return { collection_outcome: "kimi_review_only", matched_items: items, matched_storefronts: stores };
}
