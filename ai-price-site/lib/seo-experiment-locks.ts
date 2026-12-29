export const EN_CHATGPT_PLUS_GOOGLE_EXPERIMENT_ID =
  "en-chatgpt-plus-google-2026-12-29";
export const EN_GROK_SUPER_GOOGLE_EXPERIMENT_ID =
  "en-grok-super-google-2026-12-29";
export const ZH_CHATGPT_PRO_BING_EXPERIMENT_ID =
  "zh-chatgpt-pro-bing-2026-12-29";
export const ZH_GEMINI_PRO_BING_EXPERIMENT_ID =
  "zh-gemini-pro-bing-2026-12-29";

const lifecycleLockedFields = [
  "url",
  "canonical",
  "robots",
  "title",
  "description",
  "h1",
  "core_content",
  "internal_links",
  "structured_data",
] as const;

type SeoExperimentLock = {
  experimentId: string;
  engine: "bing" | "google";
  canonicalPath: string;
  earliestSettledThrough: string;
  minimumCompleteObservationDays: number;
  automaticRelease: false;
  lockedFields: readonly string[];
} & (
  | { status: "registered"; minimumNewImpressions: number }
  | { status: "active" }
  | { status: "completed"; endedAt: string }
);

// Active locks currently bypass default-platform selection in getPricingPagePlan.
// Register the scope without changing price inputs or starting the observation clock.
const ctrRegistration = {
  status: "registered",
  earliestSettledThrough: "2027-01-07",
  minimumCompleteObservationDays: 7,
  minimumNewImpressions: 200,
  automaticRelease: false,
  lockedFields: [...lifecycleLockedFields, "hreflang", "hero_description", "sitemap"],
} as const;

const seoExperimentLocks: readonly SeoExperimentLock[] = [
  {
    experimentId: "zh-chatgpt-plus-bing-2026-08-25",
    engine: "bing",
    canonicalPath: "/zh/ai-pricing/chatgpt/plus",
    status: "completed",
    endedAt: "2026-11-23",
    earliestSettledThrough: "2026-09-03",
    minimumCompleteObservationDays: 7,
    automaticRelease: false,
    lockedFields: lifecycleLockedFields,
  },
  {
    ...ctrRegistration,
    experimentId: EN_CHATGPT_PLUS_GOOGLE_EXPERIMENT_ID,
    engine: "google",
    canonicalPath: "/en/ai-pricing/chatgpt/plus",
  },
  {
    ...ctrRegistration,
    experimentId: EN_GROK_SUPER_GOOGLE_EXPERIMENT_ID,
    engine: "google",
    canonicalPath: "/en/ai-pricing/grok/super",
  },
  {
    ...ctrRegistration,
    experimentId: ZH_CHATGPT_PRO_BING_EXPERIMENT_ID,
    engine: "bing",
    canonicalPath: "/zh/ai-pricing/chatgpt/pro",
  },
  {
    ...ctrRegistration,
    experimentId: ZH_GEMINI_PRO_BING_EXPERIMENT_ID,
    engine: "bing",
    canonicalPath: "/zh/ai-pricing/gemini/pro",
  },
];

export const registeredSeoExperimentLocks = seoExperimentLocks.filter(
  (lock) => lock.status === "registered",
);

export const activeSeoExperimentLocks = seoExperimentLocks.filter(
  (lock) => lock.status === "active",
);

export function getActiveSeoExperimentLock(canonicalPath: string) {
  const normalizedPath = canonicalPath.replace(/\/+$/, "") || "/";
  return activeSeoExperimentLocks.find(
    (lock) => lock.canonicalPath === normalizedPath,
  ) ?? null;
}

export const interruptedSeoExperiments = [
  {
    experimentId: "en-chatgpt-pro-5x-2026-08-25",
    engine: "google",
    canonicalPath: "/en/ai-pricing/chatgpt/pro-5x",
    status: "interrupted",
    earliestSettledThrough: "2026-09-03",
    minimumCompleteObservationDays: 7,
    automaticRelease: false,
    endedAt: "2026-10-09",
    outcome: "no_conclusion",
    reason: "Plan identity changes and collector misclassification confounded observations.",
  },
] as const;
