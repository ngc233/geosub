import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const adminDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(adminDir, "../..");

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|mts)$/.test(entry.name)
    ) {
      results.push(full);
    }
  }
  return results;
}

function readProjectFile(fileName: string) {
  return readFileSync(resolve(projectRoot, fileName), "utf8");
}

test("all admin pages, actions, queries, and lib/admin-* modules use isolated adminPrisma pool", () => {
  const adminFiles = collectTsFiles(resolve(projectRoot, "app/admin"));
  const adminLibFiles = readdirSync(resolve(projectRoot, "lib"))
    .filter((name) => name.startsWith("admin-") && name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .map((name) => resolve(projectRoot, "lib", name));

  const offenders: string[] = [];
  const publicPrismaImportPattern = /import\s*\{\s*prisma\s*\}\s*from\s*["'][^"']*lib\/prisma(?:\.ts)?["']|import\s*\{\s*prisma\s*\}\s*from\s*["']\.\/prisma(?:\.ts)?["']/;

  for (const filePath of [...adminFiles, ...adminLibFiles]) {
    const content = readFileSync(filePath, "utf8");
    if (publicPrismaImportPattern.test(content)) {
      offenders.push(relative(projectRoot, filePath));
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `Admin modules must import adminPrisma instead of the public prisma pool: ${offenders.join(", ")}`,
  );
});

test("core admin mutation modules route through executeAdminCommand", () => {
  for (const file of [
    "app/admin/collector-jobs/actions.ts",
    "app/admin/review/actions.ts",
    "app/admin/settings/actions.ts",
    "app/admin/contact-tickets/actions.ts",
    "app/admin/price-observations/actions.ts",
    "app/admin/plans/actions.ts",
    "app/admin/navigation/actions.ts",
    "app/admin/products/actions.ts",
    "app/admin/articles/actions.ts",
    "app/admin/seo/actions.ts",
  ]) {
    const source = readProjectFile(file);
    assert.match(source, /executeAdminCommand/, `${file} should use executeAdminCommand`);
  }
});

test("unified /admin/pipeline/collect endpoint handles both single-product and batch collection safely", () => {
  const route = readProjectFile("app/admin/pipeline/collect/route.ts");
  const form = readProjectFile("app/admin/review/ManualCollectionProgressForm.tsx");

  assert.match(route, /guardAdminRoute\(request,\s*\{[\s\S]*?capability:\s*"manage"[\s\S]*?verifyOrigin:\s*true/);
  assert.match(route, /queueAndRunAppStoreCollection\(singleProductSlug\)/);
  assert.match(route, /queueBatchAppStoreCollections\(productSlugs\)/);
  assert.match(form, /submitUrl="\/admin\/pipeline\/collect"/);
});
