import "server-only";

import type { Prisma } from "@prisma/client";
import { adminPrisma as prisma } from "./prisma";
import { AdminSaveConflict } from "./admin-save.ts";
import { paidApp } from "./software-purchase-scope.ts";

type ReviewRefreshOptions = {
  taxProfiles?: boolean;
};

type ApproveReviewOptions = ReviewRefreshOptions & {
  actorId: string;
  note?: string;
};

export async function refreshPricingReviewDerivatives({
  taxProfiles = false,
}: ReviewRefreshOptions = {}) {
  await prisma.$queryRaw`
    SELECT refresh_plan_affordability_metrics() AS refreshed_rows
  `;

  if (taxProfiles) {
    await prisma.$queryRaw`
      SELECT refresh_inferred_app_store_tax_profiles() AS inserted_rows
    `;
  }
}

// PrismaPg reports a deferred trigger failure directly at COMMIT, but wraps
// failures from $queryRaw. Only definite transaction rollbacks are retryable.
function isWriteConflict(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const { code, cause, meta } = error as {
    code?: string;
    cause?: { originalCode?: string };
    meta?: { code?: string; driverAdapterError?: { cause?: { originalCode?: string } } };
  };
  return code === "P2034" || cause?.originalCode === "40001" ||
    meta?.code === "40001" || meta?.driverAdapterError?.cause?.originalCode === "40001";
}

export async function approvePriceObservation(
  observationId: string,
  options: ApproveReviewOptions,
) {
  const writeApproval = async (tx: Prisma.TransactionClient) => {
    // Read the prior matching price in the statement snapshot. Let the database
    // determine the new quality so manual review never duplicates its thresholds.
    const [result] = await tx.$queryRaw<Array<{
      verified_id: string | null;
      region_price_id: string | null;
    }>>`
      SELECT approve_price_observation(observation.id)::text AS region_price_id,
             prior.id::text AS verified_id
      FROM price_observations observation
      JOIN products product ON product.id = observation.product_id
      LEFT JOIN region_prices prior
        ON prior.product_id = observation.product_id
        AND prior.plan_id = observation.plan_id
        AND prior.country_id = observation.country_id
        AND prior.billing_platform = observation.billing_platform
        AND prior.price_type = observation.price_type
        AND prior.status = 'published'
        AND prior.data_quality = 'verified'
      WHERE observation.id = CAST(${observationId} AS uuid)
        AND product.slug <> ${paidApp.slug}
    `;
    const promotedRegionPriceId = result?.region_price_id;
    if (!promotedRegionPriceId) {
      throw new Error("找不到可单独批准的观测。Shadowrocket 需使用受控批次审核。");
    }

    if (result.verified_id) {
      // A separate statement sees the function's writes. Roll back the entire
      // decision, including changes to other countries' US reference prices.
      const [verified] = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM region_prices
        WHERE id = CAST(${result.verified_id} AS uuid)
          AND status = 'published' AND data_quality = 'verified'
      `;
      if (!verified || verified.id !== promotedRegionPriceId) {
        throw new AdminSaveConflict(
          "新价格未达到核验要求。已保留原有已验证价格，这条记录仍待审核。请补采或核实来源后再试。",
        );
      }
    }

    await tx.auditLog.create({
      data: {
        actorId: options.actorId,
        action: "approve_price_observation",
        targetType: "price_observation",
        targetId: observationId,
        newValue: {
          status: "approved",
          promotedRegionPriceId,
          taxProfiles: Boolean(options.taxProfiles),
        },
        note:
          options.note ??
          "Approved price observation into formal region prices from admin UI.",
      },
    });
  };

  // The deferred version trigger serializes even unrelated price changes.
  // Retry a rolled-back commit once. Never replay a conflicting row write
  // or a post-commit refresh, or retry when the commit outcome is unknown.
  for (let attempt = 0; ; attempt++) {
    let committing = false;
    try {
      await prisma.$transaction(async (tx) => {
        await writeApproval(tx);
        committing = true;
      }, { isolationLevel: "RepeatableRead" });
      break;
    } catch (error) {
      if (!isWriteConflict(error)) throw error;
      if (!committing || attempt > 0) {
        throw new AdminSaveConflict("有其他价格更新同时提交，本次审核已撤销。请刷新后核对价格再试。");
      }
    }
  }
  await refreshPricingReviewDerivatives({ taxProfiles: options.taxProfiles });
}

export async function ignorePriceObservation(
  observationId: string,
  note: string,
  actorId: string,
) {
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ result: string }>>`
      SELECT ignore_price_observation(observation.id, ${note})::text AS result
      FROM price_observations observation
      LEFT JOIN products product ON product.id = observation.product_id
      WHERE observation.id = CAST(${observationId} AS uuid)
        AND product.slug IS DISTINCT FROM ${paidApp.slug}
    `;
    if (!rows.length) throw new Error("找不到可单独处理的观测。Shadowrocket 需使用受控批次撤销。");

    await tx.auditLog.create({
      data: {
        actorId,
        action: "ignore_price_observation",
        targetType: "price_observation",
        targetId: observationId,
        newValue: {
          status: "ignored",
        },
        note,
      },
    });
  });
}

export async function rejectPriceObservation(
  observationId: string,
  note: string,
  actorId: string,
) {
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ result: string }>>`
      SELECT reject_price_observation(observation.id, ${note})::text AS result
      FROM price_observations observation
      LEFT JOIN products product ON product.id = observation.product_id
      WHERE observation.id = CAST(${observationId} AS uuid)
        AND product.slug IS DISTINCT FROM ${paidApp.slug}
    `;
    if (!rows.length) throw new Error("找不到可单独处理的观测。Shadowrocket 需使用受控批次撤销。");

    await tx.auditLog.create({
      data: {
        actorId,
        action: "reject_price_observation",
        targetType: "price_observation",
        targetId: observationId,
        newValue: {
          status: "rejected",
        },
        note,
      },
    });
  });
}

export async function runAppStoreStabilityAutoReview(actorId: string) {
  const revalidatedRows = await prisma.$queryRaw<
    Array<{ revalidated_prices: unknown }>
  >`
    SELECT refresh_matching_app_store_prices() AS revalidated_prices
  `;

  const autoReviewRows = await prisma.$queryRaw<Array<Record<string, unknown>>>`
    SELECT *
    FROM run_app_store_stability_auto_review(FALSE, 3, 80, 14)
  `;

  const quarantinedRows = await prisma.$queryRaw<
    Array<{ quarantined_rows: unknown }>
  >`
    SELECT quarantine_published_app_store_price_outliers() AS quarantined_rows
  `;

  await prisma.auditLog.create({
    data: {
      actorId,
      action: "run_app_store_auto_review",
      targetType: "price_observation",
      newValue: {
        revalidatedPrices: Number(revalidatedRows[0]?.revalidated_prices ?? 0),
        autoReviewResultCount: autoReviewRows.length,
        quarantinedRows: Number(quarantinedRows[0]?.quarantined_rows ?? 0),
      },
      note: "Triggered App Store stability auto-review from admin UI.",
    },
  });

  await refreshPricingReviewDerivatives({ taxProfiles: true });
}
