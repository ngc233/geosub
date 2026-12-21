"use server";
import { requireAdmin } from "@/lib/admin-auth";
import { sanitizeArticleHtml } from "@/lib/content-safety";
import { renderArticleMarkdown } from "@/lib/article-markdown";
import { safeAdminReturnTo } from "@/lib/admin-workflow-context";

import { type Prisma, type PrismaClient, ArticleStatus, ArticleType, Locale, StructuredDataType } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AdminCommandInputError, executeAdminCommand } from "../../../lib/admin-command";
import { invalidateAdminSeoReadModels } from "../../../lib/admin-read-model-cache";
import { linkSearchOpportunity } from "../../../lib/admin-search-opportunities";
import { getArticleSeoDraft } from "../../../lib/article-seo-draft";
import { estimateReadingTime, normalizeArticleSlug } from "../../../lib/articles";

import { assertAdminVersion, adminRecordVersion, AdminSaveConflict } from "../../../lib/admin-save";

export async function previewArticleBody(markdown: string) {
  await requireAdmin("manage");
  if (typeof markdown !== "string" || markdown.length > 250000) throw new Error("正文过长");
  return sanitizeArticleHtml(renderArticleMarkdown(markdown), true);
}

type ArticleDbClient = PrismaClient | Prisma.TransactionClient;

function cleanText(value: FormDataEntryValue | null) {
  return String(value || "").trim();
}

function cleanOptionalText(value: FormDataEntryValue | null) {
  const text = cleanText(value);
  return text.length > 0 ? text : null;
}

function parseLocale(value: FormDataEntryValue | null): Locale {
  return cleanText(value) === "EN" ? "EN" : "ZH";
}

function parseArticleType(value: FormDataEntryValue | null): ArticleType {
  const text = cleanText(value);
  const allowed: ArticleType[] = [
    "GUIDE",
    "HOW_TO",
    "COMPARISON",
    "RANKING",
    "NEWS",
    "METHODOLOGY",
    "FAQ_HUB",
    "REVIEW",
    "ANNOUNCEMENT",
    "OTHER",
  ];

  return allowed.includes(text as ArticleType) ? (text as ArticleType) : "GUIDE";
}

function parseStatus(value: FormDataEntryValue | null): ArticleStatus {
  const text = cleanText(value);
  const allowed: ArticleStatus[] = ["DRAFT", "REVIEW", "PUBLISHED", "SCHEDULED", "ARCHIVED"];

  return allowed.includes(text as ArticleStatus) ? (text as ArticleStatus) : "DRAFT";
}

function parseStructuredDataType(value: FormDataEntryValue | null): StructuredDataType {
  const text = cleanText(value);
  const allowed: StructuredDataType[] = [
    "ARTICLE",
    "BLOG_POSTING",
    "HOW_TO",
    "FAQ_PAGE",
    "NEWS_ARTICLE",
    "TECH_ARTICLE",
    "NONE",
  ];

  return allowed.includes(text as StructuredDataType) ? (text as StructuredDataType) : "ARTICLE";
}

function parseDate(value: FormDataEntryValue | null) {
  const text = cleanText(value);
  if (!text) return null;

  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function revalidateArticlePaths(slug?: string | null) {
  invalidateAdminSeoReadModels();
  revalidatePath("/zh/guides");
  revalidatePath("/en/guides");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/articles");
  revalidatePath("/admin/articles/trash");

  if (slug) {
    revalidatePath(`/zh/guides/${slug}`);
    revalidatePath(`/en/guides/${slug}`);
  }
}

function parseTagIds(formData: FormData) {
  return formData
    .getAll("tagIds")
    .map((value) => cleanText(value))
    .filter(Boolean);
}

function parseIds(formData: FormData, key: string) {
  return formData
    .getAll(key)
    .map((value) => cleanText(value))
    .filter(Boolean);
}

async function syncArticleTags(prisma: ArticleDbClient, articleId: string, tagIds: string[]) {
  await prisma.articleTagLink.deleteMany({
    where: {
      articleId,
    },
  });

  if (tagIds.length === 0) {
    return;
  }

  await prisma.articleTagLink.createMany({
    data: tagIds.map((tagId) => ({
      articleId,
      tagId,
    })),
    skipDuplicates: true,
  });
}

async function syncArticleRelations(prisma: ArticleDbClient, {
  articleId,
  productIds,
  relatedArticleIds,
}: {
  articleId: string;
  productIds: string[];
  relatedArticleIds: string[];
}) {
  await prisma.articleRelation.deleteMany({
    where: {
      articleId,
      relationType: {
        in: ["RELATED_PRODUCT", "RELATED_ARTICLE"],
      },
    },
  });

  const rows = [
    ...productIds.map((productId, index) => ({
      articleId,
      relationType: "RELATED_PRODUCT" as const,
      productId,
      sortOrder: index,
      status: "PUBLISHED" as const,
    })),
    ...relatedArticleIds.map((relatedArticleId, index) => ({
      articleId,
      relationType: "RELATED_ARTICLE" as const,
      relatedArticleId,
      sortOrder: productIds.length + index,
      status: "PUBLISHED" as const,
    })),
  ];

  if (rows.length === 0) {
    return;
  }

  await prisma.articleRelation.createMany({
    data: rows,
  });
}

function getArticleData(formData: FormData) {
  const title = cleanText(formData.get("title"));
  const slug = normalizeArticleSlug(cleanText(formData.get("slug")));
  const locale = parseLocale(formData.get("locale"));
  const status = parseStatus(formData.get("status"));
  const bodyMarkdown = cleanOptionalText(formData.get("bodyMarkdown"));
  const scheduledAt = parseDate(formData.get("scheduledAt"));
  const publishedAt = parseDate(formData.get("publishedAt"));

  return {
    title,
    slug,
    locale,
    subtitle: cleanOptionalText(formData.get("subtitle")),
    excerpt: cleanOptionalText(formData.get("excerpt")),
    articleType: parseArticleType(formData.get("articleType")),
    categoryId: cleanOptionalText(formData.get("categoryId")),
    coverImageUrl: cleanOptionalText(formData.get("coverImageUrl")),
    authorName: cleanOptionalText(formData.get("authorName")) || "GeoSub 编辑部",
    bodyMarkdown,
    status,
    isFeatured: formData.get("isFeatured") === "on",
    readingTime: estimateReadingTime(bodyMarkdown),
    publishedAt:
      status === "PUBLISHED" ? publishedAt || new Date() : publishedAt,
    scheduledAt: status === "SCHEDULED" ? scheduledAt : null,
    canonicalUrl: cleanOptionalText(formData.get("canonicalUrl")),
    seoTitle: cleanOptionalText(formData.get("seoTitle")),
    seoDescription: cleanOptionalText(formData.get("seoDescription")),
    seoKeywords: cleanOptionalText(formData.get("seoKeywords")),
    ogTitle: cleanOptionalText(formData.get("ogTitle")),
    ogDescription: cleanOptionalText(formData.get("ogDescription")),
    ogImageUrl: cleanOptionalText(formData.get("ogImageUrl")),
    structuredDataType: parseStructuredDataType(formData.get("structuredDataType")),
    tocEnabled: formData.get("tocEnabled") === "on",
    noindex: formData.get("noindex") === "on",
    nofollow: formData.get("nofollow") === "on",
  };
}

export async function createArticleAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article.create",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const data = getArticleData(fd);
      if (!data.title || !data.slug) {
        throw new AdminCommandInputError("请填写标题和网址标识。输入仍保留。");
      }
      return {
        data,
        tagIds: parseTagIds(fd),
        productIds: parseIds(fd, "relatedProductIds"),
        relatedArticleIds: parseIds(fd, "relatedArticleIds"),
        searchOpportunityQuery: cleanText(fd.get("searchOpportunityQuery")),
        saveIntent: fd.get("saveIntent"),
        returnTo: safeAdminReturnTo(fd.get("returnTo"), "/admin/articles"),
      };
    },
    preflight: async ({ input, db }) => {
      const exists = await db.article.findUnique({
        where: {
          slug_locale: {
            slug: input.data.slug,
            locale: input.data.locale,
          },
        },
      });
      if (exists) {
        throw new AdminCommandInputError(
          "此语言下的网址标识已存在，请更换。输入仍保留。",
        );
      }
    },
    execute: async ({ admin, input, tx }) => {
      const article = await tx.article.create({
        data: input.data,
      });

      await syncArticleTags(tx, article.id, input.tagIds);
      await syncArticleRelations(tx, {
        articleId: article.id,
        productIds: input.productIds,
        relatedArticleIds: input.relatedArticleIds.filter(
          (id) => id !== article.id,
        ),
      });

      await linkSearchOpportunity(
        {
          query: input.searchOpportunityQuery,
          articleId: article.id,
          adminId: admin.id,
        },
        tx as Prisma.TransactionClient,
      );

      return {
        article,
        saveIntent: input.saveIntent,
        returnTo: input.returnTo,
      };
    },
    audit: ({ data }) => ({
      action: "create",
      targetType: "article",
      targetId: data.article.id,
      newValue: {
        title: data.article.title,
        slug: data.article.slug,
        status: data.article.status,
      },
      note: "Created article from GeoSub Admin.",
    }),
    invalidate: ["seo"],
    revalidatePaths: ["/admin/search-demand"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.article.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  return {
    redirectTo:
      result.data.saveIntent === "return"
        ? result.data.returnTo
        : `/admin/articles/${result.data.article.id}/edit?created=1&returnTo=${encodeURIComponent(
            result.data.returnTo,
          )}`,
  };
}

export async function updateArticleAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article.update",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const id = cleanText(fd.get("id"));
      const data = getArticleData(fd);
      if (!id || !data.title || !data.slug) {
        throw new AdminCommandInputError(
          "必填资料不完整，请检查后重试。输入仍保留。",
        );
      }
      return {
        id,
        data,
        tagIds: parseTagIds(fd),
        productIds: parseIds(fd, "relatedProductIds"),
        relatedArticleIds: parseIds(fd, "relatedArticleIds").filter(
          (relatedId) => relatedId !== id,
        ),
        replaceLegacyHtml: fd.get("replaceLegacyHtml") === "on",
        recordVersion: fd.get("recordVersion"),
      };
    },
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM articles WHERE id = ${input.id}::uuid FOR UPDATE`;
      const current = await tx.article.findUnique({
        where: { id: input.id },
      });

      if (!current) {
        throw new AdminSaveConflict(
          "文章已不存在，请保留输入并返回文章列表核对。",
        );
      }

      assertAdminVersion(current, input.recordVersion);
      if (current.deletedAt) {
        throw new AdminSaveConflict("文章已移入回收站，请先核对状态。");
      }

      const slugOwner = await tx.article.findUnique({
        where: {
          slug_locale: {
            slug: input.data.slug,
            locale: input.data.locale,
          },
        },
      });

      if (slugOwner && slugOwner.id !== input.id) {
        throw new AdminSaveConflict("此语言下的网址标识已存在，请更换后保存。");
      }

      const bodyChanged = (current.bodyMarkdown || "").replace(/\r\n/g, "\n").trim() !==
        (input.data.bodyMarkdown || "").replace(/\r\n/g, "\n").trim();
      if (current.bodyHtml && bodyChanged && !input.replaceLegacyHtml) {
        throw new AdminCommandInputError("请先确认是否用 Markdown 替换旧版 HTML 正文。");
      }
      if (current.bodyHtml && input.replaceLegacyHtml && !input.data.bodyMarkdown) {
        throw new AdminCommandInputError("请先填写完整的 Markdown 正文，再替换旧版 HTML。");
      }
      const updated = await tx.article.update({
        where: { id: input.id },
        data: current.bodyHtml && input.replaceLegacyHtml ? { ...input.data, bodyHtml: null } : input.data,
      });

      await syncArticleTags(tx, updated.id, input.tagIds);
      await syncArticleRelations(tx, {
        articleId: updated.id,
        productIds: input.productIds,
        relatedArticleIds: input.relatedArticleIds,
      });

      return { current, updated };
    },
    audit: ({ data }) => ({
      action: "update",
      targetType: "article",
      targetId: data.updated.id,
      oldValue: {
        title: data.current.title,
        slug: data.current.slug,
        status: data.current.status,
      },
      newValue: {
        title: data.updated.title,
        slug: data.updated.slug,
        status: data.updated.status,
      },
      note: "Updated article from GeoSub Admin.",
    }),
    invalidate: ["seo"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.current.slug);
      revalidateArticlePaths(data.updated.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  return { recordVersion: adminRecordVersion(result.data.updated) };
}

export async function archiveArticleAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article.archive",
    capability: "manage",
    input: formData,
    parseInput: (raw) => ({
      id: cleanText((raw as FormData).get("id")),
    }),
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM articles WHERE id = ${input.id}::uuid FOR UPDATE`;
      const article = await tx.article.findUnique({ where: { id: input.id } });

      if (!article || article.deletedAt) {
        throw new AdminSaveConflict(
          "文章已不存在或状态已变化，请刷新列表核对。",
        );
      }

      const updated = await tx.article.update({
        where: { id: article.id },
        data: {
          status: "ARCHIVED",
          noindex: true,
          scheduledAt: null,
        },
      });

      return { article, updated };
    },
    audit: ({ data }) => ({
      action: "archive",
      targetType: "article",
      targetId: data.article.id,
      oldValue: {
        title: data.article.title,
        slug: data.article.slug,
        status: data.article.status,
      },
      newValue: {
        title: data.updated.title,
        slug: data.updated.slug,
        status: data.updated.status,
      },
      note: "Archived article from GeoSub Admin.",
    }),
    invalidate: ["seo"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.article.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  redirect("/admin/articles?archived=1");
}

export async function moveArticleToTrashAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article.trash",
    capability: "manage",
    input: formData,
    parseInput: (raw) => ({
      id: cleanText((raw as FormData).get("id")),
    }),
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM articles WHERE id = ${input.id}::uuid FOR UPDATE`;
      const article = await tx.article.findUnique({ where: { id: input.id } });

      if (!article || article.deletedAt) {
        throw new AdminSaveConflict(
          "文章已不存在或状态已变化，请刷新列表核对。",
        );
      }

      const updated = await tx.article.update({
        where: { id: article.id },
        data: {
          status: "ARCHIVED",
          noindex: true,
          scheduledAt: null,
          deletedAt: new Date(),
        },
      });

      return { article, updated };
    },
    audit: ({ data }) => ({
      action: "trash",
      targetType: "article",
      targetId: data.article.id,
      oldValue: {
        title: data.article.title,
        slug: data.article.slug,
        status: data.article.status,
      },
      newValue: {
        title: data.updated.title,
        slug: data.updated.slug,
        status: data.updated.status,
        deletedAt: data.updated.deletedAt,
      },
      note: "Moved article to trash from GeoSub Admin.",
    }),
    invalidate: ["seo"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.article.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  redirect("/admin/articles?trashed=1");
}

export async function restoreArticleFromTrashAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article.restore",
    capability: "manage",
    input: formData,
    parseInput: (raw) => ({
      id: cleanText((raw as FormData).get("id")),
    }),
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM articles WHERE id = ${input.id}::uuid FOR UPDATE`;
      const article = await tx.article.findUnique({ where: { id: input.id } });

      if (!article || !article.deletedAt) {
        throw new AdminSaveConflict(
          "文章已不存在或状态已变化，请刷新列表核对。",
        );
      }

      const updated = await tx.article.update({
        where: { id: article.id },
        data: {
          deletedAt: null,
          status: "DRAFT",
          noindex: false,
        },
      });

      return { article, updated };
    },
    audit: ({ data }) => ({
      action: "restore",
      targetType: "article",
      targetId: data.article.id,
      oldValue: {
        title: data.article.title,
        slug: data.article.slug,
        status: data.article.status,
        deletedAt: data.article.deletedAt,
      },
      newValue: {
        title: data.updated.title,
        slug: data.updated.slug,
        status: data.updated.status,
        deletedAt: data.updated.deletedAt,
      },
      note: "Restored article from trash as draft.",
    }),
    invalidate: ["seo"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.article.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  redirect("/admin/articles/trash?restored=1");
}

export async function permanentlyDeleteArticleAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article.permanently_delete",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      if (fd.get("confirmDelete") !== "on") {
        throw new AdminCommandInputError("请先确认永久删除，此操作不可恢复。");
      }
      return {
        id: cleanText(fd.get("id")),
      };
    },
    execute: async ({ input, tx: prisma }) => {
      await prisma.$queryRaw`SELECT id FROM articles WHERE id = ${input.id}::uuid FOR UPDATE`;
      const article = await prisma.article.findUnique({
        where: { id: input.id },
      });

      if (!article || !article.deletedAt) {
        throw new AdminSaveConflict("文章已恢复或删除，请刷新回收站核对。");
      }

      await prisma.article.delete({
        where: { id: article.id },
      });

      return article;
    },
    audit: ({ data }) => ({
      action: "delete",
      targetType: "article",
      targetId: data.id,
      oldValue: {
        title: data.title,
        slug: data.slug,
        status: data.status,
        deletedAt: data.deletedAt,
      },
      note: "Permanently deleted article from trash.",
    }),
    invalidate: ["seo"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  redirect("/admin/articles/trash?deleted=1");
}

export async function generateArticleSeoDraftAction(formData: FormData) {
  let preparedDraft: NonNullable<Awaited<ReturnType<typeof getArticleSeoDraft>>> | null =
    null;

  const result = await executeAdminCommand({
    name: "article.generate_seo_draft",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const id = cleanText(fd.get("id"));
      if (!id) {
        throw new AdminCommandInputError(
          "必填资料不完整，请检查后重试。输入仍保留。",
        );
      }
      return {
        id,
        recordVersion: fd.get("recordVersion"),
      };
    },
    preflight: async ({ input, db }) => {
      const before = await db.article.findUnique({ where: { id: input.id } });
      if (
        !before ||
        before.deletedAt ||
        adminRecordVersion(before) !== String(input.recordVersion || "")
      ) {
        throw new AdminSaveConflict(
          "文章已改变，请重新打开页面核对后再应用草稿。",
        );
      }
      const draft = await getArticleSeoDraft(input.id);
      if (!draft) {
        throw new AdminCommandInputError("文章草稿不可用，请重新打开页面核对。");
      }
      preparedDraft = draft;
    },
    execute: async ({ input, tx }) => {
      const draft = preparedDraft!;
      await tx.$queryRaw`SELECT id FROM articles WHERE id = ${input.id}::uuid FOR UPDATE`;
      const draftArticle = await tx.article.findUnique({
        where: { id: input.id },
      });

      if (!draftArticle || draftArticle.deletedAt) {
        throw new AdminSaveConflict("文章已不存在或已移入回收站。");
      }

      assertAdminVersion(draftArticle, input.recordVersion);
      const draftUpdated = await tx.article.update({
        where: { id: input.id },
        data: {
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          seoKeywords: draft.seoKeywords,
          ogTitle: draft.ogTitle,
          ogDescription: draft.ogDescription,
          canonicalUrl: draft.canonicalUrl,
          structuredDataType: draft.structuredDataType,
        },
      });

      return { draftUpdated, draft };
    },
    audit: ({ data }) => ({
      action: "generate",
      targetType: "article_seo_draft",
      targetId: data.draftUpdated.id,
      newValue: {
        seoTitle: data.draft.seoTitle,
        seoDescription: data.draft.seoDescription,
        seoKeywords: data.draft.seoKeywords,
        score: data.draft.score,
        issues: data.draft.issues,
        relatedProductCount: data.draft.relatedProductCount,
        relatedArticleCount: data.draft.relatedArticleCount,
      },
      note: "Applied article SEO draft after preview.",
    }),
    invalidate: ["seo"],
    afterCommit: ({ data }) => {
      revalidateArticlePaths(data.draftUpdated.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  redirect(`/admin/articles/${result.data.draftUpdated.id}/edit?seoDrafted=1`);
}

export async function createArticleCategoryAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article_category.create",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const name = cleanText(fd.get("name"));
      const slug = normalizeArticleSlug(cleanText(fd.get("slug")) || name);
      const locale = parseLocale(fd.get("locale"));
      if (!name || !slug) {
        redirect(`/admin/articles/taxonomy?locale=${locale}&error=missing`);
      }
      return {
        name,
        slug,
        locale,
        description: cleanOptionalText(fd.get("description")),
        seoTitle: cleanOptionalText(fd.get("seoTitle")),
        seoDescription: cleanOptionalText(fd.get("seoDescription")),
      };
    },
    execute: async ({ input, tx }) => {
      const exists = await tx.articleCategory.findUnique({
        where: {
          slug_locale: {
            slug: input.slug,
            locale: input.locale,
          },
        },
      });

      if (exists) {
        redirect(
          `/admin/articles/taxonomy?locale=${input.locale}&error=category-slug`,
        );
      }

      return tx.articleCategory.create({
        data: {
          name: input.name,
          slug: input.slug,
          locale: input.locale,
          description: input.description,
          seoTitle: input.seoTitle,
          seoDescription: input.seoDescription,
          status: "PUBLISHED",
        },
      });
    },
    audit: ({ data }) => ({
      action: "create",
      targetType: "article_category",
      targetId: data.id,
      newValue: {
        name: data.name,
        slug: data.slug,
      },
      note: "Created article category from GeoSub Admin.",
    }),
    invalidate: ["seo"],
    revalidatePaths: ["/admin/articles/taxonomy"],
    afterCommit: () => {
      revalidateArticlePaths();
    },
  });

  if (!result.ok) {
    redirect(`/admin/articles/taxonomy?error=missing`);
  }
  redirect(
    `/admin/articles/taxonomy?locale=${result.data.locale}&created=category`,
  );
}

export async function createArticleTagAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article_tag.create",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const name = cleanText(fd.get("name"));
      const slug = normalizeArticleSlug(cleanText(fd.get("slug")) || name);
      const locale = parseLocale(fd.get("locale"));
      if (!name || !slug) {
        redirect(`/admin/articles/taxonomy?locale=${locale}&error=missing`);
      }
      return {
        name,
        slug,
        locale,
        description: cleanOptionalText(fd.get("description")),
      };
    },
    execute: async ({ input, tx }) => {
      const exists = await tx.articleTag.findUnique({
        where: {
          slug_locale: {
            slug: input.slug,
            locale: input.locale,
          },
        },
      });

      if (exists) {
        redirect(
          `/admin/articles/taxonomy?locale=${input.locale}&error=tag-slug`,
        );
      }

      return tx.articleTag.create({
        data: {
          name: input.name,
          slug: input.slug,
          locale: input.locale,
          description: input.description,
          status: "PUBLISHED",
        },
      });
    },
    audit: ({ data }) => ({
      action: "create",
      targetType: "article_tag",
      targetId: data.id,
      newValue: {
        name: data.name,
        slug: data.slug,
      },
      note: "Created article tag from GeoSub Admin.",
    }),
    invalidate: ["seo"],
    revalidatePaths: ["/admin/articles/taxonomy"],
    afterCommit: () => {
      revalidateArticlePaths();
    },
  });

  if (!result.ok) {
    redirect(`/admin/articles/taxonomy?error=missing`);
  }
  redirect(`/admin/articles/taxonomy?locale=${result.data.locale}&created=tag`);
}

export async function toggleArticleCategoryStatusAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article_category.toggle_status",
    capability: "manage",
    input: formData,
    parseInput: (raw) => ({
      id: cleanText((raw as FormData).get("id")),
    }),
    execute: async ({ input, tx }) => {
      const category = await tx.articleCategory.findUnique({
        where: { id: input.id },
      });

      if (!category) {
        redirect("/admin/articles/taxonomy?error=not-found");
      }

      const nextStatus = category.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
      await tx.articleCategory.update({
        where: { id: input.id },
        data: { status: nextStatus },
      });

      return { category, nextStatus };
    },
    audit: ({ data }) => ({
      action: "toggle_status",
      targetType: "article_category",
      targetId: data.category.id,
      oldValue: { status: data.category.status },
      newValue: { status: data.nextStatus },
      note: "Toggled article category publish status.",
    }),
    invalidate: ["seo"],
    revalidatePaths: ["/admin/articles/taxonomy"],
    afterCommit: () => {
      revalidateArticlePaths();
    },
  });

  if (!result.ok) {
    redirect("/admin/articles/taxonomy?error=not-found");
  }
  redirect(`/admin/articles/taxonomy?locale=${result.data.category.locale}`);
}

export async function toggleArticleTagStatusAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "article_tag.toggle_status",
    capability: "manage",
    input: formData,
    parseInput: (raw) => ({
      id: cleanText((raw as FormData).get("id")),
    }),
    execute: async ({ input, tx }) => {
      const tag = await tx.articleTag.findUnique({
        where: { id: input.id },
      });

      if (!tag) {
        redirect("/admin/articles/taxonomy?error=not-found");
      }

      const nextStatus = tag.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
      await tx.articleTag.update({
        where: { id: input.id },
        data: { status: nextStatus },
      });

      return { tag, nextStatus };
    },
    audit: ({ data }) => ({
      action: "toggle_status",
      targetType: "article_tag",
      targetId: data.tag.id,
      oldValue: { status: data.tag.status },
      newValue: { status: data.nextStatus },
      note: "Toggled article tag publish status.",
    }),
    invalidate: ["seo"],
    revalidatePaths: ["/admin/articles/taxonomy"],
    afterCommit: () => {
      revalidateArticlePaths();
    },
  });

  if (!result.ok) {
    redirect("/admin/articles/taxonomy?error=not-found");
  }
  redirect(`/admin/articles/taxonomy?locale=${result.data.tag.locale}`);
}
