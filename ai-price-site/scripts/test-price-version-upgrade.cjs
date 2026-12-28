const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const { createHash, randomBytes } = require("node:crypto");
const { Client } = require("pg");
const { PrismaPg } = require("@prisma/adapter-pg");
const { selectPgTools } = require("./price-upgrade-pg-tools.cjs");
const app = path.resolve(__dirname, "..");
const root = path.resolve(app, "..");
const baseline = "d4f80b96f59b443e297a15f956e6bde776b7e9eb";
// T03a and the approved web/collector coordination change these controller bytes.
// The candidate hash pins the reviewed coordination implementation; no gate is bypassed.
// Pin both sides: neither arbitrary controller edits nor retained-source drift
// may pass the migration/retained-client test. Reader equality stays mandatory.
const controllerChanges = {
  "geosub-backend/deploy/linux-arm64/rolling-release.mjs": {
    retained: "50d61a4296d677a88da3ddc568acbefd62dd5c61627fac42f0818c0f467468f7",
    candidate: "01e6427ebe4fc8dd69501afcb2ad7b489ea794de20857a8f9de24e241f9f1b86",
  },
  "geosub-backend/deploy/linux-arm64/rolling-release-lib.mjs": {
    retained: "f26003d4a85c44b5052e9d3d7f3b76655fd4c0c5f16dad225ffce78fd328bab0",
    candidate: "45a2d0fc9bd16c8234263e9f3bfa11f815b6ef4bd2aefd7a85132e15923b89c3",
  },
  "geosub-backend/deploy/linux-arm64/content-release-fence.cjs": {
    retained: "fc5ac7a283490ea7ec7b2427dfd244c2b81175c49ca4165f748a60ec1d79a8d6",
    candidate: "4d3beb563c360932ae79f18c86319b1fa63c5a9e4e04474cd7d76d123e0d77d2",
  },
};
// V4/V5 approved Chinese-only entries and their fingerprinted dependencies.
// Pin additions as absent in the retained build and exact bytes in the candidate;
// every other reader retains the original byte-equality assertion.
const v4ReaderChanges = {
  "ai-price-site/components/PricingDetailPage.tsx": {
    "retained": "fd53b89ef7fa6fbd5933c1d7088e37e61815f0309d46cd7b21c7a1791da11d15",
    "candidate": "3f47858e924f98cdce84395003e7970c05a40ab8cb76ab6245026eced3148ed0"
  },
  "ai-price-site/lib/public-pricing-model.ts": {
    "retained": "1bb7f62199c09e8fff34610b8f9380be6a2b25f4e98ea389f83fa30c3f88bba0",
    "candidate": "1bb36aaa785d12de097f7ba13cae73240177ae7acf902d85b826cf16b51dbba1"
  },
  "ai-price-site/lib/pricing-detail-adapter.ts": {
    "retained": "37e866260b652da563b5d24da1bede95c791ef08158c1d7b594d3bff3f9c946b",
    "candidate": "531ea1edc9000e9dd7ab50b12f3455178b5f35f134ff1a9ae77044e7c3cccdbc"
  },
  "ai-price-site/components/ProductCanvasOverview.tsx": {
    "retained": null,
    "candidate": "5055b6c39ffb52b60fc3052e030c37c6d16ce7b9b1fdb6cf9ca00ff5d568073a"
  },
  "ai-price-site/components/ProductCanvasPricing.tsx": {
    "retained": null,
    "candidate": "45028aeba8426cbc92c474a9d18f9adc7dbd9fe74aa7f1d87cbceaf14831ceab"
  },
  "ai-price-site/lib/product-canvas.ts": {
    "retained": null,
    "candidate": "8c531518c56d1d5f2265bf94fe5881b08db71a1eb8080afb064694f167983e53"
  },
  "ai-price-site/lib/product-canvas-order.ts": {
    "retained": null,
    "candidate": "9072f8d80728865ec69651e9dc3cec79aa9fb5117cadcf1377bd704d4160fef9"
  },
  "ai-price-site/components/PlanCanvasPage.tsx": {
    "retained": null,
    "candidate": "5922526b3e4565f4a093975f4cd7cab2960d008ae2545ff40f5ede495462c50d"
  },
  "ai-price-site/components/PlanCanvasPricing.tsx": {
    "retained": null,
    "candidate": "2d260cfcf8d36a075d5c08f090f5136038893c4ff306b35c6e4eda0db8d5765c"
  },
  "ai-price-site/lib/plan-canvas.ts": {
    "retained": null,
    "candidate": "6d9389fdb7a166e6237ab10552411578d41f7c9daed748a5c9f6318562c34b2c"
  },
  "ai-price-site/lib/pricing-product-store.ts": {
    "retained": "032bb95b3636ed42da0cd96ff20b40fd86ab277385af5564ad35fa5398b8beef",
    "candidate": "69008129608c633121fa7e9d06474246cd14f3cff148f692db8397bb6710fd07"
  },
  "ai-price-site/components/ReferencePrices.tsx": {
    "retained": null,
    "candidate": "2bf6b889a71600d7f2bf79740bce5fbbc5604aa21b30b84a3538cf6e4b0657d4"
  },
  "ai-price-site/lib/current-price-eligibility.ts": {
    "retained": null,
    "candidate": "3d540e04e9ad7332d8da2aa8bcdc63b9a00f9ce7f2f52e6c39c4f4a4d64d731a"
  },
  "ai-price-site/lib/current-pricing-projection.ts": {
    "retained": null,
    "candidate": "6e64ec1c6e742564257ad600755b71df196388cb5b45c2adaec14874d6a4d213"
  },
  "ai-price-site/lib/current-plan-names.ts": {
    "retained": null,
    "candidate": "93a26b076b49c8463e3da8ddd70c8161a0249f4430d3fe57bbdd5947cb655695"
  },
  "ai-price-site/lib/reference-price-copy.ts": {
    "retained": null,
    "candidate": "ee96214690eace5489bceff92a8ae6decec1850eb330bbf11d86605b5785af22"
  },
  "ai-price-site/lib/entitlement-facts.ts": {
    "retained": null,
    "candidate": "449abff2c33695546d039c0b364419e558934b661b34c689fb71d6485130a2d6"
  },
  "ai-price-site/lib/entitlement-facts.json": {
    "retained": null,
    "candidate": "cb1dee2860956663da1441ab9dde897fd2fbabec78619f07685739166a231e41"
  }
};
const url = new URL(process.env.GEOSUB_VERSION_UPGRADE_DATABASE_URL);
assert(["127.0.0.1", "localhost"].includes(url.hostname));
assert(/^\/geosub_price_version_test_[a-z0-9_]+_e2e$/.test(url.pathname));
const env = {
  ...process.env, DATABASE_URL: url.href, GEOSUB_SCHEMA_MODE: "complete-schema",
  PGHOST: url.hostname, PGPORT: url.port || "5432",
  PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: url.pathname.slice(1),
};
delete env.PGOPTIONS;
const db = new Client({ connectionString: url.href });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "geosub-price-upgrade-"));
const old = path.join(temp, "baseline");
const sourceFile = path.join(root, "geosub-backend/sql/schema/060_formal_price_versions.sql");
const sql = fs.readFileSync(sourceFile, "utf8");
const sha = value => createHash("sha256").update(value).digest("hex");
const clean = value => String(value).replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]");
const roles = ["version_writer_", "version_reader_"].map(prefix => prefix + randomBytes(5).toString("hex"));
const restoreName = url.pathname.slice(1).replace(/_e2e$/, "_restore_e2e");
let legacy, writer, reader, ownedRestore = false, createdRoles = false, checks = 0;

function run(command, args, cwd = app, extra = {}) {
  const result = spawnSync(command, args, {
    cwd, env: { ...env, ...extra }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw Error(command + " failed: " + clean((result.stdout || "") + (result.stderr || "")).slice(-2200));
  }
  return result.stdout;
}

const psqlArgs = file => [
  "--no-psqlrc", "--host", env.PGHOST, "--port", env.PGPORT, "--username", env.PGUSER,
  "--dbname", url.pathname.slice(1), "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "--file", file,
];
async function psql(file) {
  return new Promise((resolve, reject) => {
    const child = spawn("psql", psqlArgs(file), { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", value => { output += value; });
    child.stderr.on("data", value => { output += value; });
    child.once("error", reject);
    child.once("exit", code => resolve({ code, output: clean(output) }));
  });
}

async function business() {
  const result = {};
  for (const table of ["products", "plans", "region_prices", "price_observations", "admin_users", "audit_logs"]) {
    result[table] = (await db.query("SELECT * FROM public." + table + " ORDER BY id")).rows;
  }
  return result;
}
async function registry() {
  return {
    sql: (await db.query("SELECT * FROM geosub_schema_migrations ORDER BY filename")).rows,
    prisma: (await db.query("SELECT * FROM _prisma_migrations ORDER BY migration_name")).rows,
  };
}
const latest = async () => (await db.query(
  "SELECT * FROM public.price_dataset_versions ORDER BY revision DESC LIMIT 1",
)).rows[0];

async function main() {
  await db.connect();
  const fixture = require("./e2e-fixture.cjs");
  const timing = {};
  let backup, after, beforeRegistry;
  try {
    const pgTools = selectPgTools((await db.query("SHOW server_version_num")).rows[0].server_version_num, env, temp);
    const archiveTool = (tool, args) => {
      const call = pgTools.invocation(tool, args);
      return run(call.command, call.args);
    };
    console.log(JSON.stringify({ postgresTools: { major: pgTools.major, mode: pgTools.mode } }));
    assert.equal((await db.query("SELECT to_regclass('public.products') AS name")).rows[0].name, null);
    fs.mkdirSync(old);
    const archive = spawnSync("git", [
      "-C", root, "archive", baseline, "VERSION", "geosub-backend", "ai-price-site/scripts", "ai-price-site/prisma",
      "ai-price-site/lib", "ai-price-site/components", "ai-price-site/app/api/internal/content/recover/route.ts",
      "ai-price-site/prisma.config.ts", "ai-price-site/package.json", "ai-price-site/package-lock.json",
    ], { maxBuffer: 128 * 1024 * 1024 });
    assert.equal(archive.status, 0, "Exact retained source unavailable; fetch complete history");
    assert.equal(spawnSync("tar", ["-x", "-C", old], { input: archive.stdout }).status, 0);
    const policy = require(path.join(root, "geosub-backend/deploy/linux-arm64/rolling-content-compatibility.json"));
    const contract = require(path.join(root, "geosub-backend/deploy/linux-arm64/content-release-contract.cjs"));
    const plan = contract.rollbackPlan(root, old, policy);
    assert.equal(plan.mode, "audited-compatible-readers");
    assert.equal(plan.pair.from, "91774d6e2a06cafd6b7175437184e3624109d6815586d043b61f021f89d7321c", "Unexpected candidate rendering fingerprint");
    assert.deepEqual(plan.targets, [{ id: "overview:en:chatgpt", facts: false }]);
    for (const file of Object.keys({ ...controllerChanges, ...v4ReaderChanges })) assert(policy.files.includes(file));
    for (const file of policy.files.filter(file => !["VERSION", "ai-price-site/prisma/schema.prisma"].includes(file))) {
      const candidateHash = sha(fs.readFileSync(path.join(root, file)));
      const expected = controllerChanges[file] || v4ReaderChanges[file];
      const retainedPath = path.join(old, file);
      if (expected?.retained === null) {
        assert.equal(fs.existsSync(retainedPath), false, `${file}: unexpected retained file`);
      }
      const retainedHash = expected?.retained === null ? null : sha(fs.readFileSync(retainedPath));
      if (expected) {
        assert.equal(retainedHash, expected.retained, `${file}: retained contract changed`);
        assert.equal(candidateHash, expected.candidate, `${file}: unexpected contract change`);
      } else {
        assert.equal(candidateHash, retainedHash, file);
      }
    }
    run(process.execPath, [path.join(root, "scripts/check-release-version.mjs"),
      "--root", root, "--baseline-ref", baseline]);
    fs.symlinkSync(path.join(app, "node_modules"), path.join(old, "ai-price-site/node_modules"));
    fs.symlinkSync(path.join(app, "node_modules"), path.join(temp, "node_modules"));
    run(process.execPath, ["scripts/migrate-database.cjs"], path.join(old, "ai-price-site"));
    run(process.execPath, ["scripts/seed-e2e.cjs"], path.join(old, "ai-price-site"));

    const schema = fs.readFileSync(path.join(old, "ai-price-site/prisma/schema.prisma"), "utf8");
    const generator = 'generator client {\n  provider = "prisma-client-js"\n}\n';
    assert(schema.startsWith(generator));
    const generated = path.join(temp, "old-client");
    const derived = "generator client {\n  provider = \"prisma-client-js\"\n  output = "
      + JSON.stringify(generated) + "\n}\n" + schema.slice(generator.length);
    const schemaFile = path.join(temp, "old.prisma");
    fs.writeFileSync(schemaFile, derived);
    run(process.execPath, ["node_modules/prisma/build/index.js", "generate", "--schema", schemaFile]);
    const { PrismaClient } = require(generated);
    legacy = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    assert.equal(legacy.priceDatasetVersion, undefined);
    const oldRows = JSON.stringify(await legacy.regionPrice.findMany({ orderBy: { id: "asc" } }));
    const before = await business(); beforeRegistry = await registry(); checks++;

    for (const role of roles) await db.query("CREATE ROLE " + role + " NOLOGIN");
    createdRoles = true;
    await db.query("GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO " + roles[0]);
    await db.query("GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO " + roles[0]);
    await db.query("GRANT SELECT ON ALL TABLES IN SCHEMA public TO " + roles[1]);
    writer = new Client({ connectionString: url.href }); await writer.connect();
    reader = new Client({ connectionString: url.href }); await reader.connect();
    await writer.query("SET ROLE " + roles[0]);
    await reader.query("SET ROLE " + roles[1]);
    await writer.query("BEGIN");
    await writer.query("UPDATE region_prices SET last_checked_at=now() WHERE id=$1", [fixture.regionPriceId]);
    const started = Date.now(), pending = psql(sourceFile);
    await reader.query("SET statement_timeout='1s'");
    await reader.query("SELECT count(*) FROM region_prices");
    const blocked = await pending; timing.lockTimeoutMs = Date.now() - started;
    assert.notEqual(blocked.code, 0); assert.match(blocked.output, /55P03|lock timeout/);
    assert(timing.lockTimeoutMs >= 4500 && timing.lockTimeoutMs < 15000);
    await writer.query("ROLLBACK");
    assert.equal((await db.query("SELECT to_regclass('public.price_dataset_versions') AS name")).rows[0].name, null);
    assert.deepEqual(await business(), before); assert.deepEqual(await registry(), beforeRegistry); checks++;

    const broken = path.join(temp, "atomic-failure.sql");
    assert(sql.includes("SELECT record_formal_price_version();"));
    fs.writeFileSync(broken, sql.replace("SELECT record_formal_price_version();", "SELECT 1/0;"));
    const failed = await psql(broken);
    assert.notEqual(failed.code, 0); assert.match(failed.output, /22012|division by zero/);
    assert.equal((await db.query("SELECT to_regclass('public.price_dataset_versions') AS name")).rows[0].name, null);
    assert.deepEqual(await business(), before); checks++;

    const dump = path.join(temp, "synthetic-before-upgrade.dump");
    archiveTool("pg_dump", ["--format=custom", "--file", dump, url.pathname.slice(1)]);
    const bytes = fs.readFileSync(dump);
    assert.equal(bytes.subarray(0, 5).toString(), "PGDMP");
    const catalog = archiveTool("pg_restore", ["--list", dump]);
    assert(catalog.includes("region_prices"));
    backup = { bytes: bytes.length, sha256: sha(bytes), catalogVerified: true, syntheticOnly: true }; checks++;

    run(process.execPath, ["scripts/migrate-database.cjs"]);
    assert.deepEqual(await business(), before);
    assert.equal(JSON.stringify(await legacy.regionPrice.findMany({ orderBy: { id: "asc" } })), oldRows);
    const initial = await latest(); assert.equal(initial.revision, "1");
    after = await registry();
    assert.deepEqual(after.sql.filter(row => !beforeRegistry.sql.some(oldRow => oldRow.id === row.id))
      .map(row => row.filename), [
        "sql/schema/060_formal_price_versions.sql", "sql/schema/061_app_store_review_isolation.sql",
        "sql/schema/062_game_offers.sql", "sql/schema/063_software_auto_publication_gate.sql",
        "sql/schema/064_price_review_platform_isolation.sql",
        "sql/schema/065_app_store_plan_order_guard.sql",
        "sql/schema/066_collector_queue_stage_timeouts.sql",
        "sql/schema/067_app_store_approval_order.sql",
        "sql/schema/068_app_store_identity_signals.sql",
        "sql/schema/069_app_store_focused_rechecks.sql",
      ]);
    assert.deepEqual(after.prisma.filter(row => !beforeRegistry.prisma.some(oldRow => oldRow.id === row.id))
      .map(row => row.migration_name), [
        "20261031090000_formal_price_versions", "20261101110000_app_store_review_isolation",
        "20261211093000_price_review_platform_isolation",
        "20261211101500_app_store_plan_order_guard",
        "20261211110000_collector_queue_stage_timeouts",
        "20261228100000_app_store_approval_order",
        "20261228101000_app_store_identity_signals",
        "20261228102000_app_store_focused_rechecks",
      ]);
    run("psql", psqlArgs(path.join(root, "geosub-backend/tests/price-review-platform-isolation.sql")));
    run(process.execPath, [path.join(root, "geosub-backend/tests/app-store-plan-order.mjs")]);
    run(process.execPath, [path.join(root, "geosub-backend/tests/node-app-store-collection.mjs")]);
    run(process.execPath, [path.join(root, "geosub-backend/tests/collector-queue-stages.mjs")]);
    run(process.execPath, [path.join(root, "geosub-backend/tests/manual-app-store-dispatch.cjs")]);
    for (const row of beforeRegistry.sql) assert(after.sql.some(value => JSON.stringify(value) === JSON.stringify(row)));
    for (const row of beforeRegistry.prisma) assert(after.prisma.some(value => JSON.stringify(value) === JSON.stringify(row)));
    checks++;
    run(process.execPath, ["scripts/migrate-database.cjs"]);
    assert.deepEqual(await registry(), after); assert.deepEqual(await latest(), initial);
    assert.deepEqual(await business(), before); checks++;
    assert.equal((await psql(sourceFile)).code, 0);
    assert.deepEqual(await latest(), initial);
    assert.equal((await psql(path.join(app, "prisma/migrations/20261031090000_formal_price_versions/migration.sql"))).code, 0);
    assert.deepEqual(await latest(), initial); assert.deepEqual(await business(), before); checks++;

    await writer.query("UPDATE region_prices SET last_checked_at=now() WHERE id=$1", [fixture.regionPriceId]);
    assert.deepEqual(await latest(), initial); checks++;
    await writer.query("UPDATE region_prices SET local_price=local_price+1 WHERE id=$1", [fixture.regionPriceId]);
    assert.equal((await latest()).revision, "2");
    await writer.query("SELECT approve_price_observation($1)", [fixture.observationId]);
    assert.equal((await latest()).revision, "3"); checks++;
    for (const statement of [
      "UPDATE price_dataset_versions SET price_count=0",
      "DELETE FROM price_dataset_versions", "SELECT * FROM price_dataset_version_state",
      "SELECT record_formal_price_version()",
    ]) await assert.rejects(writer.query(statement), error => error.code === "42501");
    await reader.query("SELECT * FROM price_dataset_versions");
    await assert.rejects(reader.query("UPDATE region_prices SET local_price=0"), error => error.code === "42501");
    checks++;
    const writerUrl = new URL(url);
    writerUrl.searchParams.set("options", "-c role=" + roles[0]);
    await legacy.$disconnect();
    legacy = new PrismaClient({ adapter: new PrismaPg({ connectionString: writerUrl.href }) });
    assert.equal(legacy.priceDatasetVersion, undefined);
    const oldPrice = await legacy.regionPrice.findUniqueOrThrow({ where: { id: fixture.regionPriceId } });
    await legacy.regionPrice.update({ where: { id: oldPrice.id }, data: { localPrice: Number(oldPrice.localPrice) + 1 } });
    assert.equal((await latest()).revision, "4"); checks++;

    const stateBefore = (await db.query("SELECT * FROM price_dataset_version_state")).rows;
    const versionBefore = await latest();
    await writer.query("UPDATE region_prices SET last_checked_at=now()");
    assert.deepEqual((await db.query("SELECT * FROM price_dataset_version_state")).rows, stateBefore);
    assert.deepEqual(await latest(), versionBefore); checks++;
    const rowsBefore = await business();
    await db.query("ALTER TABLE price_dataset_versions ADD CONSTRAINT local_failure CHECK(revision<=4)");
    try {
      await writer.query("BEGIN");
      await writer.query("UPDATE region_prices SET local_price=local_price+1 WHERE id=$1", [oldPrice.id]);
      await assert.rejects(writer.query("COMMIT"), error => error.code === "23514");
      await writer.query("ROLLBACK");
      assert.deepEqual(await business(), rowsBefore); assert.deepEqual(await latest(), versionBefore); checks++;
    } finally { await db.query("ALTER TABLE price_dataset_versions DROP CONSTRAINT local_failure"); }

    const snapshot = await latest();
    const batch = Date.now();
    await db.query("BEGIN");
    await db.query(`
      WITH extra AS (
        INSERT INTO plans(product_id,slug,name,billing_cycle,status)
        SELECT $1,'version-bench-'||n,'Synthetic version benchmark '||n,'monthly','published'
        FROM generate_series(1,5000) n RETURNING id
      )
      INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,
        billing_platform,status,data_quality,primary_source_id)
      SELECT $1,extra.id,rp.country_id,10,'USD',10,'ios','published','verified',rp.primary_source_id
      FROM extra CROSS JOIN region_prices rp WHERE rp.id=$2
    `, [fixture.productId, fixture.regionPriceId]);
    await db.query("COMMIT"); timing.publish5000Ms = Date.now() - batch;
    assert.equal(BigInt((await latest()).revision), BigInt(snapshot.revision) + 1n); checks++;
    const largeVersion = await latest();
    const state = (await db.query("SELECT * FROM price_dataset_version_state")).rows;
    const fresh = Date.now();
    await writer.query("UPDATE region_prices SET last_checked_at=now()");
    timing.freshness5000Ms = Date.now() - fresh;
    assert.deepEqual(await latest(), largeVersion);
    assert.deepEqual((await db.query("SELECT * FROM price_dataset_version_state")).rows, state); checks++;

    const adminUrl = new URL(url); adminUrl.pathname = "/postgres";
    const admin = new Client({ connectionString: adminUrl.href }); await admin.connect();
    try {
      assert.equal((await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [restoreName])).rowCount, 0);
      await admin.query("CREATE DATABASE " + restoreName); ownedRestore = true;
      archiveTool("pg_restore", ["--no-owner", "--exit-on-error", "--dbname", restoreName, dump]);
      const restoredUrl = new URL(url); restoredUrl.pathname = "/" + restoreName;
      const restored = new Client({ connectionString: restoredUrl.href }); await restored.connect();
      try {
        for (const [table, rows] of Object.entries(before)) {
          assert.deepEqual((await restored.query("SELECT * FROM " + table + " ORDER BY id")).rows, rows);
        }
        assert.equal((await restored.query(
          "SELECT to_regclass('public.price_dataset_versions') AS name",
        )).rows[0].name, null);
        backup.restoredBusinessRowsMatch = true; checks++;
      } finally { await restored.end(); }
    } finally {
      if (ownedRestore) { await admin.query("DROP DATABASE " + restoreName); ownedRestore = false; }
      await admin.end();
    }
    console.log(JSON.stringify({
      passed: true, checks, baseline, migrationSha256: sha(sql), timing, backup,
      oldClientAndLegacyApproval: true, historyPreserved: true, existingChecksumsPreserved: true,
      metadataPrivilegesVerified: true, atomicFailuresVerified: true, applicationRollbackKeepsLedger: true,
      syntheticRows: 5000, productionTouched: false,
    }));
  } finally {
    await legacy?.$disconnect(); await writer?.end(); await reader?.end();
    if (createdRoles) for (const role of roles) {
      await db.query("DROP OWNED BY " + role);
      await db.query("DROP ROLE " + role);
    }
    await db.end();
    assert(path.basename(temp).startsWith("geosub-price-upgrade-"));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(clean(error.message)); process.exitCode = 1; });
