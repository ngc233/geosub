import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const appDir = dirname(fileURLToPath(import.meta.url));
const upgrade = readFileSync(
  resolve(appDir, "..", "..", "geosub-backend", "deploy", "linux-arm64", "upgrade.sh"),
  "utf8",
);
const rollback = readFileSync(
  resolve(appDir, "..", "..", "geosub-backend", "deploy", "linux-arm64", "rollback.sh"),
  "utf8",
);
const postDeployCheck = readFileSync(
  resolve(
    appDir,
    "..",
    "..",
    "geosub-backend",
    "deploy",
    "linux-arm64",
    "post-deploy-check.sh",
  ),
  "utf8",
);
const localMigrationRunner = readFileSync(
  resolve(appDir, "..", "scripts", "apply-local-sql.cjs"),
  "utf8",
);
const migrationAudit = readFileSync(
  resolve(appDir, "..", "scripts", "check-migrations.cjs"),
  "utf8",
);
const releaseCheck = readFileSync(
  resolve(appDir, "..", "..", "scripts", "release-check.ps1"),
  "utf8",
);
const ciWorkflow = readFileSync(
  resolve(appDir, "..", "..", ".github", "workflows", "ci.yml"),
  "utf8",
);
const packageJson = JSON.parse(
  readFileSync(resolve(appDir, "..", "package.json"), "utf8"),
) as {
  scripts: Record<string, string>;
};
const sitemapBudgetCheck = readFileSync(
  resolve(appDir, "..", "scripts", "check-sitemap-budget.mts"),
  "utf8",
);
const windowsExchangeRateTaskInstaller = readFileSync(
  resolve(
    appDir,
    "..",
    "..",
    "geosub-backend",
    "scripts",
    "install-exchange-rate-sync-task.ps1",
  ),
  "utf8",
);
const windowsExchangeRateTaskRunner = readFileSync(
  resolve(
    appDir,
    "..",
    "..",
    "geosub-backend",
    "scripts",
    "run-exchange-rate-sync.ps1",
  ),
  "utf8",
);

function getCiJob(jobName: string) {
  const marker = `\n  ${jobName}:\n`;
  const start = ciWorkflow.indexOf(marker);
  assert.notEqual(start, -1, `Missing CI job: ${jobName}`);

  const jobStart = start + marker.length;
  const remainingWorkflow = ciWorkflow.slice(jobStart);
  const nextJobOffset = remainingWorkflow.search(/\n  [a-z][a-z0-9_-]*:\n/);

  return nextJobOffset === -1
    ? remainingWorkflow
    : remainingWorkflow.slice(0, nextJobOffset);
}

function assertCiStepOrder(jobName: string, stepNames: string[]) {
  const job = getCiJob(jobName);
  let previousIndex = -1;

  for (const stepName of stepNames) {
    const stepIndex = job.indexOf(`- name: ${stepName}`);
    assert.notEqual(stepIndex, -1, `Missing ${stepName} in CI job ${jobName}`);
    assert.ok(
      stepIndex > previousIndex,
      `${stepName} must run later in CI job ${jobName}`,
    );
    previousIndex = stepIndex;
  }
}

test("clean CI jobs generate Prisma Client before Prisma-dependent checks", () => {
  assert.equal(
    ciWorkflow.match(/- name: Generate Prisma Client/g)?.length,
    5,
  );
  assert.equal(ciWorkflow.match(/run: npx prisma generate/g)?.length, 5);

  assertCiStepOrder("code", [
    "Install dependencies",
    "Generate Prisma Client",
    "Typecheck",
  ]);
  assertCiStepOrder("content", [
    "Install dependencies",
    "Generate Prisma Client",
    "Prepare schema for sitemap inspection",
    "Check sitemap budget",
  ]);
  assertCiStepOrder("database", [
    "Install dependencies",
    "Generate Prisma Client",
    "Apply migrations",
  ]);
  assertCiStepOrder("content-release", [
    "Install dependencies",
    "Generate Prisma Client",
    "Apply canonical schema without backfills",
    "Test exact rollback and all-target admission",
  ]);
  assert.match(getCiJob("content-release"), /fetch-depth: 0/);
  assert.match(getCiJob("content-release"), /npm run test:content-release && npm run test:content-store/);
  assertCiStepOrder("e2e", [
    "Install dependencies",
    "Generate Prisma Client",
    "Run isolated browser tests",
  ]);
});

test("ARM64 upgrades persist deployment evidence before changing runtime state", () => {
  assert.match(upgrade, /PREVIOUS_COMMIT="\$\(repo_commit\)"/);
  assert.match(upgrade, /ATTEMPT_FILE=/);
  assert.match(upgrade, /write_attempt_state "started"/);
  assert.match(upgrade, /GEOSUB_PREVIOUS_COMMIT/);
  assert.match(upgrade, /GEOSUB_TARGET_COMMIT/);
  assert.match(upgrade, /GEOSUB_BACKUP_PATH/);
});

test("ARM64 upgrade failures restart runtime and retain the verified backup", () => {
  assert.match(upgrade, /trap 'deployment_failed/);
  assert.match(upgrade, /sha256sum -c "\$BACKUP_PATH\.sha256"/);
  assert.match(upgrade, /write_attempt_state "failed"/);
  assert.match(upgrade, /start_runtime_services/);
  assert.match(upgrade, /best-effort basis/);
});

test("successful ARM64 upgrades record health-gated completion", () => {
  assert.match(upgrade, /CURRENT_STEP="product_logos"/);
  assert.match(upgrade, /npm run sync:logos/);
  assert.match(
    upgrade,
    /export NODE_ENV=production GEOSUB_LOGO_STORAGE_DIR='\$LOGO_STORAGE_DIR'/,
  );
  assert.match(
    postDeployCheck,
    /export NODE_ENV=production GEOSUB_LOGO_STORAGE_DIR='\$LOGO_STORAGE_DIR'/,
  );
  assert.match(upgrade, /CURRENT_STEP="post_deploy_health"/);
  assert.match(upgrade, /post-deploy-check\.sh/);
  assert.match(upgrade, /write_attempt_state "succeeded"/);
  assert.match(upgrade, /trap - ERR/);
  assert.match(upgrade, /sort -nr \| sed -n '1p' \| cut/);
  assert.match(postDeployCheck, /sort -nr \| sed -n '1p' \| cut/);
  assert.doesNotMatch(upgrade, /sort -nr \| head -n 1 \| cut/);
  assert.doesNotMatch(postDeployCheck, /sort -nr \| head -n 1 \| cut/);
});

test("rollback requires the exact deployment ID and trusted evidence", () => {
  assert.match(rollback, /--confirm DEPLOYMENT_ID/);
  assert.match(rollback, /CONFIRM_ID[\s\S]*GEOSUB_DEPLOYMENT_ID/);
  assert.match(rollback, /mode 0600/);
  assert.match(rollback, /sha256sum -c "\$GEOSUB_BACKUP_PATH\.sha256"/);
});

test("rollback restores recorded code without silently restoring the database", () => {
  assert.match(rollback, /checkout --detach/);
  assert.match(rollback, /npm run build/);
  assert.match(rollback, /post-deploy-check\.sh/);
  assert.match(rollback, /GEOSUB_ROLLBACK_DATABASE_RESTORED/);
  assert.match(rollback, /GEOSUB_BRANCH=detached-rollback/);
  assert.match(rollback, /RELEASE_DIR\/current\.env/);
  assert.doesNotMatch(rollback, /pg_restore/);
});

test("post-deploy gate verifies the public canonical host and sitemap budget", () => {
  assert.match(postDeployCheck, /GEOSUB_PUBLIC_SITE_URL/);
  assert.match(postDeployCheck, /GEOSUB_PUBLIC_WWW_URL/);
  assert.match(postDeployCheck, /GEOSUB_MAX_SITEMAP_URLS/);
  assert.match(postDeployCheck, /url_effective/);
  assert.match(postDeployCheck, /public www URL resolves to canonical host/);
  assert.match(postDeployCheck, /public sitemap URL budget/);
  assert.match(postDeployCheck, /public sitemap excludes staged locale URLs/);
  assert.match(postDeployCheck, /public sitemap contains canonical path URLs only/);
  assert.match(postDeployCheck, /exec node .*\/probe-sitemap-urls\.mjs"/);
  assert.ok(postDeployCheck.includes(
    '"$CANONICAL_SITE_URL" "$PUBLIC_SITE_URL" "$sitemap_url_count" "$failures" "$warnings" <<< "$sitemap_urls"',
  ));
  assert.doesNotMatch(postDeployCheck, /xargs .*sh -c/);
  const probe = readFileSync(
    resolve(appDir, "../../geosub-backend/deploy/linux-arm64/probe-sitemap-urls.mjs"),
    "utf8",
  );
  assert.match(probe, /every public sitemap URL returns direct HTTP 200/);
  assert.match(probe, /status !== 200/);
  assert.match(probe, /keepAlive: true/);
  assert.match(probe, /process\.env\.POST_DEPLOY_SITEMAP_CONCURRENCY/);
  assert.match(postDeployCheck, /GEOSUB_MAX_SITEMAP_URLS:-500/);
  assert.match(
    postDeployCheck,
    /zh-tw-plan-paths\.json[\s\S]*ja\|ko\|es\|tr\|ar\|fr\|it\|de\|pt/,
  );
});

test("deployment probes use the dedicated process and database health endpoint", () => {
  assert.match(postDeployCheck, /127\.0\.0\.1:3000\/api\/health/);
  assert.doesNotMatch(postDeployCheck, /WEB_HEALTH_URL:-http:\/\/127\.0\.0\.1:3000\/zh\/ai-pricing/);
});

test("Windows exchange-rate scheduling stays inside the freshness window", () => {
  assert.match(windowsExchangeRateTaskInstaller, /\[int\]\$IntervalHours = 12/);
  assert.match(windowsExchangeRateTaskInstaller, /AddHours\(\$IntervalHours\)/);
  assert.match(windowsExchangeRateTaskInstaller, /-Trigger \$triggers/);
  assert.match(
    windowsExchangeRateTaskInstaller,
    /StartWhenAvailable/,
  );
  assert.doesNotMatch(
    windowsExchangeRateTaskInstaller,
    /-Trigger \$trigger\b/,
  );
  assert.match(
    windowsExchangeRateTaskRunner,
    /-QuoteCurrencies \(\$QuoteCurrencies -join ","\)/,
  );
});

test("post-deploy gate verifies the public pricing CDN cache contract", () => {
  assert.match(postDeployCheck, /cdn-cache-control:/i);
  assert.match(postDeployCheck, /s-maxage=300/);
  assert.match(postDeployCheck, /cf-cache-status:/i);
  assert.match(postDeployCheck, /public-pricing-cache-rule\.md/);
  assert.match(postDeployCheck, /HIT\|MISS\|EXPIRED\|STALE\|UPDATING\|REVALIDATED/);
});

test("full release gate generates the database-backed sitemap and enforces page budgets", () => {
  assert.match(packageJson.scripts["preflight:full"], /check:sitemap/);
  assert.match(packageJson.scripts["check:sitemap"], /check-sitemap-budget\.mts/);
  assert.match(sitemapBudgetCheck, /getProductPaths\(\)/);
  assert.match(sitemapBudgetCheck, /getArticlePaths\(new Date\(\)\)/);
  assert.match(sitemapBudgetCheck, /seoSitemapBudgets\.total/);
  assert.match(sitemapBudgetCheck, /seoSitemapBudgets\.productPlanPages/);
  assert.match(sitemapBudgetCheck, /seoSitemapBudgets\.guideDetailPages/);
  assert.match(sitemapBudgetCheck, /seoSitemapBudgets\.currencyPairPages/);
  assert.match(sitemapBudgetCheck, /stagedLocalePaths\.length/);
  assert.match(sitemapBudgetCheck, /const paths = \[\.\.\.new Set\(rawPaths\)\]/);
  assert.match(sitemapBudgetCheck, /duplicateUrls: 0/);
  assert.match(sitemapBudgetCheck, /mergedDuplicateUrls/);
});

test("local migrations are immutable and both canonical registries are audited", () => {
  assert.match(localMigrationRunner, /Migration checksum changed after it was applied/);
  assert.doesNotMatch(localMigrationRunner, /ON CONFLICT[\s\S]*DO UPDATE/);
  assert.match(localMigrationRunner, /hasLegacyBaseline/);
  assert.match(localMigrationRunner, /Legacy baseline-compatible/);
  assert.doesNotMatch(localMigrationRunner, /Registered compatibility alias/);
  assert.match(localMigrationRunner, /baselineCutoverFile/);
  assert.match(migrationAudit, /geosub_schema_migrations/);
  assert.match(migrationAudit, /geosub_backfill_migrations/);
  assert.match(migrationAudit, /_prisma_migrations/);
  assert.match(migrationAudit, /entry\.legacyFile/);
  assert.match(migrationAudit, /checksum mismatch/);
  assert.match(migrationAudit, /not registered/);
});

test("release gate rejects secrets in tracked and untracked candidate files", () => {
  assert.match(releaseCheck, /Test-RepositorySecrets/);
  assert.match(
    releaseCheck,
    /ls-files --cached --others --exclude-standard/,
  );
  assert.match(releaseCheck, /secret-bearing filename prepared for commit/);
  assert.match(releaseCheck, /private-key header/);
  assert.match(releaseCheck, /database URL with embedded credentials/);
  assert.match(releaseCheck, /isDocumentedPlaceholder/);
  assert.match(releaseCheck, /127\.0\.0\.1/);
  assert.match(releaseCheck, /\.example\.com/);
  assert.match(releaseCheck, /found in commit candidates/);
  assert.match(releaseCheck, /Repository secrets/);
});

test("release gate blocks high-risk dependency advisories", () => {
  assert.match(releaseCheck, /Frontend dependency audit/);
  assert.match(releaseCheck, /Backend dependency audit/);
  assert.equal(
    releaseCheck.match(/audit --audit-level=high/g)?.length,
    2,
  );
  assert.doesNotMatch(releaseCheck, /audit --omit=dev/);
});

test("release gate audits multilingual indexing policy before build", () => {
  assert.match(releaseCheck, /Frontend SEO indexing policy/);
  assert.match(releaseCheck, /run check:seo/);
  assert.match(releaseCheck, /run check:content-uniqueness/);
});
