import { runMonitor } from "../lib/quota-reset-monitor.ts";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
if (args.some((arg) => arg !== "--dry-run")) {
  console.error("Usage: npm run monitor:quota-resets -- [--dry-run]");
  process.exitCode = 2;
} else if (process.env.GEOSUB_QUOTA_RESET_MONITOR_ENABLED !== "true") {
  console.log(
    JSON.stringify({ dryRun, skipped: "monitor_disabled", activeSources: [] }),
  );
} else {
  try {
    const report = await runMonitor({ dryRun });
    console.log(JSON.stringify(report));
    if (report.errors.length) process.exitCode = 1;
  } catch {
    console.error("quota_monitor_failed [REDACTED]");
    process.exitCode = 1;
  }
}
