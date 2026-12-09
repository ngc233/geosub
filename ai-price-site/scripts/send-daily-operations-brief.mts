import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

for (const fileName of [".env.local", ".env"]) {
  const path = resolve(process.cwd(), fileName);
  if (existsSync(path)) config({ path, override: false, quiet: true });
}

const [
  { buildDailyOperationsBrief },
  { getDailyOperationsSummary },
  { deliverDailyOperationsBrief },
  { getGrowthShadowHealthEvaluations },
  { growthShadowHealthToOperationItems },
] = await Promise.all([
  import("../lib/daily-operations-brief.ts"),
  import("../lib/admin-daily-operations.ts"),
  import("../lib/operations-notification.ts"),
  import("../lib/system-task-monitor.ts"),
  import("../lib/growth-shadow-health.ts"),
]);

const [operations, growthHealth] = await Promise.all([
  getDailyOperationsSummary(),
  getGrowthShadowHealthEvaluations().catch(() => []),
]);
const growthOperationItems = growthShadowHealthToOperationItems(growthHealth);
const brief = buildDailyOperationsBrief([...operations, ...growthOperationItems]);
const result = await deliverDailyOperationsBrief(brief);

console.log(JSON.stringify({
  title: brief.title,
  summary: brief.summary,
  counts: brief.counts,
  growthAlerts: growthOperationItems.map((entry) => ({
    taskKey: entry.productSlug,
    state: entry.state,
    reason: entry.reason,
  })),
  delivery: result,
}, null, 2));

if (result.status === "failed") process.exitCode = 1;
