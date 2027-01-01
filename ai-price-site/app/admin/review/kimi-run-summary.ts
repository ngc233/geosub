// Only this run's own counts can be attributed to the overseas app. Nearby
// legacy observations and published prices belong to a different listing.
type KimiRunSummary = {
  collection_outcome?: "kimi_review_only" | "kimi_us_plus_pending" | "kimi_us_plus_stability" | "partial_success" | "no_matching_prices" | "kimi_repair_skipped";
  matched_items?: number;
  matched_storefronts?: number;
  admitted_items?: number;
  admitted_storefronts?: number;
  candidate_items?: number;
  candidate_storefronts?: number;
  observed_count?: number;
  pending_observation_count?: number;
  approved_observation_count?: number;
  rejected_observation_count?: number;
  ignored_observation_count?: number;
  anomaly_observation_count?: number;
  published_price_count?: number;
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
  const stability = payload.collection_outcome === "kimi_us_plus_stability";
  const admission = payload.collection_outcome === "kimi_us_plus_pending" || partial || stability;
  if (payload.app_store_id !== "6826112518") return admission ? {} : null;
  if (status === "skipped" && payload.collection_outcome === "kimi_repair_skipped"
    && payload.review_only === true && payload.publication_eligible === false) {
    return { collection_outcome: "kimi_repair_skipped" };
  }
  if (payload.publication_eligible !== stability || payload.developer_id !== "6825736926"
    || (!stability && payload.published_price_count !== 0)) return {};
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
  const counts = {
    matched_items: items, matched_storefronts: stores, observed_count: inserted,
    admitted_items: admitted, admitted_storefronts: 1, candidate_items: candidates, candidate_storefronts: markets,
  };
  if (!stability) return {
    ...counts, collection_outcome: partial ? "partial_success" : "kimi_us_plus_pending",
    ignored_observation_count: inserted, anomaly_observation_count: inserted,
  };

  // Only the runner's scoped review receipt can prove a publication.
  const review = payload.review_outcome;
  if (payload.approval_id !== "APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE" || payload.auto_review_status !== "succeeded"
    || typeof payload.scheduled_run_id !== "string" || !payload.scheduled_run_id.trim()
    || !review || typeof review !== "object" || Array.isArray(review)) return {};
  const { observed_count, approved_count, pending_stability_count, rejected_count, ignored_count,
    anomaly_count, published_price_count, verified_country_codes: countries } = review as Record<string, unknown>;
  const valid = (value: unknown): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= inserted;
  if (observed_count !== inserted || published_price_count !== payload.published_price_count
    || !valid(published_price_count) || !valid(approved_count) || !valid(pending_stability_count)
    || !valid(rejected_count) || !valid(ignored_count) || !valid(anomaly_count)
    || !Array.isArray(countries) || (published_price_count ? countries.length !== 1 || countries[0] !== "US" : countries.length !== 0)
    || approved_count + pending_stability_count + rejected_count + ignored_count > inserted) return {};
  return {
    ...counts, collection_outcome: "kimi_us_plus_stability", published_price_count,
    pending_observation_count: pending_stability_count, approved_observation_count: approved_count,
    rejected_observation_count: rejected_count, ignored_observation_count: ignored_count,
    anomaly_observation_count: anomaly_count,
  };
}
