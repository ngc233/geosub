import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { latestObservationIdsSql } from "../../../lib/admin-current-observations.ts";

const source = readFileSync(new URL("./queries.ts", import.meta.url), "utf8");

test("a newly overdue price contributes zero, never the product's previous successes", () => {
  assert.match(source, /LEFT JOIN app_store_focused_recheck_counts focused ON focused\.region_price_id = price\.id/);
  assert.match(source, /MIN\(COALESCE\(focused\.successful_rechecks, 0\)\) FILTER \(\s*WHERE price\.billing_platform = 'ios'\s*AND \(price\.last_checked_at IS NULL OR price\.last_checked_at < NOW\(\) - INTERVAL '14 days'\)\s*\)::int AS stale_refresh_success_count/);
  assert.match(source, /COALESCE\(price_state\.stale_refresh_success_count, 0\)/);
  assert.doesNotMatch(source, /stale_success_count/);
});

test("quality overview checks pending candidates against all statuses in the detail's identity and tie order", () => {
  const detail = latestObservationIdsSql().sql;
  const identity = detail.match(/DISTINCT ON \(([^)]+)\)/)?.[1].split(/,\s*/);
  assert.ok(identity);
  const order = Array.from(detail.matchAll(/(\w+) DESC/g), (match) => match[1]);
  assert.ok(order.length);

  const current = source.match(/current_pending AS MATERIALIZED \(([\s\S]+?)\),\s*observation_input/)?.[1];
  assert.ok(current);
  const [complete, incomplete] = current.split(/UNION ALL/);
  assert.match(complete, /candidate\.status = 'pending'/);
  assert.match(complete, /candidate\.plan_id IS NOT NULL AND candidate\.country_id IS NOT NULL/);
  assert.match(complete, /NOT EXISTS/);
  assert.doesNotMatch(complete, /newer\.status|raw_payload/);
  const tuple = (table: string) => "(" + order.map((key) => table + "." + key).join(", ") + ")";
  assert.ok(complete.replace(/\s+/g, " ").includes(tuple("newer") + " > " + tuple("candidate")));
  for (const key of identity) assert.ok(complete.includes(`newer.${key} = candidate.${key}`));

  const grouped = incomplete.replace(/\s+/g, " ");
  const keys = identity.join(", ");
  assert.ok(grouped.includes(`SELECT DISTINCT ON (${keys}) id, status FROM price_observations`));
  assert.ok(grouped.includes("WHERE plan_id IS NULL OR country_id IS NULL ORDER BY " + keys +
    ", " + order.map(key => key + " DESC").join(", ") + " ) latest WHERE latest.status = 'pending'"));
  assert.doesNotMatch(grouped, /NOT EXISTS|IS NOT DISTINCT FROM|raw_payload/);
  assert.match(source, /OR \(\s*observation\.status = 'ignored'\s+AND observation\.billing_platform = 'ios'\s+AND observation\.updated_at > NOW\(\) - INTERVAL '30 days'/);
});

test("quality overview filters active runs early and reads payloads after latest-run selection", () => {
  assert.match(source, /WHERE run\.status = 'running'\s+AND NOT \(\$\{staleCollectorRunSql\}\)/);
  const ids = source.match(/latest_run_ids AS MATERIALIZED \(([\s\S]+?)\),\s*latest_run AS/)?.[1];
  assert.ok(ids);
  assert.match(ids, /ORDER BY COALESCE\(run\.product_id, job\.product_id\), run\.started_at DESC, run\.created_at DESC, run\.id DESC/);
  assert.doesNotMatch(ids, /raw_payload|error_message/);
  assert.match(source, /FROM latest_run_ids latest\s+JOIN collector_job_runs run ON run\.id = latest\.id/);
});
