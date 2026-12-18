import { getActiveSeoExperimentLock } from "./seo-experiment-locks.ts";

// The 15 plan routes in the 2026-12-17 SEO-01 holdout. The other seven
// pages are homes, product overviews and a guide. None render plan summaries.
// Preserve the existing presentation, never pin prices or alter eligibility.
const protectedPlanPaths = new Set([
  "/en/ai-pricing/chatgpt/go",
  "/en/ai-pricing/chatgpt/plus",
  "/en/ai-pricing/chatgpt/pro-5x",
  "/en/ai-pricing/gemini/pro",
  "/en/ai-pricing/gemini/ultra",
  "/en/ai-pricing/grok/super",
  "/en/ai-pricing/grok/super-heavy",
  "/en/streaming-pricing/youtube-premium/family",
  "/zh/ai-pricing/chatgpt/plus",
  "/zh/ai-pricing/chatgpt/pro",
  "/zh/ai-pricing/chatgpt/pro-5x",
  "/zh/ai-pricing/claude/max-5x",
  "/zh/ai-pricing/claude/pro",
  "/zh/ai-pricing/gemini/pro",
  "/zh/ai-pricing/gemini/ultra",
]);

export function isPlanSummaryProtected(canonicalPath: string) {
  const path = canonicalPath.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return protectedPlanPaths.has(path) || Boolean(getActiveSeoExperimentLock(path));
}
