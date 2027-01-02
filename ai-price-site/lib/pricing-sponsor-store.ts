import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import {
  EMPTY_PRICING_SPONSOR_CONFIG,
  parsePricingSponsorConfig,
  PRICING_SPONSOR_SETTING_KEY,
  PUBLIC_PRICING_SPONSOR_CACHE_TAG,
} from "./pricing-sponsor-slots";

export async function getPricingSponsorConfig() {
  try {
    return await unstable_cache(
      async () => {
        const row = await prisma.siteSetting.findUnique({
          where: { settingKey: PRICING_SPONSOR_SETTING_KEY },
          select: { valueText: true },
        });
        return parsePricingSponsorConfig(row?.valueText);
      },
      ["public-pricing-sponsor-slots"],
      { revalidate: 60, tags: [PUBLIC_PRICING_SPONSOR_CACHE_TAG] },
    )();
  } catch {
    // 在缓存外降级，避免把临时读取失败缓存为空配置。
    return EMPTY_PRICING_SPONSOR_CONFIG;
  }
}
