"use server";

import { BillingCycle, PublishStatus } from "@prisma/client";
import {
  AdminCommandInputError,
  executeAdminCommand,
} from "../../../lib/admin-command";
import {
  AdminSaveConflict,
  adminRecordVersion,
  assertAdminVersion,
} from "../../../lib/admin-save";
import { adminPrisma } from "../../../lib/prisma";
import { paidApp } from "../../../lib/software-purchase-scope";
import { invalidatePublicPricing } from "../../../lib/public-pricing-cache-actions";

const cycles = new Set<string>(Object.values(BillingCycle));
const statuses = new Set<string>(Object.values(PublishStatus));

function text(value: FormDataEntryValue | null) {
  return String(value || "").trim();
}

function validSlug(value: string) {
  return value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function validId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function parseOrder(value: FormDataEntryValue | null) {
  const number = Number(text(value));
  return Number.isSafeInteger(number) && number >= 0 && number <= 100000 ? number : null;
}

export async function createPlanAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "plans.create",
    capability: "manage",
    input: formData,
    db: adminPrisma,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const productId = text(fd.get("productId"));
      const name = text(fd.get("name"));
      const slug = text(fd.get("slug"));
      const billingCycle = text(fd.get("billingCycle"));
      const sortOrder = parseOrder(fd.get("sortOrder"));
      if (
        !validId(productId) ||
        !name ||
        name.length > 160 ||
        !validSlug(slug) ||
        !cycles.has(billingCycle) ||
        sortOrder === null
      ) {
        throw new AdminCommandInputError(
          "请填写有效的产品、套餐名称、英文 slug、计费周期和排序值。输入仍保留。",
        );
      }
      return {
        productId,
        name,
        slug,
        billingCycle: billingCycle as BillingCycle,
        sortOrder,
      };
    },
    execute: async ({ input, tx }) => {
      const product = await tx.product.findUnique({ where: { id: input.productId } });
      if (!product || product.status === "ARCHIVED") {
        throw new AdminSaveConflict("产品不存在或已归档，请核对后重试。");
      }
      if (product.slug === paidApp.slug) {
        throw new AdminSaveConflict("Shadowrocket 仅允许通过受控建档创建唯一买断规格。");
      }
      const plan = await tx.plan.create({
        data: {
          productId: input.productId,
          name: input.name,
          slug: input.slug,
          billingCycle: input.billingCycle,
          sortOrder: input.sortOrder,
          status: "DRAFT",
        },
      });
      return {
        planId: plan.id,
        productSlug: product.slug,
        planSlug: plan.slug,
      };
    },
    audit: ({ input, data }) => ({
      action: "create",
      targetType: "plan",
      targetId: data.planId,
      newValue: {
        productId: input.productId,
        name: input.name,
        slug: input.slug,
        billingCycle: input.billingCycle,
        sortOrder: input.sortOrder,
        status: "DRAFT",
      },
      note: "Created a draft plan in GeoSub Admin; no price was published.",
    }),
    invalidate: ["catalog"],
    revalidatePaths: ["/admin/plans"],
    afterCommit: ({ data }) => {
      invalidatePublicPricing(data.productSlug);
    },
  });

  if (!result.ok) {
    return { error: result.message };
  }

  return {
    message: `草稿套餐 ${result.data.planSlug} 已创建。继续核对来源和价格后再发布。`,
  };
}

export async function updatePlanAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "plans.update",
    capability: "manage",
    input: formData,
    db: adminPrisma,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const id = text(fd.get("id"));
      const name = text(fd.get("name"));
      const slug = text(fd.get("slug"));
      const billingCycle = text(fd.get("billingCycle"));
      const status = text(fd.get("status"));
      const sortOrder = parseOrder(fd.get("sortOrder"));
      if (
        !validId(id) ||
        !name ||
        name.length > 160 ||
        !validSlug(slug) ||
        !cycles.has(billingCycle) ||
        !statuses.has(status) ||
        sortOrder === null
      ) {
        throw new AdminCommandInputError(
          "套餐名称、英文 slug、周期、状态或排序值无效。输入仍保留。",
        );
      }
      return {
        id,
        name,
        slug,
        billingCycle: billingCycle as BillingCycle,
        status: status as PublishStatus,
        sortOrder,
        recordVersion: fd.get("recordVersion"),
      };
    },
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM plans WHERE id = ${input.id}::uuid FOR UPDATE`;
      const current = await tx.plan.findUnique({
        where: { id: input.id },
        include: { product: true },
      });
      if (!current) {
        throw new AdminSaveConflict("套餐已不存在，请返回套餐库核对。");
      }
      assertAdminVersion(current, input.recordVersion);
      if (current.product.slug === paidApp.slug) {
        throw new AdminSaveConflict("请通过 Shadowrocket 受控流程同步核验和变更产品、规格与中英文 SEO。");
      }

      const priceCount = await tx.regionPrice.count({ where: { planId: input.id } });
      const observationCount = await tx.priceObservation.count({
        where: { planId: input.id },
      });
      if (
        (input.slug !== current.slug || input.billingCycle !== current.billingCycle) &&
        (priceCount > 0 || observationCount > 0)
      ) {
        throw new AdminSaveConflict(
          "已有价格或观测记录，不能改套餐身份或周期；请归档后建立新套餐。",
        );
      }
      if (
        input.status === "ARCHIVED" &&
        (priceCount > 0 || current.product.status === "PUBLISHED")
      ) {
        throw new AdminSaveConflict(
          "已发布产品或已有正式价格的套餐不能从此页面归档，请先单独核对公开影响。",
        );
      }
      if (input.status === "PUBLISHED" && current.status !== "PUBLISHED") {
        const verified = await tx.regionPrice.count({
          where: {
            planId: input.id,
            status: "PUBLISHED",
            dataQuality: "VERIFIED",
          },
        });
        if (current.product.status !== "PUBLISHED" || verified === 0) {
          throw new AdminSaveConflict(
            "产品和至少一条已核验正式价格发布后，才能发布套餐。",
          );
        }
      }

      const updated = await tx.plan.update({
        where: { id: input.id },
        data: {
          name: input.name,
          slug: input.slug,
          billingCycle: input.billingCycle,
          status: input.status,
          sortOrder: input.sortOrder,
        },
      });

      return {
        productSlug: current.product.slug,
        version: adminRecordVersion(updated),
        previous: {
          name: current.name,
          slug: current.slug,
          billingCycle: current.billingCycle,
          status: current.status,
          sortOrder: current.sortOrder,
        },
      };
    },
    audit: ({ input, data }) => ({
      action: "update",
      targetType: "plan",
      targetId: input.id,
      oldValue: data.previous,
      newValue: {
        name: input.name,
        slug: input.slug,
        billingCycle: input.billingCycle,
        status: input.status,
        sortOrder: input.sortOrder,
      },
      note: "Updated plan identity and publication state in GeoSub Admin.",
    }),
    invalidate: ["catalog"],
    revalidatePaths: ({ input }) => ["/admin/plans", `/admin/plans/${input.id}/edit`],
    afterCommit: ({ data }) => {
      invalidatePublicPricing(data.productSlug);
    },
  });

  if (!result.ok) {
    return { error: result.message };
  }

  return { recordVersion: result.data.version, message: "套餐已保存。" };
}
