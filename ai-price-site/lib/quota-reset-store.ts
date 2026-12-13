import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import {
  publicSnapshot,
  quotaKey,
  PUBLIC_QUOTA_RESET_CACHE_TAG,
} from "./quota-reset-tracker";

export const getQuotaSnapshot = unstable_cache(
  () =>
    publicSnapshot(
      async () =>
        (
          await prisma.siteSetting.findUnique({
            where: { settingKey: quotaKey },
            select: { valueText: true },
          })
        )?.valueText,
    ),
  [quotaKey],
  { revalidate: 60, tags: [PUBLIC_QUOTA_RESET_CACHE_TAG] },
);
