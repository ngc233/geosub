import { shouldHideFromPublicNavigation } from "./public-launch-routes.ts";
import type { SiteNavigationByLocale, SiteNavigationItem } from "./site-navigation";
export function filterPublicNavigation(locales: SiteNavigationByLocale): SiteNavigationByLocale {
  return Object.fromEntries(Object.entries(locales).map(([locale, items]) => {
    const visible = (item: { href: string }) => !shouldHideFromPublicNavigation(item.href, locale);
    return [locale, (items ?? []).filter(visible).map((item): SiteNavigationItem => ({
      ...item,
      match: item.match?.filter(href => !shouldHideFromPublicNavigation(href, locale)),
      children: item.children?.filter(visible),
    }))];
  }));
}
