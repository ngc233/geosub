import "server-only";
import { adminPrisma as prisma } from "./prisma";
import { ADMIN_PARTNER_SQL } from "./admin-partner-query";
import {
  validatePartnerAnalyticsSnapshot,
  type PartnerAnalyticsSnapshot,
} from "./admin-partner-model";
import { getPartnerTrackingDiagnostics } from "./partner-tracking-server";

export async function readAdminPartnerAnalytics(capturedAt = new Date()): Promise<PartnerAnalyticsSnapshot> {
  const result = await prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
    ADMIN_PARTNER_SQL,
    capturedAt.toISOString(),
  );
  const snapshot = validatePartnerAnalyticsSnapshot(result[0]?.data);
  return {
    ...snapshot,
    source: "当前数据库实时聚合（daily_stats）",
    diagnostics: getPartnerTrackingDiagnostics(),
  };
}
