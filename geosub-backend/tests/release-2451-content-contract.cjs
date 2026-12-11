// Run with --candidate to check a 2.45.1 checkout, and --postgres for the local receipt gate.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const os = require("node:os");
const path = require("node:path");
const { gunzipSync } = require("node:zlib");
const { hash, fingerprint, rollbackPlan, targets } = require("../deploy/linux-arm64/content-release-contract.cjs");
const { checkRollbackContent } = require("../deploy/linux-arm64/content-release-fence.cjs");

const root = path.resolve(__dirname, "../..");
const registry = "geosub-backend/deploy/linux-arm64/rolling-content-compatibility.json";
const online = "5bcf5061a5b1a56aa92e31ea09ca727b99bc880a";
const releaseInput = "48d20f747db231853a6fb07979f1c270eef27eb6";
const releaseHash = "7af1b23081bac63ac0f64bbd5d16a6b44f0e74fefefb53517fb14f12af2de624";
const readGit = (commit, file) => execFileSync("git", ["show", commit + ":" + file], {
  cwd: root, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
});
const oldPolicy = JSON.parse(readGit(online, registry));
const registered = JSON.parse(readFileSync(path.join(root, registry)));
// Replays after later releases still use the exact historical controller file scope.
const policy = { files: oldPolicy.files, approvedPairs: registered.approvedPairs };
const retainedBytes = require("../../ai-price-site/scripts/fixtures/retained-content-contracts.json");
const plain = [{ id: "overview:en:chatgpt", facts: false }];

function exportReader(dir, commit, expectedFiles) {
  for (const file of oldPolicy.files) {
    let bytes;
    if (retainedBytes[commit]) {
      const fixture = retainedBytes[commit][file];
      if (fixture) {
        bytes = gunzipSync(Buffer.from(fixture.gzipBase64.join(""), "base64"));
        assert.equal(hash(bytes), fixture.sha256, file);
      }
    } else {
      try { bytes = readGit(commit, file); } catch (error) {
        if (expectedFiles.includes(file)) throw error;
      }
    }
    if (!bytes) {
      assert(!expectedFiles.includes(file), "Missing retained bytes for " + file);
      continue;
    }
    const output = path.join(dir, file);
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, bytes);
  }
}

function verifiedRevision(target, withFacts) {
  const attemptId = randomUUID();
  const content = { title: "Fixture", heading: "Fixture", description: withFacts ? "{{monthly_price}}" : "Plain",
    sections: [], faqs: [], sources: [] };
  const canonical = "https://geosub.org" + target.path;
  const hashes = Object.fromEntries(["title","h1","description","faq","editorial","sources","version"].map(k => [k, hash(k)]));
  hashes.canonical = hash(canonical);
  const proof = { version: "1", modeGeneration: "0", outputHashes: hashes };
  if (withFacts) { proof.factsHash = hash("fixture facts"); hashes.factsHash = hash(proof.factsHash); }
  return [
    ["state", { version: 1, receipt: "verified", attemptId }],
    ["revision:1", { version: 1, targetId: target.id, content, hash: hash(JSON.stringify(content)) }],
    ["attempt:" + attemptId, { id: attemptId, version: 1, status: "verified", targetId: target.id,
      evidence: { status: "verified", stage: "complete", purge: { url: canonical }, origin: proof, public: proof } }],
  ].map(([suffix, valueJson]) => ({ settingKey: target.prefix + suffix, label: "Fixture", valueJson }));
}

async function checkPostgres(directions, claudeRollback) {
  const url = new URL(process.env.DATABASE_URL);
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && /^\/geosub_release_\d{8}$/.test(url.pathname));
  const requireApp = createRequire(path.join(root, "ai-price-site/package.json"));
  const { PrismaClient } = requireApp("@prisma/client");
  const { PrismaPg } = requireApp("@prisma/adapter-pg");
  const schema = "release_2451_" + randomUUID().replaceAll("-", "");
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }, { schema }) });
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    await admin.$executeRawUnsafe(`CREATE TABLE "${schema}".site_settings (LIKE public.site_settings INCLUDING ALL)`);
    for (const target of targets) {
      for (const facts of [false, true]) {
        await db.siteSetting.deleteMany({});
        await db.siteSetting.createMany({ data: verifiedRevision(target, facts) });
        const before = await db.siteSetting.findMany({ orderBy: { settingKey: "asc" } });
        if (target !== targets[0]) await checkRollbackContent(db, claudeRollback);
        for (const direction of directions) {
          if (target === targets[0] && !facts) await checkRollbackContent(db, direction);
          else await assert.rejects(checkRollbackContent(db, direction), /Rollback blocked/);
        }
        assert.deepEqual(await db.siteSetting.findMany({ orderBy: { settingKey: "asc" } }), before);
      }
    }
    await db.siteSetting.deleteMany({});
    const unverified = verifiedRevision(targets[0], false);
    unverified[0].valueJson.receipt = "pending";
    await db.siteSetting.createMany({ data: unverified });
    for (const direction of directions) await assert.rejects(checkRollbackContent(db, direction), /Rollback blocked/);
  } finally {
    await db.$disconnect();
    try { await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
    finally { await admin.$disconnect(); }
  }
}

async function main() {
  const temp = mkdtempSync(path.join(os.tmpdir(), "geosub-2451-"));
  const retained = path.join(temp, "2.45.0");
  const release = path.join(temp, "2.45.1");
  try {
    exportReader(retained, online, policy.files);
    exportReader(release, releaseInput, policy.files);
    writeFileSync(path.join(release, "VERSION"), "2.45.1\n");
    assert.deepEqual(policy.files.filter(file =>
      !readFileSync(path.join(retained, file)).equals(readFileSync(path.join(release, file)))), ["VERSION"]);
    assert.equal(fingerprint(release, policy.files), releaseHash);
    if (process.argv.includes("--candidate")) {
      assert.deepEqual(registered.files, oldPolicy.files);
      assert.equal(fingerprint(root, registered.files), releaseHash);
    }
    const oldHash = fingerprint(retained, policy.files);
    const oldPairs = oldPolicy.approvedPairs.filter(pair => pair.from === oldHash);
    assert.equal(oldPairs.length, 8);
    const directions = [{ from: release, to: retained, policy }, { from: retained, to: release, policy }];
    for (const { from, to } of directions) {
      const result = rollbackPlan(from, to, policy);
      assert.equal(result.mode, "audited-compatible-readers");
      assert.deepEqual(result.targets, plain);
    }
    let claudeRollback;
    for (const original of oldPairs) {
      const matches = policy.approvedPairs.filter(pair => pair.from === releaseHash && pair.to === original.to);
      assert.equal(matches.length, 1);
      const [pair] = matches;
      assert.equal(pair.retainedCommit, original.retainedCommit);
      assert.deepEqual(pair.toFiles, original.toFiles);
      assert.deepEqual(pair.targets, original.targets);
      const historical = path.join(temp, pair.retainedCommit);
      exportReader(historical, pair.retainedCommit, pair.toFiles || policy.files);
      assert.equal(fingerprint(historical, pair.toFiles || policy.files), original.to);
      assert.deepEqual(rollbackPlan(release, historical, policy).targets, original.targets);
      assert.equal(rollbackPlan(historical, release, policy).mode, "code-default-required");
      if (pair.targets.length === 3) claudeRollback = { from: release, to: historical, policy };
    }
    assert(claudeRollback);
    if (process.argv.includes("--postgres")) await checkPostgres(directions, claudeRollback);
    writeFileSync(path.join(retained, "ai-price-site/lib/product-canvas.ts"), "changed reader");
    for (const { from, to } of directions) assert.equal(rollbackPlan(from, to, policy).mode, "code-default-required");
    writeFileSync(path.join(retained, "ai-price-site/lib/product-canvas.ts"), readGit(online, "ai-price-site/lib/product-canvas.ts"));
    rmSync(path.join(release, "VERSION"));
    assert.equal(rollbackPlan(release, retained, policy).mode, "code-default-required");
    console.log(JSON.stringify({ releaseHash, directDirections: 2, historicalRollbacks: 8, historicalReverseDenied: 8,
      modifiedAndMissingReadersDenied: true, actualCandidateCompared: process.argv.includes("--candidate"),
      postgresReceiptsAndExcludedTargets: process.argv.includes("--postgres") }));
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
