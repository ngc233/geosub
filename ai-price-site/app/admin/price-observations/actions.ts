"use server";

import {
  AdminCommandInputError,
  executeAdminCommand,
} from "../../../lib/admin-command";
import {
  approvePriceObservation,
  ignorePriceObservation,
  rejectPriceObservation,
} from "../../../lib/admin-price-review";
import { adminPrisma } from "../../../lib/prisma";
import { invalidatePublicPricing } from "../../../lib/public-pricing-cache-actions";

function parseObservationId(raw: unknown) {
  const formData = raw as FormData;
  const id = String(formData.get("id") ?? "").trim();

  if (!id) {
    throw new AdminCommandInputError("Missing observation id.");
  }

  return id;
}

export async function approveObservation(formData: FormData) {
  const result = await executeAdminCommand({
    name: "price_observations.approve",
    capability: "manage",
    input: formData,
    parseInput: parseObservationId,
    transactional: false,
    db: adminPrisma,
    execute: async ({ admin, input: id }) => {
      const observation = await adminPrisma.priceObservation.findUnique({
        where: { id },
        select: { product: { select: { slug: true } } },
      });

      await approvePriceObservation(id, {
        actorId: admin.id,
        note: "Approved from admin review page",
      });

      return { productSlug: observation?.product.slug ?? null };
    },
    afterCommit: ({ data }) => {
      invalidatePublicPricing(data.productSlug);
    },
    invalidate: ["pricing"],
    revalidatePaths: [
      "/admin/price-observations",
      "/admin/review",
      "/admin/pipeline",
      "/admin/affordability",
    ],
  });

  if (!result.ok) {
    throw new Error(result.message);
  }
}

export async function ignoreObservation(formData: FormData) {
  const result = await executeAdminCommand({
    name: "price_observations.ignore",
    capability: "manage",
    input: formData,
    parseInput: parseObservationId,
    transactional: false,
    db: adminPrisma,
    execute: async ({ admin, input: id }) => {
      await ignorePriceObservation(id, "Ignored from admin review page", admin.id);
      return { id };
    },
    invalidate: ["pricing"],
    revalidatePaths: ["/admin/price-observations", "/admin/review", "/admin/pipeline"],
  });

  if (!result.ok) {
    throw new Error(result.message);
  }
}

export async function rejectObservation(formData: FormData) {
  const result = await executeAdminCommand({
    name: "price_observations.reject",
    capability: "manage",
    input: formData,
    parseInput: parseObservationId,
    transactional: false,
    db: adminPrisma,
    execute: async ({ admin, input: id }) => {
      await rejectPriceObservation(id, "Rejected from admin review page", admin.id);
      return { id };
    },
    invalidate: ["pricing"],
    revalidatePaths: ["/admin/price-observations", "/admin/review", "/admin/pipeline"],
  });

  if (!result.ok) {
    throw new Error(result.message);
  }
}
