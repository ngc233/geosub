// Only this run's own counts can be attributed to the overseas app. Nearby
// legacy observations and published prices belong to a different listing.
type KimiRunSummary = {
  collection_outcome?: "kimi_review_only" | "kimi_us_plus_pending" | "partial_success" | "no_matching_prices" | "kimi_repair_skipped";
  matched_items?: number;
  matched_storefronts?: number;
  admitted_items?: number;
  admitted_storefronts?: number;
  candidate_items?: number;
  candidate_storefronts?: number;
  observed_count?: number;
  ignored_observation_count?: number;
  anomaly_observation_count?: number;
};

export function kimiRunSummary(
  product: string | null, kind: string | null, status: string, raw: unknown,
): KimiRunSummary | null {
  if (product !== "kimi" || kind !== "app_store" || !raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const payload = raw as Record<string,unknown>;
  const noMatches = payload.collection_outcome === "no_matching_prices" && status === "failed";
  if (payload.app_store_id === "6474233312" && noMatches) return { collection_outcome: "no_matching_prices" };
  // A non-US retry must not erase the US observations already committed.
  const partial = payload.collection_outcome === "partial_success" && status === "failed" && payload.review_only === false;
  const admission = payload.collection_outcome === "kimi_us_plus_pending" || partial;
  if (payload.app_store_id !== "6826112518") return admission ? {} : null;
  if (status === "skipped" && payload.collection_outcome === "kimi_repair_skipped"
    && payload.review_only === true && payload.publication_eligible === false) {
    return { collection_outcome: "kimi_repair_skipped" };
  }
  if (payload.publication_eligible !== false || payload.developer_id !== "6825736926"
    || payload.published_price_count !== 0) return {};
  if (!admission && (payload.review_only !== true || payload.inserted_observation_count !== 0)) return {};
  const { matched_items: items, matched_storefronts: stores } = payload;
  if (noMatches && items === 0 && stores === 0) return { collection_outcome: "no_matching_prices" };
  if ((!partial && status !== "succeeded")
    || typeof stores !== "number" || !Number.isInteger(stores) || stores < 1 || stores > (partial ? 38 : 39)
    || typeof items !== "number" || !Number.isInteger(items) || items < stores || items > 8 * stores) return {};
  if (!admission) return payload.collection_outcome === "kimi_review_only"
    ? { collection_outcome: "kimi_review_only", matched_items: items, matched_storefronts: stores } : {};

  const { admitted_items: admitted, candidate_items: candidates, candidate_storefronts: markets, inserted } = payload;
  if (payload.bundle_id !== "com.moonshot.kimichat-oversea" || payload.review_only !== false
    || payload.review_state !== "pending_review" || payload.admitted_storefronts !== 1
    || (admitted !== 1 && admitted !== 2) || typeof candidates !== "number" || candidates !== items - admitted
    || typeof markets !== "number" || (markets !== stores && markets !== stores - 1)
    || candidates < markets || candidates > 8 * markets
    || typeof inserted !== "number" || !Number.isInteger(inserted) || inserted < 0 || inserted > admitted
    || payload.skipped !== admitted - inserted || payload.inserted_observation_count !== inserted
    || payload.skipped_observation_count !== payload.skipped) return {};
  return {
    collection_outcome: partial ? "partial_success" : "kimi_us_plus_pending", matched_items: items, matched_storefronts: stores,
    admitted_items: admitted, admitted_storefronts: 1, candidate_items: candidates, candidate_storefronts: markets,
    observed_count: inserted, ignored_observation_count: inserted, anomaly_observation_count: inserted,
  };
}
