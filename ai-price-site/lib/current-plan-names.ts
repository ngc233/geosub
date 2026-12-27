// Use on current offers only. Historical quotes, paths and observation identities
// retain the name recorded at the time. Do not infer renames across products.
export function getCurrentPlanName(productSlug: string, planSlug: string, name: string): string {
  if (productSlug === "claude") {
    if (planSlug === "max-20x") return "Claude Ultra";
    if (planSlug === "max-5x") return "Claude Max";
  }
  return name;
}
