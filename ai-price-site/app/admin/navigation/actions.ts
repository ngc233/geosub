"use server";

import { safeAdminReturnTo } from "@/lib/admin-workflow-context";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  AdminCommandInputError,
  executeAdminCommand,
} from "../../../lib/admin-command";
import { adminPrisma } from "../../../lib/prisma";
import { getDefaultNavigationItems } from "../../../lib/navigation-defaults";
import { getNavigationLinkHealth } from "../../../lib/navigation-health";
import {
  getNavigationLocaleByDbValue,
  getNavigationLocaleByValue,
  getNavigationPositionByDbValue,
  getNavigationPositionByValue,
  isNavigationHomeHref,
} from "../../../lib/navigation-config";

function invalidatePublishedNavigation() {
  updateTag("site-navigation");
  revalidatePath("/", "layout");
  revalidatePath("/admin/navigation");
}

function normalizeNavigationHref(href: string, localePath: string) {
  const normalizedHref = href.trim();

  if (!normalizedHref) {
    throw new AdminCommandInputError("链接不能为空。");
  }

  const isInternal = normalizedHref.startsWith("/");
  const isExternal =
    normalizedHref.startsWith("https://") || normalizedHref.startsWith("http://");

  if (!isInternal && !isExternal) {
    throw new AdminCommandInputError("链接必须以 /、https:// 或 http:// 开头。");
  }

  if (isInternal && !normalizedHref.startsWith(`/${localePath}/`)) {
    throw new AdminCommandInputError(`当前语言的内部链接必须以 /${localePath}/ 开头。`);
  }

  return {
    href: normalizedHref,
    external: isExternal,
  };
}

function canPublishNavigationItem({
  href,
  external,
}: {
  href: string;
  external: boolean;
}) {
  const health = getNavigationLinkHealth({
    href,
    external,
    status: "PUBLISHED",
  });

  return health.tone !== "danger";
}

export async function toggleNavigationItemStatus(itemId: string) {
  const result = await executeAdminCommand({
    name: "navigation.toggle_status",
    capability: "manage",
    input: { itemId },
    parseInput: (raw) => raw as { itemId: string },
    db: adminPrisma,
    execute: async ({ input, tx }) => {
      const item = await tx.navigationItem.findUnique({
        where: { id: input.itemId },
        select: { id: true, href: true, external: true, status: true },
      });

      if (!item) {
        throw new AdminCommandInputError("导航菜单不存在。");
      }

      const nextStatus = item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";

      if (isNavigationHomeHref(item.href) && nextStatus === "DRAFT") {
        throw new AdminCommandInputError("已发布的首页导航不能停用。");
      }

      if (
        nextStatus === "PUBLISHED" &&
        !canPublishNavigationItem({ href: item.href, external: item.external })
      ) {
        return { skipped: true as const, id: item.id, status: item.status };
      }

      await tx.navigationItem.update({
        where: { id: item.id },
        data: { status: nextStatus },
      });

      return { skipped: false as const, id: item.id, status: nextStatus, prevStatus: item.status };
    },
    audit: ({ data }) =>
      data.skipped
        ? null
        : {
            action: "navigation_toggle_status",
            targetType: "navigation_item",
            targetId: data.id,
            oldValue: { status: data.prevStatus },
            newValue: { status: data.status },
          },
    afterCommit: ({ data }) => {
      if (data.skipped) {
        revalidatePath("/admin/navigation");
      } else {
        invalidatePublishedNavigation();
      }
    },
  });

  if (!result.ok) {
    throw new Error(result.message);
  }
}

export async function moveNavigationItem(
  itemId: string,
  direction: "up" | "down",
) {
  const result = await executeAdminCommand({
    name: "navigation.move",
    capability: "manage",
    input: { itemId, direction },
    parseInput: (raw) => raw as { itemId: string; direction: "up" | "down" },
    db: adminPrisma,
    execute: async ({ input, tx }) => {
      const item = await tx.navigationItem.findUnique({
        where: { id: input.itemId },
        select: { id: true, href: true, parentId: true, locale: true, position: true },
      });

      if (!item) {
        throw new AdminCommandInputError("导航菜单不存在。");
      }

      if (isNavigationHomeHref(item.href)) {
        throw new AdminCommandInputError("首页导航固定在第一位，不能移动。");
      }

      const siblings = await tx.navigationItem.findMany({
        where: {
          locale: item.locale,
          position: item.position,
          parentId: item.parentId,
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, href: true },
      });

      const currentIndex = siblings.findIndex((sibling) => sibling.id === item.id);
      if (currentIndex < 0) return { moved: false as const };

      const targetIndex =
        input.direction === "up" ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= siblings.length) {
        return { moved: false as const };
      }

      const targetItem = siblings[targetIndex];
      if (input.direction === "up" && isNavigationHomeHref(targetItem.href)) {
        return { moved: false as const };
      }

      const nextSiblings = [...siblings];
      const current = nextSiblings[currentIndex];
      nextSiblings[currentIndex] = nextSiblings[targetIndex];
      nextSiblings[targetIndex] = current;

      for (let index = 0; index < nextSiblings.length; index += 1) {
        await tx.navigationItem.update({
          where: { id: nextSiblings[index].id },
          data: { sortOrder: (index + 1) * 10 },
        });
      }

      return { moved: true as const };
    },
    revalidatePaths: ["/admin/navigation", "/admin"],
  });

  if (!result.ok) {
    throw new Error(result.message);
  }
}

export async function updateNavigationItem(
  itemId: string,
  formData: FormData,
) {
  const result = await executeAdminCommand({
    name: "navigation.update",
    capability: "manage",
    input: { itemId, formData },
    db: adminPrisma,
    parseInput: (raw) => {
      const { itemId: id, formData: fd } = raw as { itemId: string; formData: FormData };
      const label = String(fd.get("label") || "").trim();
      const rawHref = String(fd.get("href") || "").trim();
      const externalChecked = fd.get("external") === "on";
      const returnTo = fd.get("returnTo");

      if (!label) {
        throw new AdminCommandInputError("菜单名称不能为空。");
      }

      return { itemId: id, label, rawHref, externalChecked, returnTo };
    },
    execute: async ({ input, tx }) => {
      const currentItem = await tx.navigationItem.findUnique({
        where: { id: input.itemId },
        select: { id: true, href: true, status: true, locale: true, position: true },
      });

      if (!currentItem) {
        throw new AdminCommandInputError("导航菜单不存在。");
      }

      const localeEntry = getNavigationLocaleByDbValue(currentItem.locale);
      const href = isNavigationHomeHref(currentItem.href)
        ? currentItem.href
        : input.rawHref;
      const normalized = normalizeNavigationHref(href, localeEntry.path);
      const external = normalized.external || input.externalChecked;

      const nextStatus =
        currentItem.status === "PUBLISHED" &&
        !canPublishNavigationItem({ href: normalized.href, external })
          ? "DRAFT"
          : currentItem.status;

      await tx.navigationItem.update({
        where: { id: currentItem.id },
        data: {
          label: input.label,
          href: normalized.href,
          external,
          status: nextStatus,
        },
      });

      return {
        id: currentItem.id,
        localeQuery: localeEntry.value,
        positionQuery: getNavigationPositionByDbValue(currentItem.position).value,
        href: normalized.href,
        status: nextStatus,
      };
    },
    audit: ({ input, data }) => ({
      action: "navigation_update",
      targetType: "navigation_item",
      targetId: data.id,
      newValue: { label: input.label, href: data.href, status: data.status },
    }),
    afterCommit: () => {
      invalidatePublishedNavigation();
    },
  });

  if (!result.ok) {
    throw new Error(result.message);
  }

  return {
    message: "菜单已保存。",
    redirectTo: safeAdminReturnTo(
      formData.get("returnTo"),
      `/admin/navigation?locale=${result.data.localeQuery}&position=${result.data.positionQuery}`,
    ),
  };
}

export async function createNavigationItem(formData: FormData) {
  const result = await executeAdminCommand({
    name: "navigation.create",
    capability: "manage",
    input: formData,
    db: adminPrisma,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const label = String(fd.get("label") || "").trim();
      const rawHref = String(fd.get("href") || "").trim();
      const rawLocale = String(fd.get("locale") || "zh");
      const rawPosition = String(fd.get("position") || "header");
      const parentIdValue = String(fd.get("parentId") || "").trim();
      const externalChecked = fd.get("external") === "on";
      const publishNow = fd.get("publishNow") === "on";

      if (!label) {
        throw new AdminCommandInputError("菜单名称不能为空。");
      }

      const localeEntry = getNavigationLocaleByValue(rawLocale);
      const positionEntry = getNavigationPositionByValue(rawPosition);
      const normalized = normalizeNavigationHref(rawHref, localeEntry.path);
      const external = normalized.external || externalChecked;
      const parentId = parentIdValue || null;

      return {
        label,
        localeEntry,
        positionEntry,
        href: normalized.href,
        external,
        parentId,
        publishNow,
        returnTo: fd.get("returnTo"),
      };
    },
    execute: async ({ input, tx }) => {
      if (input.parentId) {
        const parent = await tx.navigationItem.findUnique({
          where: { id: input.parentId },
          select: { id: true, locale: true, position: true, parentId: true },
        });

        if (!parent) {
          throw new AdminCommandInputError("父级菜单不存在。");
        }
        if (parent.parentId) {
          throw new AdminCommandInputError(
            "暂时只支持二级菜单，不能在子菜单下面继续新增。",
          );
        }
        if (
          parent.locale !== input.localeEntry.dbValue ||
          parent.position !== input.positionEntry.dbValue
        ) {
          throw new AdminCommandInputError("父级菜单必须属于当前语言和当前导航位置。");
        }
      }

      const lastSibling = await tx.navigationItem.findFirst({
        where: {
          locale: input.localeEntry.dbValue,
          position: input.positionEntry.dbValue,
          parentId: input.parentId,
        },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });

      const sortOrder = (lastSibling?.sortOrder || 0) + 10;
      const safeToPublish = canPublishNavigationItem({
        href: input.href,
        external: input.external,
      });

      const created = await tx.navigationItem.create({
        data: {
          locale: input.localeEntry.dbValue,
          label: input.label,
          href: input.href,
          position: input.positionEntry.dbValue,
          parentId: input.parentId,
          external: input.external,
          status: input.publishNow && safeToPublish ? "PUBLISHED" : "DRAFT",
          sortOrder,
        },
      });

      return {
        id: created.id,
        localeValue: input.localeEntry.value,
        positionValue: input.positionEntry.value,
        status: created.status,
      };
    },
    audit: ({ input, data }) => ({
      action: "navigation_create",
      targetType: "navigation_item",
      targetId: data.id,
      newValue: {
        label: input.label,
        href: input.href,
        locale: data.localeValue,
        position: data.positionValue,
        status: data.status,
      },
    }),
    afterCommit: () => {
      invalidatePublishedNavigation();
    },
  });

  if (!result.ok) {
    throw new Error(result.message);
  }

  return {
    message: "导航已创建。",
    redirectTo: safeAdminReturnTo(
      formData.get("returnTo"),
      `/admin/navigation?locale=${result.data.localeValue}&position=${result.data.positionValue}`,
    ),
  };
}

export async function seedDefaultNavigation(formData: FormData) {
  const result = await executeAdminCommand({
    name: "navigation.seed_defaults",
    capability: "manage",
    input: formData,
    db: adminPrisma,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const localeEntry = getNavigationLocaleByValue(String(fd.get("locale") || "zh"));
      const positionEntry = getNavigationPositionByValue(
        String(fd.get("position") || "footer"),
      );
      return { localeEntry, positionEntry };
    },
    execute: async ({ input, tx }) => {
      const groups = getDefaultNavigationItems({
        locale: input.localeEntry.value,
        position: input.positionEntry.value,
      });

      let createdCount = 0;
      for (const [groupIndex, group] of groups.entries()) {
        let parent = await tx.navigationItem.findFirst({
          where: {
            locale: input.localeEntry.dbValue,
            position: input.positionEntry.dbValue,
            parentId: null,
            href: group.href,
          },
          select: { id: true },
        });

        if (!parent) {
          parent = await tx.navigationItem.create({
            data: {
              locale: input.localeEntry.dbValue,
              position: input.positionEntry.dbValue,
              label: group.label,
              href: group.href,
              parentId: null,
              external: false,
              status: "PUBLISHED",
              sortOrder: (groupIndex + 1) * 10,
            },
            select: { id: true },
          });
          createdCount += 1;
        }

        for (const [childIndex, child] of (group.children || []).entries()) {
          const exists = await tx.navigationItem.findFirst({
            where: {
              locale: input.localeEntry.dbValue,
              position: input.positionEntry.dbValue,
              parentId: parent.id,
              href: child.href,
            },
            select: { id: true },
          });

          if (exists) continue;

          await tx.navigationItem.create({
            data: {
              locale: input.localeEntry.dbValue,
              position: input.positionEntry.dbValue,
              label: child.label,
              href: child.href,
              parentId: parent.id,
              external: false,
              status: "PUBLISHED",
              sortOrder: (childIndex + 1) * 10,
            },
          });
          createdCount += 1;
        }
      }

      return {
        localePath: input.localeEntry.path,
        localeValue: input.localeEntry.value,
        positionValue: input.positionEntry.value,
        createdCount,
      };
    },
    audit: ({ data }) => ({
      action: "navigation_seed_defaults",
      targetType: "navigation_item",
      newValue: {
        locale: data.localeValue,
        position: data.positionValue,
        createdCount: data.createdCount,
      },
    }),
    afterCommit: ({ data }) => {
      invalidatePublishedNavigation();
      revalidatePath(`/${data.localePath}`);
    },
  });

  if (!result.ok) {
    throw new Error(result.message);
  }

  redirect(
    `/admin/navigation?locale=${result.data.localeValue}&position=${result.data.positionValue}&seeded=1`,
  );
}
