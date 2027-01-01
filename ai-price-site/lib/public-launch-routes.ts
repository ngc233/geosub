export const unreleasedPublicPaths = [
  "/ai-rankings",
  "/software-subscriptions",
  "/gaming-steam",
  "/gift-cards",
  "/vpn",
] as const;

// Retired content stays in the CMS for history, but has no public entry point.
export const retiredGuideSlugs: readonly string[] = ["gift-card-guide"];
const retiredPublicPaths = retiredGuideSlugs.map((slug) => `/guides/${slug}`);

export const internalTestPaths = ["/cms-test", "/tracking-test"] as const;

// Promote a small, reviewed guide set instead of multiplying every locale.
export const indexableStaticGuidePaths = [
  "/guides/methodology",
  "/guides/payment-account",
  "/guides/price-guide",
  "/guides/tool-review",
] as const;

export const launchedMirroredStaticPaths = new Set([
  "/",
  "/about",
  "/ai-pricing",
  "/data-sources",
  "/guides",
  ...indexableStaticGuidePaths,
  "/privacy",
  "/streaming-pricing",
  "/software-pricing",
  "/ip-check",
  "/tools/currency-converter",
  "/terms",
]);

function normalizePublicPath(pathname: string) {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] || "/";
  const withoutLocale =
    withoutQuery.replace(/^\/(?:zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)(?=\/|$)/, "") || "/";
  return withoutLocale.length > 1
    ? withoutLocale.replace(/\/+$/, "")
    : withoutLocale;
}

function matchesPathList(pathname: string, paths: readonly string[]) {
  const normalized = normalizePublicPath(pathname);
  return paths.some(
    (path) => normalized === path || normalized.startsWith(`${path}/`),
  );
}

export function isUnreleasedPublicPath(pathname: string) {
  return matchesPathList(pathname, unreleasedPublicPaths);
}

export function isInternalTestPath(pathname: string) {
  return matchesPathList(pathname, internalTestPaths);
}

export function isRetiredPublicPath(pathname: string) {
  return matchesPathList(pathname, retiredPublicPaths);
}

// Navigation and language switches must agree on which locales have a page.
export function isUnavailableInLocale(pathname: string, locale: string) {
  if (locale === "zh" || locale === "en") return false;
  const path = normalizePublicPath(pathname);
  return path === "/software-pricing" || path.startsWith("/software-pricing/") ||
    ["/ip-check", "/sponsor", "/tools/ai-plan-radar", "/tools/codex-reset", "/tools/antigravity-reset"].includes(path);
}

export function shouldHideFromPublicNavigation(pathname: string, locale?: string) {
  return isUnreleasedPublicPath(pathname) || isInternalTestPath(pathname) ||
    isRetiredPublicPath(pathname) || (locale !== undefined && isUnavailableInLocale(pathname, locale));
}
