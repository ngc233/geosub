import "server-only";
import { adminPrisma as prisma } from "./prisma";
import { ADMIN_PARTNER_SQL } from "./admin-partner-query";
import {
  validatePartnerAnalyticsSnapshot,
  type PartnerAnalyticsSnapshot,
} from "./admin-partner-model";
import { getPartnerTrackingDiagnostics } from "./partner-tracking-server";
import { withPartnerOrders } from "./partner-order-report";

export async function readAdminPartnerAnalytics(): Promise<PartnerAnalyticsSnapshot> {
  const result = await prisma.$queryRawUnsafe<Array<{ data: unknown }>>(
    ADMIN_PARTNER_SQL,
    // Keep the UTC offset explicit when PostgreSQL casts this Prisma parameter to timestamptz.
    new Date().toISOString(),
  );
  const snapshot = validatePartnerAnalyticsSnapshot(result[0]?.data);
  return withPartnerOrders({
    ...snapshot,
    source: "当前数据库实时聚合（daily_stats）",
    diagnostics: getPartnerTrackingDiagnostics(),
  }, process.env.GEOSUB_PARTNER_REPORT_TOKEN);
}
