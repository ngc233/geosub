import type { ProductPlan } from "./public-pricing-model.ts";

/** Match the comparison amount with its time basis before converting for display. */
export function planSavingAmount(cycle: ProductPlan["billing"], lowest?: number, us?: number) {
  if (lowest === undefined || us === undefined || !(us > lowest)) return null;
  const difference = us - lowest;
  if (cycle === "monthly") return { label: "annualSaved", usd: difference * 12 } as const;
  if (cycle === "one_time") return { label: "oneTimeSaved", usd: difference } as const;
  return { label: "periodSaved", usd: difference } as const;
}
