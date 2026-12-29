import { headers } from "next/headers";
import { getPublishedArticleBySlug } from "../lib/cached-guide-article";
import { getCmsGuideTranslationTarget } from "../lib/language-switch-route";
import { filterPublicNavigation } from "../lib/public-navigation-filter";
import Header from "./Header";
import {
  getSiteNavigationByLocale,
  isGta6NavigationPublished,
  type SiteNavigationByLocale,
} from "../lib/site-navigation";

async function getInitialGuideTranslation() {
  const target = getCmsGuideTranslationTarget((await headers()).get("x-pathname") || "");
  if (!target) return null;
  const article = await getPublishedArticleBySlug(target.slug, target.locale === "en" ? "EN" : "ZH")
    .catch(() => null);
  return article ? target.href : null;
}

export default async function HeaderShell() {
  const [navItemsByLocale, showGameNavigation, initialGuideTranslation] = await Promise.all([
    getSiteNavigationByLocale("HEADER")
      .then(filterPublicNavigation)
      .catch((): SiteNavigationByLocale => ({})),
    isGta6NavigationPublished().catch(() => false),
    getInitialGuideTranslation(),
  ]);

  return (
    <Header
      initialNavItemsByLocale={navItemsByLocale}
      showGameNavigation={showGameNavigation}
      initialGuideTranslation={initialGuideTranslation}
    />
  );
}
