import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

test('review failures do not recollect or contaminate unrelated jobs', () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File',
    path.resolve(import.meta.dirname, '../tests/collector-review-isolation.ps1')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

const read = (relativePath) => readFileSync(new URL(relativePath, import.meta.url), "utf8");
const migrationFile = "sql/schema/064_price_review_platform_isolation.sql";
const migration = read("../" + migrationFile);

test("platform review migration registers the deployed SQL checksum", () => {
  const layout = JSON.parse(read("../sql/migration-layout.json"));
  const rolling = JSON.parse(read("../deploy/linux-arm64/rolling-migrations.json"));
  const entry = layout.schema.find(({ id }) => id === "schema:064");
  assert.equal(entry?.file, migrationFile);
  const prismaFile = "ai-price-site/prisma/migrations/20261211093000_price_review_platform_isolation/migration.sql";
  assert.equal(read("../../" + prismaFile), migration);
  const digest = createHash("sha256").update(migration).digest("hex");
  assert.equal(rolling["geosub-backend/" + migrationFile], digest);
  assert.equal(rolling[prismaFile], digest);
});

test("migration installs functions without executing business writes or replacing the serialized public entry point", () => {
  const functions = [];
  const sql = migration.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const outer = sql.replace(
    /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?(\w+)\s*\([^;]*?\bAS\s+(\$\w*\$)[\s\S]*?\2\s*;/gi,
    (_, name) => { functions.push(name); return ""; },
  );
  assert.deepEqual(functions.sort(), ["approve_price_observation", "run_app_store_stability_auto_review_unlocked"]);
  assert.match(outer, /\bSET\s+LOCAL\s+lock_timeout\s*=\s*'5s'\s*;/i);
  for (const statement of outer.split(";").map((stmt) => stmt.trim()).filter(Boolean)) {
    assert.match(statement, /^(?:BEGIN|COMMIT|SET LOCAL (?:lock_timeout|statement_timeout)\s*=\s*'[^']+')$/i);
  }
});

test("App Store pre-cleanup explicitly scopes both tables and manual approval shares the promotion function", () => {
  const cleanup = migration.match(/UPDATE\s+price_observations\s+(?:AS\s+)?observation\b[^;]*?FROM\s+region_prices\s+(?:AS\s+)?published\b[^;]*;/i)?.[0] ?? "";
  assert.match(cleanup, /\bobservation\.billing_platform\s*=\s*'ios'/i);
  assert.match(cleanup, /\bpublished\.billing_platform\s*=\s*'ios'/i);
  assert.match(read("../../ai-price-site/lib/admin-price-review.ts"), /SELECT\s+approve_price_observation\(/i);
});
