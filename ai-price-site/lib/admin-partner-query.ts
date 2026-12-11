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
  SELECT $1::timestamptz AS captured, ($1::timestamptz AT TIME ZONE 'UTC')::date AS today
),
windows AS (
  SELECT n AS range, today - n AS start_date, today - 1 AS end_date,
    (today - n)::timestamp AT TIME ZONE 'UTC' AS start_at,
    today::timestamp AT TIME ZONE 'UTC' AS end_at
  FROM clock CROSS JOIN (VALUES (7), (30), (90)) r(n)
  UNION ALL
  SELECT 1, today, today, today::timestamp AT TIME ZONE 'UTC', captured FROM clock
),
placements(placement, sort_order) AS (
  VALUES
    ('pricing_card_banner', 1),
    ('product_overview_banner', 2),
    ('ip_check_verdict', 3),
    ('ip_check_bottom', 4),
    ('ip_guide_card', 5)
),
collection AS (
  SELECT MIN(ds.stat_date) AS first_date
  FROM daily_stats ds
  WHERE ds.dimension_type = 'global' AND ds.dimension_key = 'global'
    AND ds.metric_key IN ('cookieless_partner_clicks_v1', 'cookieless_partner_impressions_v1')
),
calendar AS (
  SELECT today - n AS day FROM clock CROSS JOIN generate_series(0, 180) AS offset_days(n)
),
days AS (
  SELECT d.day AS stat_date,
    COALESCE(SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_clicks_v1'), 0)::bigint AS clicks,
    SUM(ds.metric_value) FILTER (WHERE ds.metric_key = 'cookieless_partner_impressions_v1')::bigint AS impressions
  FROM calendar d
  JOIN collection ON d.day >= collection.first_date
  LEFT JOIN daily_stats ds ON ds.stat_date = d.day
    AND ds.dimension_type = 'global' AND ds.dimension_key = 'global'
    AND ds.metric_key IN ('cookieless_partner_clicks_v1', 'cookieless_partner_impressions_v1')
  GROUP BY d.day
),
global_totals AS (
  SELECT w.range, COALESCE(SUM(d.clicks), 0)::bigint AS clicks, SUM(d.impressions)::bigint AS impressions,
    COUNT(d.impressions)::int AS impression_days, COUNT(d.stat_date)::int AS click_days
  FROM windows w LEFT JOIN days d ON d.stat_date BETWEEN w.start_date AND w.end_date
  GROUP BY w.range
),
previous_totals AS (
  SELECT w.range, SUM(d.clicks)::bigint AS clicks, SUM(d.impressions)::bigint AS impressions,
    COUNT(d.impressions)::int AS impression_days, COUNT(d.stat_date)::int AS click_days
  FROM windows w LEFT JOIN days d ON d.stat_date >= w.start_date - w.range AND d.stat_date < w.start_date
  WHERE w.range > 1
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
    gt.click_days AS "clickDays",
    pt.clicks AS "prevClicks",
    pt.impressions AS "prevImpressions",
    COALESCE(pt.click_days, 0) AS "prevClickDays",
    COALESCE(pt.impression_days, 0) AS "prevImpressionDays",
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
  LEFT JOIN previous_totals pt ON pt.range = w.range
)
SELECT json_build_object(
  'version', 1,
  'capturedAt', (SELECT captured FROM clock),
  'timezone', 'UTC',
  'days', COALESCE((
    SELECT json_agg(json_build_object('date', to_char(stat_date, 'YYYY-MM-DD'), 'clicks', clicks, 'impressions', impressions) ORDER BY stat_date)
    FROM days, clock WHERE stat_date < today
  ), '[]'::json),
  'ranges', (SELECT json_agg(range_entries ORDER BY range) FROM range_entries)
) AS data
`;
