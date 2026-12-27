// Keep historical URLs available without promoting renewal-only offers to current comparisons.
export function selectCurrentOrLegacyPlans<T>(plans: T[], isCurrent: (plan: T) => boolean): T[] {
  return plans.filter(isCurrent);
}
