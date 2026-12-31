-- Keep iOS price evidence monotonic. No historical data is rewritten.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION refresh_matching_app_store_prices()
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_refreshed_count INTEGER := 0;
  v_plan_ids UUID[];
BEGIN
  WITH matching_observations AS (
    SELECT DISTINCT ON (published.id)
      published.id AS region_price_id,
      published.plan_id,
      published.product_id, published.country_id, published.price_type,
      published.currency, published.local_price,
      observation.source_id,
      observation.observed_at,
      observation.converted_usd,
      observation.confidence_score,
      observation.parser_version
    FROM region_prices published
    JOIN price_observations observation
      ON observation.product_id = published.product_id
     AND observation.plan_id = published.plan_id
     AND observation.country_id = published.country_id
     AND observation.billing_platform = published.billing_platform
     AND observation.price_type = published.price_type
    WHERE published.status = 'published'
      AND published.billing_platform = 'ios'
      AND observation.billing_platform = 'ios'
      AND (
        observation.status = 'pending'
        OR (
          observation.status = 'ignored'
          AND observation.raw_payload ->> 'auto_review_reason_code' = 'superseded_by_published_price'
        )
      )
      AND COALESCE(observation.anomaly_flag, FALSE) = FALSE
      AND observation.observed_at > COALESCE(published.last_checked_at, '-infinity'::timestamptz)
      AND published.currency IS NOT DISTINCT FROM observation.currency
      AND published.local_price IS NOT DISTINCT FROM observation.raw_price
      AND observation.converted_usd IS NOT NULL
      AND observation.converted_usd >= 1
    ORDER BY published.id, observation.observed_at DESC, observation.created_at DESC
  ),
  refreshed AS (
    UPDATE region_prices published
    SET
      price_usd = matching.converted_usd,
      primary_source_id = COALESCE(matching.source_id, published.primary_source_id),
      confidence_score = GREATEST(published.confidence_score, matching.confidence_score),
      source_summary = 'Revalidated exact local App Store price: '
        || COALESCE(matching.parser_version, 'collector'),
      last_checked_at = matching.observed_at,
      updated_at = NOW()
    FROM matching_observations matching
    WHERE published.id = matching.region_price_id
      -- A concurrent approval can commit while this UPDATE waits for its
      -- row lock. Recheck the target against the exact price seen above.
      AND published.status = 'published' AND published.billing_platform = 'ios'
      AND (published.product_id, published.plan_id, published.country_id,
           published.price_type, published.currency, published.local_price)
        = (matching.product_id, matching.plan_id, matching.country_id,
           matching.price_type, matching.currency, matching.local_price)
      AND matching.observed_at > COALESCE(published.last_checked_at, '-infinity'::timestamptz)
    RETURNING published.plan_id
  )
  SELECT
    COUNT(*)::INTEGER,
    ARRAY_AGG(DISTINCT plan_id)
  INTO v_refreshed_count, v_plan_ids
  FROM refreshed;

  IF v_refreshed_count > 0 THEN
    WITH us_prices AS (
      SELECT DISTINCT ON (price.plan_id, price.price_type)
        price.plan_id,
        price.price_type,
        price.price_usd
      FROM region_prices price
      JOIN countries country ON country.id = price.country_id
      WHERE price.plan_id = ANY(v_plan_ids)
        AND price.status = 'published'
        AND price.billing_platform = 'ios'
        AND price.price_usd IS NOT NULL
        AND UPPER(country.code) = 'US'
      ORDER BY
        price.plan_id,
        price.price_type,
        price.last_checked_at DESC NULLS LAST,
        price.updated_at DESC
    )
    UPDATE region_prices target
    SET
      us_base_price = us.price_usd,
      diff_vs_us_percent = CASE
        WHEN us.price_usd = 0 THEN NULL
        ELSE ROUND(((target.price_usd - us.price_usd) / us.price_usd) * 100, 2)
      END,
      updated_at = NOW()
    FROM us_prices us
    WHERE target.plan_id = us.plan_id
      AND target.price_type = us.price_type
      AND target.status = 'published'
      AND target.billing_platform = 'ios'
      AND target.price_usd IS NOT NULL;
  END IF;

  RETURN v_refreshed_count;
END;
$$;

CREATE OR REPLACE FUNCTION approve_price_observation(p_observation_id UUID)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_observation price_observations%ROWTYPE;
  v_region_price_id UUID;
  v_us_country_id UUID;
  v_us_base_price NUMERIC;
  v_data_quality data_quality;
BEGIN
  -- The App Store batch holds this lock before locking its candidate observations.
  -- Use the same order for manual approvals, including the first US price for a plan.
  PERFORM pg_advisory_xact_lock(hashtextextended('geosub_app_store_stability_auto_review', 0));

  SELECT * INTO v_observation
  FROM price_observations
  WHERE id = p_observation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'price_observation % not found', p_observation_id;
  END IF;
  IF v_observation.status <> 'pending' THEN
    RAISE EXCEPTION 'price_observation % is not pending, current status: %',
      p_observation_id, v_observation.status;
  END IF;
  IF v_observation.product_id IS NULL OR v_observation.plan_id IS NULL
    OR v_observation.country_id IS NULL OR v_observation.raw_price IS NULL
    OR v_observation.currency IS NULL OR v_observation.converted_usd IS NULL THEN
    RAISE EXCEPTION 'price_observation % has incomplete required fields', p_observation_id;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM plans
    WHERE id = v_observation.plan_id AND product_id = v_observation.product_id
  ) THEN
    RAISE EXCEPTION 'price_observation % has a plan outside its product', p_observation_id;
  END IF;

  SELECT id INTO v_us_country_id FROM countries WHERE UPPER(code) = 'US' LIMIT 1;
  IF v_observation.country_id = v_us_country_id THEN
    v_us_base_price := v_observation.converted_usd;
  ELSE
    SELECT rp.price_usd INTO v_us_base_price
    FROM region_prices rp
    WHERE rp.product_id = v_observation.product_id
      AND rp.plan_id = v_observation.plan_id
      AND rp.country_id = v_us_country_id
      AND rp.billing_platform = v_observation.billing_platform
      AND rp.price_type = v_observation.price_type
      AND rp.status = 'published';
  END IF;

  v_data_quality := CASE
    WHEN v_observation.source_level = 'A' AND v_observation.confidence_score >= 80 THEN 'verified'::data_quality
    WHEN v_observation.confidence_score >= 60 THEN 'estimated'::data_quality
    ELSE 'pending_review'::data_quality
  END;

  INSERT INTO region_prices AS target (
    id, product_id, plan_id, country_id, billing_platform, price_type,
    local_price, currency, price_usd, us_base_price, diff_vs_us_percent,
    tax_note, source_summary, primary_source_id, confidence_score,
    data_quality, status, last_checked_at, published_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), v_observation.product_id, v_observation.plan_id, v_observation.country_id,
    v_observation.billing_platform, v_observation.price_type,
    v_observation.raw_price, v_observation.currency, v_observation.converted_usd,
    v_us_base_price, ROUND((v_observation.converted_usd - v_us_base_price) * 100 / NULLIF(v_us_base_price, 0), 2),
    CASE WHEN v_observation.tax_included = 'true' THEN 'Tax included.'
         WHEN v_observation.tax_included = 'false' THEN 'Tax excluded.'
    END,
    'Approved observation: ' || v_observation.source_level::TEXT || ' level, ' || COALESCE(v_observation.parser_version, 'manual'),
    v_observation.source_id, v_observation.confidence_score,
    v_data_quality, 'published', v_observation.observed_at, NOW(), NOW(), NOW()
  )
  ON CONFLICT (plan_id, country_id, billing_platform, price_type) DO UPDATE SET
    local_price = EXCLUDED.local_price,
    currency = EXCLUDED.currency,
    price_usd = EXCLUDED.price_usd,
    us_base_price = EXCLUDED.us_base_price,
    diff_vs_us_percent = EXCLUDED.diff_vs_us_percent,
    tax_note = EXCLUDED.tax_note,
    source_summary = EXCLUDED.source_summary,
    primary_source_id = EXCLUDED.primary_source_id,
    confidence_score = EXCLUDED.confidence_score,
    data_quality = EXCLUDED.data_quality,
    status = EXCLUDED.status,
    last_checked_at = EXCLUDED.last_checked_at,
    published_at = COALESCE(target.published_at, EXCLUDED.published_at),
    updated_at = NOW()
  WHERE target.product_id = EXCLUDED.product_id
    -- Check the locked target, including concurrent refreshes and manual approvals.
    AND (EXCLUDED.billing_platform <> 'ios' OR target.last_checked_at IS NULL
         OR target.last_checked_at <= EXCLUDED.last_checked_at)
  RETURNING id INTO v_region_price_id;

  IF NOT FOUND THEN
    IF v_observation.billing_platform = 'ios' AND EXISTS (
      SELECT 1 FROM region_prices rp
      WHERE rp.product_id = v_observation.product_id AND rp.plan_id = v_observation.plan_id
        AND rp.country_id = v_observation.country_id AND rp.billing_platform = 'ios'
        AND rp.price_type = v_observation.price_type AND rp.last_checked_at > v_observation.observed_at
    ) THEN
      RAISE EXCEPTION 'price_observation % is older than the current iOS price', p_observation_id;
    END IF;
    RAISE EXCEPTION 'price_observation % conflicts with a price owned by another product', p_observation_id;
  END IF;

  IF v_observation.country_id = v_us_country_id THEN
    UPDATE region_prices regional
    SET us_base_price = v_us_base_price,
        diff_vs_us_percent = ROUND((regional.price_usd - v_us_base_price) * 100 / NULLIF(v_us_base_price, 0), 2),
        updated_at = NOW()
    WHERE regional.product_id = v_observation.product_id
      AND regional.plan_id = v_observation.plan_id
      AND regional.country_id <> v_us_country_id
      AND regional.billing_platform = v_observation.billing_platform
      AND regional.price_type = v_observation.price_type
      AND regional.status = 'published'
      AND (regional.us_base_price, regional.diff_vs_us_percent) IS DISTINCT FROM
        (v_us_base_price, ROUND((regional.price_usd - v_us_base_price) * 100 / NULLIF(v_us_base_price, 0), 2));
  END IF;

  UPDATE price_observations
  SET status = 'approved',
      raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
        'approved_at', NOW()::TEXT, 'promoted_region_price_id', v_region_price_id::TEXT
      ),
      updated_at = NOW()
  WHERE id = v_observation.id;

  RETURN v_region_price_id;
END;
$$;

CREATE OR REPLACE FUNCTION run_app_store_stability_auto_review_unlocked(
  p_dry_run BOOLEAN DEFAULT TRUE,
  p_required_samples INTEGER DEFAULT 3,
  p_min_confidence INTEGER DEFAULT 80,
  p_max_sample_age_days INTEGER DEFAULT 14
)
RETURNS TABLE (
  run_id UUID,
  decision TEXT,
  reason_code TEXT,
  reason TEXT,
  product_slug TEXT,
  plan_slug TEXT,
  country_code TEXT,
  source_count INTEGER,
  platforms TEXT[],
  observation_count INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_run_id UUID;
  v_group RECORD;
  v_reason_code TEXT;
  v_reason TEXT;
  v_decision TEXT;
  v_checked_groups INTEGER := 0;
  v_auto_approved_count INTEGER := 0;
  v_manual_review_count INTEGER := 0;
  v_region_price_id UUID;
  v_observation_id UUID;
  v_observation_ids_to_approve UUID[];
  v_approved_before INTEGER;
  v_manual_before INTEGER;
  v_failed_groups INTEGER := 0;
  v_recover_clean_pair BOOLEAN;
  v_observation_status observation_status;
  v_current_checked_at TIMESTAMPTZ;
BEGIN
  IF p_required_samples < 2 THEN
    RAISE EXCEPTION 'p_required_samples must be at least 2';
  END IF;

  IF NOT p_dry_run THEN
    UPDATE price_observations observation
    SET
      status = 'ignored',
      raw_payload = COALESCE(observation.raw_payload, '{}'::jsonb) || jsonb_build_object(
        'ignored_at', NOW()::TEXT,
        'ignore_reason', 'Superseded by a newer or matching published App Store price.',
        'auto_review_rule', 'app_store_stability',
        'auto_review_decision', 'ignored',
        'auto_review_reason_code', 'superseded_by_published_price'
      ),
      updated_at = NOW()
    FROM region_prices published
    WHERE observation.status = 'pending'
      AND COALESCE(observation.anomaly_flag, FALSE) = FALSE
      AND observation.product_id = published.product_id
      AND observation.plan_id = published.plan_id
      AND observation.country_id = published.country_id
      AND observation.billing_platform = 'ios'
      AND published.billing_platform = 'ios'
      AND observation.price_type = published.price_type
      AND published.status = 'published'
      AND (
        published.last_checked_at >= observation.observed_at
        OR (
          published.currency IS NOT DISTINCT FROM observation.currency
          AND published.local_price IS NOT DISTINCT FROM observation.raw_price
          AND (
            published.price_usd IS NULL
            OR observation.converted_usd IS NULL
            OR published.price_usd = 0
            OR ABS((observation.converted_usd - published.price_usd) / published.price_usd) <= 0.02
          )
        )
      );
  END IF;

  INSERT INTO price_auto_review_runs (
    dry_run,
    min_sources,
    abs_usd_tolerance,
    percent_tolerance,
    max_change_percent
  )
  VALUES (
    p_dry_run,
    p_required_samples,
    0,
    0,
    100
  )
  RETURNING id INTO v_run_id;

  FOR v_group IN
    WITH candidate_groups AS (
      SELECT DISTINCT
        po.product_id,
        po.plan_id,
        po.country_id,
        po.billing_platform,
        po.price_type
      FROM price_observations po
      LEFT JOIN price_sources ps ON ps.id = po.source_id
      WHERE po.status = 'pending'
        AND po.billing_platform = 'ios'
        AND (
          po.source_level = 'A'
          OR ps.type = 'app_store'
        )
    ),
    ranked AS (
      SELECT
        po.*,
        ROW_NUMBER() OVER (
          PARTITION BY
            po.product_id,
            po.plan_id,
            po.country_id,
            po.billing_platform,
            po.price_type
          ORDER BY po.observed_at DESC, po.created_at DESC, po.id DESC
        ) AS sample_rank
      FROM price_observations po
      JOIN candidate_groups cg
        ON cg.product_id = po.product_id
       AND cg.plan_id = po.plan_id
       AND cg.country_id = po.country_id
       AND cg.billing_platform = po.billing_platform
       AND cg.price_type = po.price_type
      LEFT JOIN price_sources ps ON ps.id = po.source_id
      WHERE po.status IN (
          'pending',
          'approved'
        )
        AND po.billing_platform = 'ios'
        AND (
          po.source_level = 'A'
          OR ps.type = 'app_store'
        )
    ),
    latest_samples AS (
      SELECT *
      FROM ranked
      WHERE sample_rank <= p_required_samples
    ),
    grouped AS (
      SELECT
        ls.product_id,
        ls.plan_id,
        ls.country_id,
        ls.billing_platform,
        ls.price_type,
        ARRAY_AGG(ls.id ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC) AS observation_ids,
        (ARRAY_AGG(ls.id ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[1] AS latest_observation_id,
        ARRAY_AGG(ls.id ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC)
          FILTER (WHERE ls.status = 'pending') AS pending_observation_ids,
        (ARRAY_AGG(ls.converted_usd ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC)
          FILTER (WHERE ls.status = 'pending'))[1] AS latest_pending_usd,
        MAX(ls.observed_at) FILTER (WHERE ls.status = 'pending') AS latest_pending_at,
        COUNT(*) AS observation_count,
        COUNT(*) FILTER (WHERE ls.status = 'pending') AS pending_count,
        COUNT(DISTINCT ls.raw_price) AS raw_price_count,
        COUNT(DISTINCT ls.currency) AS currency_count,
        MIN(ls.confidence_score) AS min_confidence,
        MIN(ls.observed_at) AS oldest_observed_at,
        MAX(ls.observed_at) AS newest_observed_at,
        MIN(ls.raw_price) AS stable_raw_price,
        MIN(ls.currency) AS stable_currency,
        MIN(ls.converted_usd) AS min_converted_usd,
        MIN(ls.converted_usd) AS stable_converted_usd,
        (ARRAY_AGG(ls.raw_price ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[1] AS latest_raw_price,
        (ARRAY_AGG(ls.raw_price ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[2] AS second_raw_price,
        (ARRAY_AGG(ls.currency ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[1] AS latest_currency,
        (ARRAY_AGG(ls.currency ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[2] AS second_currency,
        (ARRAY_AGG(ls.converted_usd ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[1] AS latest_converted_usd,
        (ARRAY_AGG(ls.converted_usd ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[2] AS second_converted_usd,
        (ARRAY_AGG(COALESCE(ls.anomaly_flag, FALSE) ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[1] AS latest_has_anomaly,
        (ARRAY_AGG(COALESCE(ls.anomaly_flag, FALSE) ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC))[2] AS second_has_anomaly,
        (ARRAY_AGG(
          CASE
            WHEN COALESCE(ls.raw_payload #>> '{raw_snapshot,priceSelection,selectedCount}', '') ~ '^\d+$'
            THEN (ls.raw_payload #>> '{raw_snapshot,priceSelection,selectedCount}')::INTEGER
            ELSE 0
          END
          ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC
        ))[1] AS latest_modal_count,
        (ARRAY_AGG(
          CASE
            WHEN COALESCE(ls.raw_payload #>> '{raw_snapshot,priceSelection,runnerUpCount}', '') ~ '^\d+$'
            THEN (ls.raw_payload #>> '{raw_snapshot,priceSelection,runnerUpCount}')::INTEGER
            ELSE 0
          END
          ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC
        ))[1] AS latest_runner_up_count,
        (ARRAY_AGG(
          CASE
            WHEN COALESCE(ls.raw_payload #>> '{raw_snapshot,priceSelection,variantCount}', '') ~ '^\d+$'
            THEN (ls.raw_payload #>> '{raw_snapshot,priceSelection,variantCount}')::INTEGER
            ELSE 0
          END
          ORDER BY ls.observed_at DESC, ls.created_at DESC, ls.id DESC
        ))[1] AS latest_variant_count,
        BOOL_OR(COALESCE(ls.anomaly_flag, FALSE)) AS has_anomaly,
        STRING_AGG(DISTINCT NULLIF(ls.anomaly_reason, ''), ' ')
          FILTER (WHERE COALESCE(ls.anomaly_flag, FALSE)) AS anomaly_reason,
        BOOL_OR(
          price_text.explicit_usd
          AND ls.currency <> 'USD'
        ) AS has_usd_text_currency_mismatch,
        BOOL_OR(
          ls.currency = 'USD'
          AND NOT price_text.explicit_usd
          AND EXISTS (
            SELECT 1
            FROM countries currency_country
            WHERE currency_country.id = ls.country_id
              AND currency_country.currency <> 'USD'
          )
        ) AS has_local_dollar_parsed_as_usd,
        BOOL_OR(
          ls.product_id IS NULL
          OR ls.plan_id IS NULL
          OR ls.country_id IS NULL
          OR ls.raw_price IS NULL
          OR ls.currency IS NULL
          OR ls.converted_usd IS NULL
        ) AS has_incomplete
      FROM latest_samples ls
      CROSS JOIN LATERAL (
        SELECT COALESCE(ls.raw_payload -> 'raw_snapshot' ->> 'originalObservedPriceText',
                        ls.raw_payload ->> 'observed_price_text', '')
               ~* '(\mUSD\M|\mUS\s*\$)' AS explicit_usd
      ) price_text
      GROUP BY
        ls.product_id,
        ls.plan_id,
        ls.country_id,
        ls.billing_platform,
        ls.price_type
    ),
    review_groups AS (
      -- Recovery and modal consensus publish only the latest observation.
      -- An older, lower price must not mask an outlier in that replacement.
      SELECT grouped.*,
             CASE WHEN has_anomaly OR raw_price_count <> 1 OR currency_count <> 1
                  THEN latest_converted_usd ELSE stable_converted_usd END AS review_price_usd,
             -- Retain the stable minimum for lower bounds. Upper bounds also
             -- have to cover the final pending conversion, even if local prices match.
             CASE WHEN has_anomaly OR raw_price_count <> 1 OR currency_count <> 1
                  THEN latest_converted_usd ELSE latest_pending_usd END AS upper_review_price_usd
      FROM grouped
    )
    SELECT
      g.*,
      p.slug AS product_slug,
      pl.slug AS plan_slug,
      c.code AS country_code,
      COALESCE(peer_stats.peer_count, 0) AS peer_count,
      peer_stats.peer_median_usd,
      COALESCE(peer_stats.has_global_price_outlier, FALSE) AS has_global_price_outlier,
      COALESCE(order_guard.has_plan_order_conflict, FALSE) AS has_plan_order_conflict,
      order_guard.plan_order_conflict_reason
    FROM review_groups g
    JOIN products p ON p.id = g.product_id
    JOIN plans pl ON pl.id = g.plan_id
    JOIN countries c ON c.id = g.country_id
    LEFT JOIN LATERAL (
      WITH peer_latest AS (
        SELECT DISTINCT ON (peer.country_id)
          peer.converted_usd
        FROM price_observations peer
        LEFT JOIN price_sources peer_source ON peer_source.id = peer.source_id
        WHERE peer.product_id = g.product_id
          AND peer.plan_id = g.plan_id
          AND peer.country_id <> g.country_id
          AND peer.billing_platform = g.billing_platform
          AND peer.price_type = g.price_type
          AND peer.status IN ('pending', 'approved')
          AND peer.converted_usd IS NOT NULL
          AND peer.converted_usd >= 1
          AND COALESCE(peer.anomaly_flag, FALSE) = FALSE
          AND peer.observed_at >= NOW() - MAKE_INTERVAL(days => p_max_sample_age_days)
          AND (peer.source_level = 'A' OR peer_source.type = 'app_store')
        ORDER BY peer.country_id, peer.observed_at DESC, peer.created_at DESC
      ),
      peer_summary AS (
        SELECT
          COUNT(*)::INT AS peer_count,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY converted_usd)::NUMERIC AS peer_median_usd
        FROM peer_latest
      )
      SELECT
        peer_count,
        peer_median_usd,
        (
          peer_count >= 8
          AND peer_median_usd IS NOT NULL
          AND (
            g.review_price_usd < peer_median_usd * 0.2
            OR g.upper_review_price_usd > peer_median_usd * 3.5
          )
        ) AS has_global_price_outlier
      FROM peer_summary
    ) peer_stats ON TRUE
    LEFT JOIN LATERAL (
      WITH current_plan AS (
        SELECT CASE
          WHEN COALESCE(pl.sort_order, 0) > 0 THEN pl.sort_order
          WHEN LOWER(pl.slug) IN ('free', 'trial') THEN 0
          WHEN LOWER(pl.slug) IN ('go', 'lite', 'basic', 'mini') THEN 10
          WHEN LOWER(pl.slug) LIKE '%plus%' THEN 20
          WHEN LOWER(pl.slug) LIKE '%pro-5x%' THEN 30
          WHEN LOWER(pl.slug) = 'pro' AND LOWER(p.slug) = 'chatgpt' THEN 40
          WHEN LOWER(pl.slug) LIKE '%max%' THEN 45
          WHEN LOWER(pl.slug) LIKE '%team%' THEN 50
          ELSE 100
        END AS effective_rank
      ),
      sibling_latest AS (
        SELECT DISTINCT ON (sibling.plan_id)
          sibling_plan.slug,
          sibling.converted_usd,
          CASE
            WHEN COALESCE(sibling_plan.sort_order, 0) > 0 THEN sibling_plan.sort_order
            WHEN LOWER(sibling_plan.slug) IN ('free', 'trial') THEN 0
            WHEN LOWER(sibling_plan.slug) IN ('go', 'lite', 'basic', 'mini') THEN 10
            WHEN LOWER(sibling_plan.slug) LIKE '%plus%' THEN 20
            WHEN LOWER(sibling_plan.slug) LIKE '%pro-5x%' THEN 30
            WHEN LOWER(sibling_plan.slug) = 'pro' AND LOWER(p.slug) = 'chatgpt' THEN 40
            WHEN LOWER(sibling_plan.slug) LIKE '%max%' THEN 45
            WHEN LOWER(sibling_plan.slug) LIKE '%team%' THEN 50
            ELSE 100
          END AS effective_rank
        FROM price_observations sibling
        JOIN plans sibling_plan ON sibling_plan.id = sibling.plan_id
        LEFT JOIN price_sources sibling_source ON sibling_source.id = sibling.source_id
        WHERE sibling.product_id = g.product_id
          AND sibling.country_id = g.country_id
          AND sibling.plan_id <> g.plan_id
          AND sibling_plan.billing_cycle = pl.billing_cycle
          AND sibling.billing_platform = g.billing_platform
          AND sibling.price_type = g.price_type
          AND sibling.status IN ('pending', 'approved')
          AND sibling.converted_usd IS NOT NULL
          AND sibling.converted_usd >= 1
          AND COALESCE(sibling.anomaly_flag, FALSE) = FALSE
          AND sibling.observed_at >= NOW() - MAKE_INTERVAL(days => p_max_sample_age_days)
          AND (sibling.source_level = 'A' OR sibling_source.type = 'app_store')
        ORDER BY sibling.plan_id, sibling.observed_at DESC, sibling.created_at DESC
      )
      SELECT
        TRUE AS has_plan_order_conflict,
        FORMAT(
          'Plan price order looks inconsistent: %s is %s USD, while sibling plan %s is %s USD in the same country. This requires manual review.',
          pl.slug,
          ROUND(CASE WHEN current_plan.effective_rank < sibling_latest.effective_rank
                     THEN g.upper_review_price_usd ELSE g.review_price_usd END, 2),
          sibling_latest.slug,
          ROUND(sibling_latest.converted_usd, 2)
        ) AS plan_order_conflict_reason
      FROM sibling_latest
      CROSS JOIN current_plan
      WHERE sibling_latest.effective_rank <> current_plan.effective_rank
        AND (
          (current_plan.effective_rank > sibling_latest.effective_rank AND g.review_price_usd < sibling_latest.converted_usd * 0.75)
          OR (current_plan.effective_rank < sibling_latest.effective_rank AND g.upper_review_price_usd > sibling_latest.converted_usd * 1.25)
        )
      ORDER BY ABS(current_plan.effective_rank - sibling_latest.effective_rank) DESC
      LIMIT 1
    ) order_guard ON TRUE
    WHERE g.pending_count > 0
    ORDER BY p.slug, pl.slug, c.code
  LOOP
    v_approved_before := v_auto_approved_count;
    v_manual_before := v_manual_review_count;
    BEGIN
    v_checked_groups := v_checked_groups + 1;

    v_recover_clean_pair := v_group.observation_count >= 2
      AND COALESCE(v_group.latest_has_anomaly, FALSE) = FALSE
      AND COALESCE(v_group.second_has_anomaly, FALSE) = FALSE
      AND v_group.latest_raw_price IS NOT NULL
      AND v_group.latest_raw_price = v_group.second_raw_price
      AND v_group.latest_currency IS NOT NULL
      AND v_group.latest_currency = v_group.second_currency
      AND v_group.has_anomaly;

    IF v_group.has_incomplete THEN
      v_decision := 'manual_review';
      v_reason_code := 'incomplete_observation';
      v_reason := 'App Store observation is missing product, plan, country, raw price, currency, or USD conversion.';
    ELSIF v_group.has_anomaly AND NOT v_recover_clean_pair THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_observation_anomaly';
      v_reason := COALESCE(
        v_group.anomaly_reason,
        'The App Store collector flagged this observation as a hard anomaly, so it requires more automated evidence before publication.'
      );
    ELSIF v_group.observation_count < p_required_samples AND NOT v_recover_clean_pair THEN
      v_decision := 'manual_review';
      v_reason_code := 'waiting_for_more_app_store_samples';
      v_reason := FORMAT(
        'Only %s App Store observations are available. Need the latest %s samples to match before auto approval.',
        v_group.observation_count,
        p_required_samples
      );
    ELSIF v_group.oldest_observed_at < NOW() - MAKE_INTERVAL(days => p_max_sample_age_days) THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_samples_too_old';
      v_reason := FORMAT(
        'The latest %s App Store samples are older than %s days. Wait for fresh collection samples.',
        p_required_samples,
        p_max_sample_age_days
      );
    ELSIF v_group.min_confidence < p_min_confidence THEN
      v_decision := 'manual_review';
      v_reason_code := 'low_confidence';
      v_reason := FORMAT(
        'The lowest App Store confidence score is %s, below auto approval threshold %s.',
        v_group.min_confidence,
        p_min_confidence
      );
    ELSIF v_group.has_usd_text_currency_mismatch THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_currency_mismatch';
      v_reason := 'Original App Store price text explicitly indicates US dollars, but the observation currency is not USD.';
    ELSIF v_group.has_local_dollar_parsed_as_usd THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_local_dollar_parsed_as_usd';
      v_reason := 'Original App Store price text does not explicitly indicate US dollars, but the observation currency is USD for a non-USD country.';
    ELSIF v_group.min_converted_usd < 1 THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_price_suspiciously_low';
      v_reason := FORMAT(
        'App Store converted price is below 1 USD (%s USD). This may indicate currency or price-text parsing error, so it requires manual review.',
        v_group.min_converted_usd
      );
    ELSIF v_group.has_global_price_outlier THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_global_price_outlier';
      v_reason := FORMAT(
        'App Store converted price (%s USD) is far from the peer-country median (%s USD across %s countries). This may indicate parsing or currency conversion error.',
        ROUND(CASE WHEN v_group.upper_review_price_usd > v_group.peer_median_usd * 3.5
                   THEN v_group.upper_review_price_usd ELSE v_group.review_price_usd END, 2),
        ROUND(v_group.peer_median_usd, 2),
        v_group.peer_count
      );
    ELSIF v_group.has_plan_order_conflict THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_plan_order_conflict';
      v_reason := v_group.plan_order_conflict_reason;
    ELSIF v_recover_clean_pair THEN
      v_decision := 'auto_approve';
      v_reason_code := 'app_store_clean_pair_after_rule_fix';
      v_reason := FORMAT(
        'The latest 2 clean App Store samples match after parser/rule correction: %s %s. Auto approved and older conflicting samples are ignored.',
        v_group.latest_currency,
        v_group.latest_raw_price
      );
    ELSIF (v_group.raw_price_count <> 1 OR v_group.currency_count <> 1)
      AND COALESCE(v_group.latest_has_anomaly, FALSE) = FALSE
      AND COALESCE(v_group.latest_variant_count, 0) > 1
      AND COALESCE(v_group.latest_modal_count, 0) >= 2
      AND COALESCE(v_group.latest_modal_count, 0) > COALESCE(v_group.latest_runner_up_count, 0)
    THEN
      v_decision := 'auto_approve';
      v_reason_code := 'app_store_modal_price_consensus';
      v_reason := FORMAT(
        'The latest rendered App Store page contains multiple prices, but the selected price has page consensus: '
        '%s %s appears %s times vs runner-up %s. Auto approved and older conflicting samples are ignored.',
        v_group.latest_currency,
        v_group.latest_raw_price,
        v_group.latest_modal_count,
        v_group.latest_runner_up_count
      );
    ELSIF v_group.raw_price_count <> 1 OR v_group.currency_count <> 1 THEN
      v_decision := 'manual_review';
      v_reason_code := 'app_store_price_changed';
      v_reason := FORMAT(
        'The latest %s App Store original-currency prices are not consistent.',
        p_required_samples
      );
    ELSE
      v_decision := 'auto_approve';
      v_reason_code := 'app_store_three_sample_consensus';
      v_reason := FORMAT(
        'The latest %s App Store samples match: %s %s. Auto approved.',
        p_required_samples,
        v_group.stable_currency,
        v_group.stable_raw_price
      );
    END IF;

    -- A quarantined price can be newer than a late pending sample. Keep
    -- every sample in the gates above, but do not approve stale evidence.
    -- An already-approved recovery/modal winner still allows normal cleanup.
    IF v_decision = 'auto_approve' THEN
      SELECT rp.last_checked_at INTO v_current_checked_at
      FROM region_prices rp
      WHERE rp.product_id = v_group.product_id AND rp.plan_id = v_group.plan_id
        AND rp.country_id = v_group.country_id AND rp.billing_platform = v_group.billing_platform
        AND rp.price_type = v_group.price_type;

      IF v_group.latest_pending_at < v_current_checked_at
        AND (v_reason_code = 'app_store_three_sample_consensus'
             OR v_group.latest_observation_id = ANY(v_group.pending_observation_ids)) THEN
        v_decision := 'manual_review';
        v_reason_code := 'waiting_for_more_app_store_samples';
        v_reason := 'Pending App Store observations predate the current price. Wait for fresh evidence.';
      END IF;
    END IF;

    INSERT INTO price_auto_review_decisions (
      run_id,
      product_id,
      plan_id,
      country_id,
      price_type,
      decision,
      reason_code,
      reason,
      source_count,
      observation_ids,
      platforms,
      min_usd,
      max_usd,
      spread_usd,
      spread_percent
    )
    SELECT
      v_run_id,
      v_group.product_id,
      v_group.plan_id,
      v_group.country_id,
      v_group.price_type,
      v_decision,
      v_reason_code,
      v_reason,
      p_required_samples,
      v_group.observation_ids,
      ARRAY[v_group.billing_platform::TEXT],
      MIN(po.converted_usd),
      MAX(po.converted_usd),
      ROUND(MAX(po.converted_usd) - MIN(po.converted_usd), 4),
      CASE
        WHEN AVG(po.converted_usd) IS NULL OR AVG(po.converted_usd) = 0 THEN NULL
        ELSE ROUND(((MAX(po.converted_usd) - MIN(po.converted_usd)) / AVG(po.converted_usd)) * 100, 4)
      END
    FROM price_observations po
    WHERE po.id = ANY(v_group.observation_ids);

    IF v_decision = 'auto_approve' THEN
      v_observation_ids_to_approve := CASE
        WHEN v_reason_code = 'app_store_modal_price_consensus'
          OR v_reason_code = 'app_store_clean_pair_after_rule_fix'
          THEN ARRAY[v_group.latest_observation_id]::UUID[]
        ELSE COALESCE(v_group.pending_observation_ids, ARRAY[]::UUID[])
      END;

      -- Approved samples inform consensus but are not new approvals, including
      -- in dry-run counts. The row lock below still rechecks concurrent changes.
      IF NOT p_dry_run THEN
        PERFORM id FROM price_observations
        WHERE id = ANY(v_observation_ids_to_approve) ORDER BY id FOR UPDATE;
        IF (SELECT COUNT(*) FROM price_observations
            WHERE id = ANY(v_observation_ids_to_approve) AND status IN ('pending', 'approved'))
            <> CARDINALITY(v_observation_ids_to_approve) THEN
          RAISE EXCEPTION 'Review candidate changed state' USING ERRCODE = '40001';
        END IF;
      END IF;
      -- Keep UUID lock order above. Rebuild the publication order after
      -- checking state so the last write uses the newest pending evidence.
      SELECT COALESCE(ARRAY_AGG(id ORDER BY observed_at ASC, created_at ASC, id ASC), ARRAY[]::UUID[])
      INTO v_observation_ids_to_approve
      FROM price_observations
      WHERE id = ANY(v_observation_ids_to_approve) AND status = 'pending'
        AND (v_current_checked_at IS NULL OR observed_at >= v_current_checked_at);

      v_auto_approved_count := v_auto_approved_count + CARDINALITY(COALESCE(v_observation_ids_to_approve, ARRAY[]::UUID[]));

      IF NOT p_dry_run THEN
        FOREACH v_observation_id IN ARRAY COALESCE(v_observation_ids_to_approve, ARRAY[]::UUID[])
        LOOP
          SELECT status INTO v_observation_status
          FROM price_observations WHERE id = v_observation_id FOR UPDATE;
          IF v_observation_status = 'approved' THEN
            -- Approved evidence still participates in consensus, but is not
            -- another approval or publication. Keep the established cleanup
            -- policy for older samples after this consensus.
            v_auto_approved_count := v_auto_approved_count - 1;
            CONTINUE;
          END IF;
          IF v_observation_status IS DISTINCT FROM 'pending'::observation_status THEN
            RAISE EXCEPTION 'Review candidate changed state' USING ERRCODE = '40001';
          END IF;
          v_region_price_id := approve_price_observation(v_observation_id);

          UPDATE price_observations
          SET raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
            'auto_review_run_id', v_run_id::TEXT,
            'auto_review_rule', 'app_store_stability',
            'auto_review_decision', v_decision,
            'auto_review_reason_code', v_reason_code,
            'auto_review_reason', v_reason,
            'auto_approved_at', NOW()::TEXT
          )
          WHERE id = v_observation_id;
        END LOOP;

        IF v_reason_code IN ('app_store_modal_price_consensus', 'app_store_clean_pair_after_rule_fix') THEN
          UPDATE price_observations
          SET
            status = 'ignored',
            raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
              'ignored_at', NOW()::TEXT,
              'ignore_reason', 'Superseded by a newer App Store auto-review consensus.',
              'auto_review_run_id', v_run_id::TEXT,
              'auto_review_rule', 'app_store_stability',
              'auto_review_decision', 'ignored',
              'auto_review_reason_code', 'superseded_by_app_store_consensus',
              'auto_review_reason', v_reason
            ),
            updated_at = NOW()
          WHERE id = ANY(COALESCE(v_group.pending_observation_ids, ARRAY[]::UUID[]))
            AND id <> ALL(COALESCE(v_observation_ids_to_approve, ARRAY[]::UUID[]))
            AND status = 'pending';
        END IF;
      END IF;
    ELSE
      v_manual_review_count := v_manual_review_count + CARDINALITY(COALESCE(v_group.pending_observation_ids, ARRAY[]::UUID[]));

      IF NOT p_dry_run THEN
        UPDATE price_observations
        SET raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
          'auto_review_run_id', v_run_id::TEXT,
          'auto_review_rule', 'app_store_stability',
          'auto_review_decision', v_decision,
          'auto_review_reason_code', v_reason_code,
          'auto_review_reason', v_reason,
          'review_note', v_reason
        ),
        updated_at = NOW()
        WHERE id = ANY(COALESCE(v_group.pending_observation_ids, ARRAY[]::UUID[]))
          AND status = 'pending';
      END IF;
    END IF;

    EXCEPTION WHEN OTHERS THEN
      -- A subtransaction rolls back this group's writes, including any
      -- partially approved prices. Other groups retain their actual results.
      v_auto_approved_count := v_approved_before;
      v_manual_review_count := v_manual_before;
      v_failed_groups := v_failed_groups + 1;
      v_decision := 'manual_review';
      v_reason_code := 'app_store_review_failed';
      v_reason := 'Automatic review failed for this price group (SQLSTATE ' || SQLSTATE || ').';
      INSERT INTO price_auto_review_decisions (
        run_id, product_id, plan_id, country_id, price_type, decision,
        reason_code, reason, source_count, observation_ids, platforms
      ) VALUES (
        v_run_id, v_group.product_id, v_group.plan_id, v_group.country_id,
        v_group.price_type, v_decision, v_reason_code, v_reason,
        p_required_samples, v_group.observation_ids, ARRAY[v_group.billing_platform::TEXT]
      );
    END;

    run_id := v_run_id;
    decision := v_decision;
    reason_code := v_reason_code;
    reason := v_reason;
    product_slug := v_group.product_slug;
    plan_slug := v_group.plan_slug;
    country_code := v_group.country_code;
    source_count := p_required_samples;
    platforms := ARRAY[v_group.billing_platform::TEXT];
    observation_count := v_group.observation_count;
    RETURN NEXT;
  END LOOP;

  UPDATE price_auto_review_runs
  SET
    status = CASE WHEN v_failed_groups > 0 THEN 'failed' ELSE 'succeeded' END,
    error_message = CASE WHEN v_failed_groups > 0
      THEN FORMAT('%s price groups failed; successful groups were retained.', v_failed_groups) END,
    completed_at = NOW(),
    checked_groups = v_checked_groups,
    auto_approved_count = v_auto_approved_count,
    manual_review_count = v_manual_review_count,
    updated_at = NOW()
  WHERE id = v_run_id;

EXCEPTION WHEN OTHERS THEN
  IF v_run_id IS NOT NULL THEN
    UPDATE price_auto_review_runs
    SET
      status = 'failed',
      completed_at = NOW(),
      error_message = SQLERRM,
      updated_at = NOW()
    WHERE id = v_run_id;
  END IF;

  RAISE;
END;
$$;

COMMIT;
