/**
 * Aggregate-only read model for cookieless partner performance.
 * $1 is the capture time (timestamptz); all buckets use UTC natural day boundaries.
 *
 * Strict aggregation invariants:
 * - Primary totals read ONLY from dimension_type = 'global' AND dimension_key = 'global'.
 * - Placement breakdown reads ONLY from dimension_type = 'partner_placement'.
 * - Page breakdown reads ONLY from dimension_type = 'page'.
 * - Consented event_logs clicks are returned separately as a reference sample and NEVER summed with cookieless clicks.
 */
export const ADMIN_PARTNER_SQL = `
WITH clock AS (
  SELECT
    $1::timestamptz AS captured,
    date_trunc('day', $1::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS today
),
windows AS (
  SELECT
    n AS range,
    today - n * INTERVAL '24 hours' AS start_at,
    today AS end_at,
    ((today - n * INTERVAL '24 hours') AT TIME ZONE 'UTC')::date AS start_date,
    ((today - INTERVAL '1 second') AT TIME ZONE 'UTC')::date AS end_date
  FROM clock
  CROSS JOIN (VALUES (7), (30), (90)) r(n)
  UNION ALL
  SELECT
    1 AS range,
    today AS start_at,
    captured AS end_at,
    (today AT TIME ZONE 'UTC')::date AS start_date,
    (captured AT TIME ZONE 'UTC')::date AS end_date
  FROM clock
),
placements(placement, sort_order) AS (
  VALUES
    ('pricing_card_banner', 1),
    ('ip_check_verdict', 2),
    ('ip_check_bottom', 3),
    ('ip_guide_card', 4)
),
global_totals AS (
  SELECT
    w.range,
    COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_clicks_v1'), 0)::bigint AS clicks,
    SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_impressions_v1')::bigint AS impressions,
    COUNT(DISTINCT ds.stat_date) FILTER (WHERE ds.metric_key = 'cookieless_partner_impressions_v1')::int AS impression_days
  FROM windows w
  LEFT JOIN daily_stats ds
    ON ds.stat_date >= w.start_date
    AND ds.stat_date <= w.end_date
    AND ds.dimension_type = 'global'
    AND ds.dimension_key = 'global'
    AND ds.metric_key IN ('cookieless_partner_clicks_v1', 'cookieless_partner_impressions_v1')
  GROUP BY w.range
),
consented_totals AS (
  SELECT
    w.range,
    COUNT(e.created_at)::bigint AS consented_clicks
  FROM windows w
  LEFT JOIN event_logs e
    ON e.created_at >= w.start_at
    AND e.created_at < w.end_at
    AND e.event_key = 'click_affiliate'
    AND e.source = 'ip_partner'
    AND COALESCE(e.page_path, '') !~ '^/(zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)/(tracking-test|cms-test)(/|$)'
  GROUP BY w.range
),
placement_rows AS (
  SELECT
    w.range,
    p.placement,
    p.sort_order,
    COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_clicks_v1'), 0)::bigint AS clicks,
    CASE
      WHEN gt.impressions IS NULL THEN NULL
      ELSE COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_impressions_v1'), 0)::bigint
    END AS impressions
  FROM windows w
  JOIN global_totals gt ON gt.range = w.range
  CROSS JOIN placements p
  LEFT JOIN daily_stats ds
    ON ds.stat_date >= w.start_date
    AND ds.stat_date <= w.end_date
    AND ds.dimension_type = 'partner_placement'
    AND ds.dimension_key = p.placement
    AND ds.metric_key IN ('cookieless_partner_clicks_v1', 'cookieless_partner_impressions_v1')
  GROUP BY w.range, p.placement, p.sort_order, gt.impressions
),
page_agg AS (
  SELECT
    w.range,
    ds.dimension_key AS page_path,
    COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_clicks_v1'), 0)::bigint AS clicks,
    CASE
      WHEN gt.impressions IS NULL THEN NULL
      ELSE COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_impressions_v1'), 0)::bigint
    END AS impressions,
    ROW_NUMBER() OVER (
      PARTITION BY w.range
      ORDER BY
        COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_clicks_v1'), 0) DESC,
        COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_impressions_v1'), 0) DESC,
        ds.dimension_key ASC
    ) AS rn
  FROM windows w
  JOIN global_totals gt ON gt.range = w.range
  JOIN daily_stats ds
    ON ds.stat_date >= w.start_date
    AND ds.stat_date <= w.end_date
    AND ds.dimension_type = 'page'
    AND ds.metric_key IN ('cookieless_partner_clicks_v1', 'cookieless_partner_impressions_v1')
  GROUP BY w.range, ds.dimension_key, gt.impressions
),
range_entries AS (
  SELECT
    w.range,
    to_char(w.start_date, 'YYYY-MM-DD') AS start,
    to_char(w.end_date, 'YYYY-MM-DD') AS "end",
    gt.clicks,
    gt.impressions,
    gt.impression_days AS "impressionDays",
    ct.consented_clicks AS "consentedClicks",
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'placement', pr.placement,
            'clicks', pr.clicks,
            'impressions', pr.impressions
          )
          ORDER BY pr.sort_order
        )
        FROM placement_rows pr
        WHERE pr.range = w.range
      ),
      '[]'::json
    ) AS placements,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'pagePath', pa.page_path,
            'clicks', pa.clicks,
            'impressions', pa.impressions
          )
          ORDER BY pa.rn
        )
        FROM page_agg pa
        WHERE pa.range = w.range AND pa.rn <= 10
      ),
      '[]'::json
    ) AS "topPages"
  FROM windows w
  JOIN global_totals gt ON gt.range = w.range
  JOIN consented_totals ct ON ct.range = w.range
)
SELECT json_build_object(
  'version', 1,
  'capturedAt', (SELECT captured FROM clock),
  'timezone', 'UTC',
  'ranges', (SELECT json_agg(range_entries ORDER BY range) FROM range_entries)
) AS data
`;
