import { overviewOwnsSearchIntent } from "./software-purchase-scope.ts";
import { prisma } from "./prisma.ts";
import {
  parsePlanSitemapPromotionState,
  SEO_PLAN_PROMOTION_SETTING_KEY,
} from "./seo-plan-promotion-state.ts";

export async function getPlanSitemapPromotionState() {
  const setting = await prisma.siteSetting.findUnique({
    where: { settingKey: SEO_PLAN_PROMOTION_SETTING_KEY },
    select: { valueText: true },
  });

  return parsePlanSitemapPromotionState(setting?.valueText);
}

export async function getEffectivePlanSitemapProductSlugs() {
  // Even a saved promotion predating a single-SKU decision must not emit a noindex detail.
  return (await getPlanSitemapPromotionState()).activeSlugs.filter(
    slug => !overviewOwnsSearchIntent(slug),
  );
}
