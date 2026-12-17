import assert from "node:assert/strict";
import test from "node:test";

// No real connection: exercise the cache loader's transaction against synthetic rows.
test("Canvas counts uncovered iOS countries and applies the quality gates to Atlas rows", async t => {
  const year = new Date().getUTCFullYear();
  const sample = ["US", "JP", "DE", "GB", "AU", "SG", "IN", "TR", "BR", "FR"].map(code => ({
    code, year, source: "Synthetic", price_usd: 20, monthly_value_usd: 1600,
  }));
  let prices: object[] = sample;
  const tx = {
    async $executeRaw(sql: TemplateStringsArray) {
      assert.match(sql.join(""), /statement_timeout = '300ms'/);
    },
    async $queryRaw(sql: TemplateStringsArray, ...values: string[]) {
      assert.deepEqual(values, ["sample", "monthly"]);
      const query = sql.join("?");
      assert.match(query, /billing_platform = 'ios'/);
      assert.match(query, /metric_type = 'GNI_ATLAS'/);
      assert.match(query, /ORDER BY year DESC\s+LIMIT 1/);
      assert.doesNotMatch(query, /plan_affordability_|big_mac|GDP_NOMINAL|GNI_PPP/);
      return prices;
    },
  };
  const mock = {
    $transaction(run: (client: typeof tx) => unknown, options: object) {
      assert.deepEqual(options, { maxWait: 100, timeout: 400 });
      return run(tx);
    },
  };
  const env = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://localhost:1/geosub_test";
  Object.assign(globalThis, { prisma: mock, adminPrisma: mock });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "prisma");
    Reflect.deleteProperty(globalThis, "adminPrisma");
    if (env === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = env;
  });
  const { getPlanAffordability } = await import("./affordability.ts");
  const read = () => getPlanAffordability("sample", "monthly", true);
  const uncovered = { year: null, source: null, monthly_value_usd: null };
  const partial = (count: number) => sample.map((row, i) => i < count ? row : { ...row, ...uncovered });
  prices = partial(8);
  const ok = await read();
  assert.equal(ok.quality.coverageRatio, 0.8);
  assert.equal(ok.rows.length, 8);
  assert.ok(ok.rows.every(r => r.incomeMetricType === "GNI_ATLAS"));
  for (const [data, reason] of [
    [partial(7), "insufficient_coverage"],
    [partial(0), "no_computed_rows"],
    [sample.slice(1), "missing_us_baseline"],
    [sample.map(row => ({ ...row, year: year - 4 })), "stale_income_data"],
    [sample.map((row, i) => i ? row : { ...row, year: year - 3 }), "mixed_income_years"],
    [sample.map((row, i) => i ? row : { ...row, monthly_value_usd: 0 }), "invalid_metrics"],
  ] as const) {
    prices = data;
    const result = await read();
    assert.ok(result.quality.reasons.includes(reason));
    assert.deepEqual(result.rows, []);
  }
});
