// Apple storefront formats observed on Kimi's replacement listing. A bare $
// only identifies a currency together with a verified storefront. AR and KE
// actually list USD, not the country's default currency.
const commaDecimal = [".", ","];
const spacedThousands = [" ", ","];
const whole = [",", ""];
const wholeDots = [".", ""];
const markets = {
  US: ["USD", "$#"], CA: ["CAD", "$#"], MX: ["MXN", "$#"], BR: ["BRL", "R$#", commaDecimal],
  AR: ["USD", "USD#"], CL: ["CLP", "$#", wholeDots], CO: ["COP", "$#", commaDecimal],
  GB: ["GBP", "£#"], DE: ["EUR", "#€", commaDecimal], FR: ["EUR", "#€", commaDecimal],
  ES: ["EUR", "#€", commaDecimal], IT: ["EUR", "#€", commaDecimal], NL: ["EUR", "€#", commaDecimal],
  SE: ["SEK", "#kr", spacedThousands], NO: ["NOK", "#kr", commaDecimal], DK: ["DKK", "#kr", commaDecimal],
  CH: ["CHF", "CHF#"], PL: ["PLN", "#zł", spacedThousands], TR: ["TRY", "₺#", commaDecimal],
  JP: ["JPY", "¥#", whole], KR: ["KRW", "₩#", whole], TW: ["TWD", "NT$#"], SG: ["SGD", "S$#"],
  MY: ["MYR", "RM#"], TH: ["THB", "฿#"], ID: ["IDR", "Rp#"], PH: ["PHP", "₱#"],
  VN: ["VND", "#đ", wholeDots], IN: ["INR", "₹#", whole], PK: ["PKR", "Rs#"],
  AU: ["AUD", "$#"], NZ: ["NZD", "$#"], AE: ["AED", "AED#"], SA: ["SAR", "SAR#"],
  IL: ["ILS", "₪#"], ZA: ["ZAR", "R#"], EG: ["EGP", "EGP#"], NG: ["NGN", "₦#"], KE: ["USD", "USD#"],
};

export function isReviewStorePrice(countryCode, itemPriceText, parsedCurrency, parsedAmount) {
  if (typeof countryCode !== "string" || !Object.hasOwn(markets, countryCode) ||
      typeof itemPriceText !== "string" || itemPriceText.length > 64 ||
      !Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > Number.MAX_SAFE_INTEGER / 100) return false;
  const [currency, pattern, [group, decimal] = [",", "."]] = markets[countryCode];
  const [prefix, suffix] = pattern.split("#");
  const text = itemPriceText.replace(/[\u00a0\u202f]/g, " ").replace("￦", "₩").trim();
  if (currency !== parsedCurrency || !text.startsWith(prefix) || !text.endsWith(suffix)) return false;
  const value = text.slice(prefix.length, text.length - suffix.length).trim();
  if (countryCode === "ID") {
    const match = /^([1-9]\d{0,2})(?:,(\d{1,3}))? ?(ribu|juta)$/.exec(value);
    if (!match) return false;
    const [, units, fraction = "", magnitude] = match;
    return Number(units + fraction.padEnd(magnitude === "ribu" ? 3 : 6, "0")) === parsedAmount;
  }

  // Round-trip the shared parser's result; stripping unknown characters
  // would turn "19 29", "19% OFF" or a different currency into a price.
  const fixed = parsedAmount.toFixed(2);
  if (Number(fixed) !== parsedAmount) return false;
  const [units, cents] = fixed.split(".");
  const grouped = units.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const fraction = decimal && value.endsWith(decimal + cents) ? decimal + cents : "";
  if (!fraction && cents !== "00") return false;
  return value === units + fraction || value === grouped + fraction;
}

export function assertReviewCatalog(catalog) {
  const { plans: legacy, review_web: web, review_storefront: scope } = catalog ?? {};
  if (catalog?.app_store_id !== "6474233312" || scope?.app_store_id !== "6826112518" ||
      scope.developer_id !== "6825736926" || scope.seller !== "NOVASCENT PRIVATE LIMITED" ||
      scope.bundle_id !== "com.moonshot.kimichat-oversea" ||
      !Array.isArray(legacy) || !legacy.length || web?.review_only !== true || !Array.isArray(web.plans) ||
      !Array.isArray(scope.plans) || !Array.isArray(scope.country_codes) || scope.country_codes.length !== Object.keys(markets).length ||
      new Set(scope.country_codes).size !== scope.country_codes.length ||
      !scope.country_codes.every(code => typeof code === "string" && Object.hasOwn(markets, code))) {
    throw new Error("Invalid review catalog or storefront scope.");
  }

  // Only these eight title/period pairs were observed. Exact matching is
  // intentional: a new title, including Go, needs its own Apple evidence.
  const expected = new Map();
  for (const title of ["Plus", "Pro", "Max", "Ultra"]) {
    const slug = "ios-" + title.toLowerCase();
    expected.set(slug, [title, "unknown"]);
    expected.set(slug + "-yearly", [title + " Annual Plan", "yearly"]);
  }
  const reserved = new Set();
  for (const plan of [...legacy, ...web.plans]) {
    if (typeof plan?.slug !== "string" || (plan.aliases !== undefined && !Array.isArray(plan.aliases))) {
      throw new Error("Malformed plan in review catalog.");
    }
    for (const text of [plan.slug, plan.name, ...(plan.aliases ?? [])]) {
      if (typeof text !== "string" || !text.trim()) throw new Error("Empty name or alias in review catalog.");
      reserved.add(text.trim().toLowerCase());
    }
  }
  for (const plan of scope.plans) {
    const pair = expected.get(plan?.slug);
    if (!pair || plan.review_only !== true || plan.billing_cycle !== pair[1] ||
        !Array.isArray(plan.aliases) || plan.aliases.length !== 1 || plan.aliases[0] !== pair[0] ||
        reserved.has(plan.slug) || reserved.has(pair[0].toLowerCase())) {
      throw new Error("Invalid or conflicting replacement plan in review catalog.");
    }
    expected.delete(plan.slug);
  }
  if (expected.size) throw new Error("Incomplete storefront review catalog.");

  // US period and purchase-flow evidence only applies to these exact IAPs.
  // Keep their global review aliases (including Plus with unknown period) intact.
  const admission = scope.observation_admission;
  if (admission?.country_code !== "US" || admission.billing_platform !== "ios" || admission.currency !== "USD" ||
      !Array.isArray(admission.plans) || admission.plans.length !== 2) {
    throw new Error("Invalid Kimi review admission scope.");
  }
  return ["ios-plus", "ios-plus-yearly"].map(slug => {
    const plan = scope.plans.find(p => p.slug === slug);
    const rule = admission.plans.find(p => p?.slug === slug);
    const monthly = slug === "ios-plus";
    const baselineCents = monthly ? 1900 : 18099;
    // Guard the baseline and the ±20% envelope, rounded inward to whole
    // cents. The actual amount always comes from the fresh storefront.
    if (!rule || rule.item_name !== plan.aliases[0] || rule.billing_cycle !== (monthly ? "monthly" : "yearly") ||
        rule.baseline_usd !== baselineCents / 100 ||
        rule.expected_usd_min !== Math.ceil(baselineCents * 4 / 5) / 100 ||
        rule.expected_usd_max !== Math.floor(baselineCents * 6 / 5) / 100) {
      throw new Error("Invalid Kimi review admission cycle, item or price range.");
    }
    return { ...plan, review_only: false, billing_cycle: rule.billing_cycle, rule };
  });
}

export function matchesReviewPlan(row, plan) {
  return ["review", "published"].includes(row?.status) && row.name === plan.name &&
    row.billing_cycle === plan.billing_cycle && row.sort_order === plan.sort_order;
}

// Called only after the Apple page's app, bundle, publisher and storefront
// have been verified. A missing DB plan never creates a plan or an observation.
export function admittedReviewItems(catalog, code, selected, plansBySlug) {
  const admitted = new Map();
  const plans = assertReviewCatalog(catalog);
  const scope = catalog.review_storefront.observation_admission;
  if (code !== scope.country_code) return admitted;
  for (const plan of plans) {
    const entry = selected.get(plan.slug);
    const row = plansBySlug.get(plan.slug);
    const { rule } = plan;
    if (!entry || !matchesReviewPlan(row, plan) || entry.planSpec.slug !== plan.slug ||
        entry.item.name !== rule.item_name || entry.currency !== scope.currency ||
        !Number.isFinite(entry.rawPrice) || entry.rawPrice < rule.expected_usd_min || entry.rawPrice > rule.expected_usd_max ||
        entry.priceSelection.variantCount !== 1 ||
        entry.priceSelection.billingCycle !== entry.planSpec.billing_cycle ||
        (entry.planSpec.billing_cycle !== "unknown" && entry.planSpec.billing_cycle !== rule.billing_cycle) ||
        entry.billingCycles?.some(period => period !== rule.billing_cycle)) continue;
    admitted.set(plan.slug, {
      ...entry,
      planSpec: plan,
      priceSelection: { ...entry.priceSelection, billingCycle: rule.billing_cycle },
    });
  }
  return admitted;
}

export const kimiApproval = "APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE";

// A CLI argument alone cannot designate a sample as scheduled. Check the
// dispatcher receipt inside the same transaction that writes US observations.
export async function assertScheduledReviewRun(client, runId, productId, sourceId) {
  const { rowCount } = await client.query(`
    SELECT r.id FROM collector_job_runs r JOIN collector_jobs j ON j.id = r.job_id
    WHERE r.id = $1::uuid AND r.status = 'running' AND r.collector_kind = 'app_store'
      AND r.raw_payload @> '{"state":"started","scheduled_sample":true}'::jsonb
      AND j.product_id = r.product_id AND r.product_id = $2
      AND j.source_id = r.source_id AND r.source_id = $3
      AND j.status = 'active' AND j.schedule IN ('daily_light', 'daily', 'weekly_full')
      AND (j.next_run_at IS NULL OR j.next_run_at <= r.started_at)
      AND j.job_config @> '{"collector_kind":"app_store","app_store_id":"6826112518","collector_runtime":"mjs"}'::jsonb
    FOR SHARE OF r, j`, [runId, productId, sourceId]);
  if (!rowCount) throw new Error("Missing active Kimi scheduled run.");
}

// The old hold is immutable. Only new scheduled evidence for the same US
// identities can coexist with it, including after the normal review publishes.
export async function assertIsolatedReviewHistory(client, planIds, catalog) {
  if (!planIds.length) return;
  const rules = assertReviewCatalog(catalog).map(plan => plan.rule);
  const { rows } = await client.query(`
    WITH bound AS (
      SELECT p.id, p.product_id, p.status, rule.*
      FROM plans p JOIN jsonb_to_recordset($2::jsonb) AS rule(
        slug text, item_name text, billing_cycle text, expected_usd_min numeric, expected_usd_max numeric
      ) ON rule.slug = p.slug
      WHERE p.id = ANY($1::uuid[])
    )
    SELECT EXISTS (
      SELECT 1 FROM bound p JOIN price_observations o ON o.plan_id = p.id
      LEFT JOIN countries c ON c.id = o.country_id
      LEFT JOIN price_sources s ON s.id = o.source_id
      WHERE (
        o.product_id = p.product_id AND c.code = 'US' AND o.currency = 'USD' AND
        s.source_key = 'apple-app-store' AND o.billing_platform = 'ios' AND o.price_type = 'list_price' AND
        o.raw_payload @> '{"app_store_id":"6826112518","developer_id":"6825736926",
          "bundle_id":"com.moonshot.kimichat-oversea"}'::jsonb AND
        o.raw_price BETWEEN p.expected_usd_min AND p.expected_usd_max AND o.converted_usd = o.raw_price AND
        o.raw_payload->>'item_name' = p.item_name AND o.raw_payload #>> '{raw_snapshot,billingCycle}' = p.billing_cycle AND
        ((o.status = 'ignored' AND o.anomaly_flag AND
          o.raw_payload @> '{"publication_eligible":false,"auto_review_reason_code":"kimi_publication_hold",
            "purchase_eligibility":"unknown"}'::jsonb)
         OR (NOT o.anomaly_flag AND o.source_level = 'A' AND o.confidence_score >= 80 AND
          o.raw_payload @> '{"publication_eligible":true,"purchase_eligibility":"confirmation_page_verified"}'::jsonb AND
          o.raw_payload->>'approval_id' = $3 AND o.raw_payload->>'scheduled_run_id' IS NOT NULL AND
          o.raw_payload->>'auto_review_reason_code' IS DISTINCT FROM 'kimi_publication_hold'))
      ) IS NOT TRUE
    ) OR EXISTS (
      SELECT 1 FROM bound p LEFT JOIN region_prices rp ON rp.plan_id = p.id
      WHERE (CASE WHEN rp.id IS NULL THEN p.status = 'review'
        ELSE p.status = 'published' AND rp.status = 'published' AND rp.data_quality = 'verified' AND
          rp.product_id = p.product_id AND rp.price_usd = rp.local_price AND EXISTS (
            SELECT 1 FROM price_observations o WHERE o.plan_id = rp.plan_id AND o.status = 'approved'
              AND o.country_id = rp.country_id AND o.source_id = rp.primary_source_id
              AND o.billing_platform = rp.billing_platform AND o.price_type = rp.price_type
              AND o.raw_price = rp.local_price AND o.currency = rp.currency
          ) END) IS NOT TRUE
    ) AS conflict`, [planIds, JSON.stringify(rules), kimiApproval]);
  if (rows[0].conflict) throw new Error("Kimi review plans contain unisolated observations or prices.");
}
