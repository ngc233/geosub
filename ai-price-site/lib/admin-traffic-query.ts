/** Aggregate-only read model. $1 is the capture time; no identity leaves PostgreSQL. */
export const ADMIN_TRAFFIC_SQL = `
WITH clock AS (SELECT $1::timestamptz AS captured, date_trunc('day',$1::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS today),
events AS MATERIALIZED (
 SELECT created_at, anonymous_id, session_id FROM event_logs,clock
 WHERE created_at >= today - 180 * INTERVAL '24 hours' AND created_at < captured
 AND event_key='page_view' AND page_path ~ '^/(zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)(/|$)'
 AND page_path !~ '^/(zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)/(tracking-test|cms-test)(/|$)'
 AND COALESCE(source,'') NOT IN ('manual_test','affiliate_test')
),
counters AS (
 SELECT stat_date, SUM(metric_value) FILTER(WHERE metric_key='cookieless_page_views') AS raw,
 SUM(metric_value) FILTER(WHERE metric_key='cookieless_page_views_eligible_v2') AS eligible,
 SUM(metric_value) FILTER(WHERE metric_key IN ('cookieless_page_views_eligible_v2','cookieless_page_views_internal_v2','cookieless_page_views_automation_v2','cookieless_page_views_unclassified_v2')) AS classified,
 SUM(metric_value) FILTER(WHERE metric_key='cookieless_page_views_unclassified_v2') AS unknown,
 SUM(metric_value) FILTER(WHERE metric_key='cookieless_page_views_automation_v2') AS automation,
 SUM(metric_value) FILTER(WHERE metric_key='cookieless_page_views_internal_v2') AS internal
 FROM daily_stats,clock WHERE stat_date >= (today AT TIME ZONE 'UTC')::date-180 AND stat_date <= (today AT TIME ZONE 'UTC')::date
 AND dimension_type='global' AND dimension_key='global' AND metric_key LIKE 'cookieless_page_views%' GROUP BY stat_date
),
days AS (
 SELECT to_char(d AT TIME ZONE 'UTC','YYYY-MM-DD') AS date,
 CASE WHEN c.classified IS NOT NULL AND c.classified=c.raw THEN COALESCE(c.eligible,0) ELSE NULL END AS pv,
 CASE WHEN c.raw IS NULL THEN 'missing_raw' WHEN c.classified IS NULL THEN 'missing_classification' WHEN c.classified<>c.raw THEN 'classification_mismatch' ELSE NULL END AS pv_reason,
 CASE WHEN c.classified=c.raw THEN COALESCE(c.automation,0) ELSE NULL END AS automation_views,
 CASE WHEN c.classified=c.raw THEN COALESCE(c.internal,0) ELSE NULL END AS internal_views,
 CASE WHEN c.classified=c.raw THEN COALESCE(c.unknown,0) ELSE NULL END AS unclassified_views,
 CASE WHEN (SELECT min(created_at) FROM events)<d+INTERVAL '24 hours' AND NOT(COUNT(e.created_at)>0 AND COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL)=0)
 THEN COUNT(DISTINCT e.anonymous_id) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL) ELSE NULL END AS uv,
 CASE WHEN (SELECT min(created_at) FROM events)<d+INTERVAL '24 hours' AND NOT(COUNT(e.created_at)>0 AND COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL)=0)
 THEN COUNT(DISTINCT (e.anonymous_id,e.session_id)) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL) ELSE NULL END AS sessions,
 COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL) AS sample_views,
 COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NULL OR NULLIF(e.session_id,'') IS NULL) AS missing_identity,
 COUNT(e.created_at) AS consented_views, COUNT(e.created_at) FILTER(WHERE NULLIF(e.session_id,'') IS NULL) AS missing_session,
 c.raw AS raw_views
 FROM clock CROSS JOIN LATERAL generate_series(today-180 * INTERVAL '24 hours',today,INTERVAL '24 hours') d
 LEFT JOIN counters c ON c.stat_date=(d AT TIME ZONE 'UTC')::date
 LEFT JOIN events e ON e.created_at>=d AND e.created_at<d+INTERVAL '24 hours'
 GROUP BY d,c.classified,c.raw,c.unknown,c.eligible,c.automation,c.internal
),
windows AS (
 SELECT n AS range, side, today - (n * (side+1)) * INTERVAL '24 hours' AS start_at,today-(n*side)*INTERVAL '24 hours' AS end_at FROM clock CROSS JOIN (VALUES(7),(30),(90)) r(n) CROSS JOIN (VALUES(0),(1)) s(side)
 UNION ALL SELECT 1,0,today,captured FROM clock
),
period_pv AS (
 SELECT w.range,w.side,SUM(d.pv) AS pv,
 SUM(d.automation_views) FILTER(WHERE d.pv IS NOT NULL) AS automation_views,
 SUM(d.internal_views) FILTER(WHERE d.pv IS NOT NULL) AS internal_views,
 SUM(d.unclassified_views) FILTER(WHERE d.pv IS NOT NULL) AS unclassified_views
 FROM windows w LEFT JOIN days d
 ON d.date>=to_char(w.start_at AT TIME ZONE 'UTC','YYYY-MM-DD')
 AND d.date<=to_char((CASE WHEN w.range=1 THEN w.end_at ELSE w.end_at-INTERVAL '1 second' END) AT TIME ZONE 'UTC','YYYY-MM-DD')
 GROUP BY w.range,w.side
),
totals AS (
 SELECT w.range,w.side,to_char(w.start_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS start,
 to_char((CASE WHEN w.range=1 THEN w.end_at ELSE w.end_at-INTERVAL '1 second' END) AT TIME ZONE 'UTC','YYYY-MM-DD') AS end,
 p.pv,p.automation_views,p.internal_views,p.unclassified_views,
 CASE WHEN (SELECT min(created_at) FROM events)<w.start_at+INTERVAL '24 hours' AND NOT(COUNT(e.created_at)>0 AND COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL)=0)
 THEN COUNT(DISTINCT e.anonymous_id) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL) ELSE NULL END AS uv,
 CASE WHEN (SELECT min(created_at) FROM events)<w.start_at+INTERVAL '24 hours' AND NOT(COUNT(e.created_at)>0 AND COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL)=0)
 THEN COUNT(DISTINCT (e.anonymous_id,e.session_id)) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL) ELSE NULL END AS sessions,
 COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NOT NULL AND NULLIF(e.session_id,'') IS NOT NULL) AS sample_views,
 COUNT(e.created_at) FILTER(WHERE NULLIF(e.anonymous_id,'') IS NULL OR NULLIF(e.session_id,'') IS NULL) AS missing_identity,
 COUNT(e.created_at) AS consented_views,COUNT(e.created_at) FILTER(WHERE NULLIF(e.session_id,'') IS NULL) AS missing_session
 FROM windows w JOIN period_pv p ON p.range=w.range AND p.side=w.side
 LEFT JOIN events e ON e.created_at>=w.start_at AND e.created_at<w.end_at
 GROUP BY w.range,w.side,w.start_at,w.end_at,p.pv,p.automation_views,p.internal_views,p.unclassified_views
),
-- Shanghai defines the display calendar; the persisted compound keys stay in UTC.
local_days AS (
 SELECT date_trunc('day', captured AT TIME ZONE 'Asia/Shanghai') AS midnight FROM clock
), slots AS (
 SELECT side, hour, (midnight + (hour - side*24) * INTERVAL '1 hour') AT TIME ZONE 'Asia/Shanghai' AS start_at
 FROM local_days CROSS JOIN (VALUES (0),(1)) sides(side) CROSS JOIN generate_series(0,23) hour
), hourly_keys AS (
 SELECT side, hour, start_at, (start_at AT TIME ZONE 'UTC')::date AS stat_date,
        to_char(start_at AT TIME ZONE 'UTC','HH24') AS utc_hour
 FROM slots
), bounds AS (
 SELECT min(stat_date) AS first_day,max(stat_date) AS last_day FROM hourly_keys
), recent_counters AS MATERIALIZED (
 SELECT ds.stat_date,ds.metric_key,ds.dimension_type,ds.dimension_key,ds.metric_value,
        CASE WHEN ds.dimension_type='utc_hour' THEN
          (ds.stat_date + ds.dimension_key::int * INTERVAL '1 hour') AT TIME ZONE 'UTC' END AS hour_start
 FROM daily_stats ds CROSS JOIN bounds b
 WHERE ds.stat_date BETWEEN b.first_day AND b.last_day
 AND ((ds.dimension_type='global' AND ds.dimension_key='global')
       OR (ds.dimension_type='utc_hour' AND ds.dimension_key ~ '^([01][0-9]|2[0-3])$'))
 AND ds.metric_key IN ('cookieless_page_views','cookieless_page_views_eligible_v2','cookieless_page_views_internal_v2',
                       'cookieless_page_views_automation_v2','cookieless_page_views_unclassified_v2',
                       'cookieless_partner_clicks_v1','cookieless_partner_impressions_v1')
), collection_start AS (
 -- Once prior coverage exists, only its presence matters. Avoid sorting the
 -- entire history or calculating a timestamp for every past impression.
 SELECT CASE WHEN EXISTS (
          SELECT 1 FROM daily_stats ds,bounds b WHERE ds.stat_date<b.first_day AND ds.dimension_type='utc_hour'
          AND ds.metric_key IN ('cookieless_page_views','cookieless_partner_clicks_v1','cookieless_partner_impressions_v1')
          AND ds.dimension_key ~ '^([01][0-9]|2[0-3])$'
        ) THEN '-infinity'::timestamptz ELSE
          min(hour_start) FILTER (WHERE metric_key IN ('cookieless_page_views','cookieless_partner_clicks_v1','cookieless_partner_impressions_v1'))
        END AS first_at,
        CASE WHEN EXISTS (
          SELECT 1 FROM daily_stats ds,bounds b WHERE ds.stat_date<b.first_day AND ds.metric_key='cookieless_partner_impressions_v1'
          AND ((ds.dimension_type='global' AND ds.dimension_key='global') OR
               (ds.dimension_type='utc_hour' AND ds.dimension_key ~ '^([01][0-9]|2[0-3])$'))
        ) THEN '-infinity'::timestamptz ELSE least(
          min(hour_start) FILTER (WHERE metric_key='cookieless_partner_impressions_v1'),
          ((min(stat_date) FILTER (WHERE dimension_type='global' AND metric_key='cookieless_partner_impressions_v1') + 1)::timestamp AT TIME ZONE 'UTC')
        ) END AS impressions_at
 FROM recent_counters
), daily_differences AS (
 -- Older writers can still write daily totals during a rollout or rollback. A gap cannot
 -- be assigned to a particular hour. Keep empty hours unknown on those UTC dates.
 SELECT stat_date,metric_key,
        sum(metric_value) FILTER (WHERE dimension_type='global')
          > COALESCE(sum(metric_value) FILTER (WHERE dimension_type='utc_hour'),0) AS missing
 FROM recent_counters
 WHERE metric_key IN ('cookieless_page_views','cookieless_partner_clicks_v1','cookieless_partner_impressions_v1')
 GROUP BY stat_date,metric_key
), daily_gaps AS (
 SELECT stat_date,bool_or(missing) AS any_gap,
        bool_or(missing AND metric_key='cookieless_page_views') AS pv_gap,
        bool_or(missing AND metric_key='cookieless_partner_clicks_v1') AS click_gap,
        bool_or(missing AND metric_key='cookieless_partner_impressions_v1') AS impression_gap
 FROM daily_differences GROUP BY stat_date
), hourly_counters AS (
 SELECT k.side,k.hour,k.start_at,k.stat_date,
        sum(ds.metric_value) FILTER (WHERE ds.metric_key='cookieless_page_views') AS raw,
        sum(ds.metric_value) FILTER (WHERE ds.metric_key='cookieless_page_views_eligible_v2') AS eligible,
        sum(ds.metric_value) FILTER (WHERE ds.metric_key IN ('cookieless_page_views_eligible_v2','cookieless_page_views_internal_v2',
                       'cookieless_page_views_automation_v2','cookieless_page_views_unclassified_v2')) AS classified,
        sum(ds.metric_value) FILTER (WHERE ds.metric_key='cookieless_partner_clicks_v1') AS clicks,
        sum(ds.metric_value) FILTER (WHERE ds.metric_key='cookieless_partner_impressions_v1') AS impressions
 FROM hourly_keys k LEFT JOIN recent_counters ds ON ds.stat_date=k.stat_date AND ds.dimension_type='utc_hour' AND ds.dimension_key=k.utc_hour
 GROUP BY k.side,k.hour,k.start_at,k.stat_date
), sample_start AS (
 SELECT min(created_at) AS first_at FROM events
), recent_sample AS MATERIALIZED (
 SELECT date_trunc('hour', created_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS start_at,
        nullif(anonymous_id,'') AS visitor, nullif(session_id,'') AS session
 FROM events WHERE created_at >= (SELECT min(start_at) FROM slots)
), hour_samples AS (
 SELECT start_at, count(*) AS views, bool_or(visitor IS NULL OR session IS NULL) AS missing_identity,
        count(DISTINCT visitor) FILTER (WHERE session IS NOT NULL) AS uv,
        count(DISTINCT (visitor,session)) FILTER (WHERE visitor IS NOT NULL AND session IS NOT NULL) AS sessions
 FROM recent_sample GROUP BY start_at
), hour_coverage AS (
 SELECT h.*, captured,
        CASE WHEN h.start_at>captured THEN 'future'
             WHEN h.start_at>=c.first_at AND (g.any_gap IS NOT TRUE OR
                  COALESCE(h.raw,h.classified,h.clicks,h.impressions) IS NOT NULL)
             THEN 'collected' ELSE 'uncollected' END AS state,
        h.start_at<=captured AND (COALESCE(h.start_at=c.first_at,false) OR g.any_gap IS TRUE
                                  OR h.start_at+INTERVAL '1 hour'>captured) AS partial,
        g.pv_gap,g.click_gap,g.impression_gap,
        h.start_at>=c.impressions_at AS impressions_started,
        s.uv, s.sessions,s.missing_identity,
        h.start_at<=captured AND e.first_at<h.start_at+INTERVAL '1 hour'
          AND (s.views IS NULL OR s.sessions>0) AS sample_available
 FROM hourly_counters h CROSS JOIN clock CROSS JOIN sample_start e CROSS JOIN collection_start c
 LEFT JOIN hour_samples s USING(start_at) LEFT JOIN daily_gaps g ON g.stat_date=h.stat_date
), hours AS (
 SELECT side,hour,start_at AS start,state,partial,
        CASE WHEN state='collected' AND ((raw IS NULL AND classified IS NULL AND pv_gap IS NOT TRUE) OR raw=classified)
             THEN COALESCE(eligible,0) END AS pv,
        CASE WHEN state='collected' AND (clicks IS NOT NULL OR click_gap IS NOT TRUE) THEN COALESCE(clicks,0) END AS clicks,
        CASE WHEN state='collected' AND impressions_started AND (impressions IS NOT NULL OR impression_gap IS NOT TRUE)
             THEN COALESCE(impressions,0) END AS impressions,
        CASE WHEN sample_available THEN COALESCE(uv,0) END AS uv,
        CASE WHEN sample_available THEN COALESCE(sessions,0) END AS sessions
 FROM hour_coverage
), paired_sample_hours AS (
 SELECT a.hour FROM hour_coverage a JOIN hour_coverage b ON b.side=1 AND b.hour=a.hour
 CROSS JOIN sample_start e
 WHERE a.side=0 AND a.start_at+INTERVAL '1 hour'<=a.captured AND b.start_at>=e.first_at
 AND a.sample_available AND b.sample_available AND a.missing_identity IS NOT TRUE AND b.missing_identity IS NOT TRUE
), sample_totals AS (
 -- A visitor/session observed in several hours counts only once per window.
 SELECT h.side, count(DISTINCT h.hour) FILTER (WHERE p.hour IS NOT NULL) AS matched,
        (count(e.start_at)=0 AND bool_or(h.uv IS NOT NULL))
          OR count(e.visitor) FILTER (WHERE e.session IS NOT NULL)>0 AS available,
        count(DISTINCT e.visitor) FILTER (WHERE e.session IS NOT NULL) AS uv,
        count(DISTINCT (e.visitor,e.session)) FILTER (WHERE e.visitor IS NOT NULL AND e.session IS NOT NULL) AS sessions,
        count(DISTINCT e.visitor) FILTER (WHERE e.session IS NOT NULL AND p.hour IS NOT NULL) AS pair_uv,
        count(DISTINCT (e.visitor,e.session)) FILTER (WHERE e.visitor IS NOT NULL AND e.session IS NOT NULL AND p.hour IS NOT NULL) AS pair_sessions
 FROM hours h LEFT JOIN paired_sample_hours p USING(hour) LEFT JOIN recent_sample e ON e.start_at=h.start
 GROUP BY h.side
)
SELECT json_build_object('version',2,'capturedAt',(SELECT captured FROM clock),'timezone','UTC',
 'days',(SELECT json_agg(days ORDER BY date) FROM days),'totals',(SELECT json_agg(totals ORDER BY range,side) FROM totals),
 'hours',(SELECT json_agg(hours ORDER BY side,hour) FROM hours),
 'hourlySample',(SELECT json_build_object(
    'uv',CASE WHEN a.available THEN a.uv END, 'sessions',CASE WHEN a.available THEN a.sessions END,
    'comparableHourCount',a.matched,
    'comparableUv',CASE WHEN a.matched>0 THEN a.pair_uv END, 'prevComparableUv',CASE WHEN b.matched>0 THEN b.pair_uv END,
    'comparableSessions',CASE WHEN a.matched>0 THEN a.pair_sessions END, 'prevComparableSessions',CASE WHEN b.matched>0 THEN b.pair_sessions END)
   FROM sample_totals a JOIN sample_totals b ON b.side=1 WHERE a.side=0)) AS data
`;
