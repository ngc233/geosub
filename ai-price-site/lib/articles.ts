import "server-only";

import type {
  Article,
  ArticleCategory,
  ArticleStatus,
  ArticleTag,
  ArticleType,
  Locale,
  ProductCategory,
} from "@prisma/client";
import { retiredGuideSlugs } from "./public-launch-routes";
import { prisma } from "./prisma";
import type { SiteLocale } from "./site-locale";

export type ArticleListItem = Article & {
  category: ArticleCategory | null;
};

export type ArticleTagListItem = ArticleTag & {
  _count?: {
    articleLinks: number;
  };
};

export type ArticleDetail = ArticleListItem & {
  tagLinks: Array<{
    tag: {
      id: string;
      slug: string;
      name: string;
    };
  }>;
  relations: Array<{
    id: string;
    relationType: string;
    title: string | null;
    description: string | null;
    product: {
      slug: string;
      name: string;
      category: ProductCategory;
    } | null;
    relatedArticle: {
      slug: string;
      title: string;
    } | null;
  }>;
};

export const articleTypeLabels: Record<ArticleType, string> = {
  GUIDE: "指南",
  HOW_TO: "教程",
  COMPARISON: "对比",
  RANKING: "榜单",
  NEWS: "更新",
  METHODOLOGY: "方法论",
  FAQ_HUB: "问答合集",
  REVIEW: "测评",
  ANNOUNCEMENT: "公告",
  OTHER: "其他",
};

const articleTypeLabelsEn: Record<ArticleType, string> = {
  GUIDE: "Guide",
  HOW_TO: "How-to",
  COMPARISON: "Comparison",
  RANKING: "Ranking",
  NEWS: "Update",
  METHODOLOGY: "Methodology",
  FAQ_HUB: "FAQ",
  REVIEW: "Review",
  ANNOUNCEMENT: "Announcement",
  OTHER: "Other",
};

const articleTypeLabelsByLocale: Partial<
  Record<SiteLocale, Record<ArticleType, string>>
> = {
  zh: articleTypeLabels,
  en: articleTypeLabelsEn,
  "zh-tw": {
    GUIDE: "指南",
    HOW_TO: "教學",
    COMPARISON: "比較",
    RANKING: "排行榜",
    NEWS: "更新",
    METHODOLOGY: "研究方法",
    FAQ_HUB: "常見問答",
    REVIEW: "評測",
    ANNOUNCEMENT: "公告",
    OTHER: "其他",
  },
  ja: {
    GUIDE: "ガイド",
    HOW_TO: "ハウツー",
    COMPARISON: "比較",
    RANKING: "ランキング",
    NEWS: "更新情報",
    METHODOLOGY: "調査方法",
    FAQ_HUB: "よくある質問",
    REVIEW: "レビュー",
    ANNOUNCEMENT: "お知らせ",
    OTHER: "その他",
  },
  ko: {
    GUIDE: "가이드",
    HOW_TO: "활용법",
    COMPARISON: "비교",
    RANKING: "순위",
    NEWS: "업데이트",
    METHODOLOGY: "방법론",
    FAQ_HUB: "FAQ",
    REVIEW: "리뷰",
    ANNOUNCEMENT: "공지",
    OTHER: "기타",
  },
  es: {
    GUIDE: "Guía",
    HOW_TO: "Tutorial",
    COMPARISON: "Comparativa",
    RANKING: "Ranking",
    NEWS: "Actualización",
    METHODOLOGY: "Metodología",
    FAQ_HUB: "Preguntas frecuentes",
    REVIEW: "Análisis",
    ANNOUNCEMENT: "Aviso",
    OTHER: "Otros",
  },
};

export function getArticleTypeLabel(
  articleType: ArticleType,
  locale: SiteLocale = "zh",
) {
  const labels = articleTypeLabelsByLocale[locale] ?? articleTypeLabelsEn;
  return labels[articleType];
}

export const articleStatusLabels: Record<ArticleStatus, string> = {
  DRAFT: "草稿",
  REVIEW: "待审核",
  PUBLISHED: "已发布",
  SCHEDULED: "定时发布",
  ARCHIVED: "已归档",
};

export function normalizeArticleSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

export function estimateReadingTime(markdown: string | null | undefined) {
  const text = String(markdown || "").replace(/[#>*_[\]()`-]/g, " ");
  const latinWords = text.match(/[A-Za-z0-9]+/g)?.length || 0;
  const cjkChars = text.match(/[\u3400-\u9fff]/g)?.length || 0;
  const units = latinWords + Math.ceil(cjkChars / 2);

  return Math.max(1, Math.ceil(units / 220));
}

export { renderArticleMarkdown } from "./article-markdown";

export async function getPublishedArticles(locale: Locale = "ZH") {
  const now = new Date();

  return prisma.article.findMany({
    where: {
      locale,
      noindex: false,
      slug: { notIn: [...retiredGuideSlugs] },
      deletedAt: null,
      OR: [
        {
          status: "PUBLISHED",
        },
        {
          status: "SCHEDULED",
          scheduledAt: {
            lte: now,
          },
        },
      ],
    },
    include: {
      category: true,
    },
    orderBy: [
      {
        isFeatured: "desc",
      },
      {
        publishedAt: "desc",
      },
      {
        updatedAt: "desc",
      },
    ],
  });
}

export function publicArticleWhere(locale: Locale = "ZH") {
  const now = new Date();

  return {
    locale,
    slug: { notIn: [...retiredGuideSlugs] },
    deletedAt: null,
    OR: [
      {
        status: "PUBLISHED" as const,
      },
      {
        status: "SCHEDULED" as const,
        scheduledAt: {
          lte: now,
        },
      },
    ],
  };
}

function publishedArticleWhere(locale: Locale = "ZH") {
  return {
    ...publicArticleWhere(locale),
    noindex: false,
  };
}

export async function getPublishedArticleBySlug(slug: string, locale: Locale = "ZH") {
  if (retiredGuideSlugs.includes(slug)) return null;

  return prisma.article.findFirst({
    where: {
      ...publicArticleWhere(locale),
      slug,
    },
    include: {
      category: true,
      tagLinks: {
        include: {
          tag: {
            select: {
              id: true,
              slug: true,
              name: true,
            },
          },
        },
      },
      relations: {
        where: {
          status: "PUBLISHED",
          OR: [
            { relatedArticle: null },
            { relatedArticle: { slug: { notIn: [...retiredGuideSlugs] } } },
          ],
        },
        include: {
          product: {
            select: {
              slug: true,
              name: true,
              category: true,
            },
          },
          relatedArticle: {
            select: {
              slug: true,
              title: true,
            },
          },
        },
        orderBy: {
          sortOrder: "asc",
        },
      },
    },
  });
}

export async function getPublishedArticleCategoryBySlug(slug: string, locale: Locale = "ZH") {
  return prisma.articleCategory.findFirst({
    where: {
      slug,
      locale,
      status: "PUBLISHED",
    },
  });
}

export async function getPublishedArticlesByCategorySlug(slug: string, locale: Locale = "ZH") {
  return prisma.article.findMany({
    where: {
      ...publishedArticleWhere(locale),
      category: {
        slug,
        locale,
        status: "PUBLISHED",
      },
    },
    include: {
      category: true,
    },
    orderBy: [
      {
        isFeatured: "desc",
      },
      {
        publishedAt: "desc",
      },
      {
        updatedAt: "desc",
      },
    ],
  });
}

export async function getPublishedArticleTagBySlug(slug: string, locale: Locale = "ZH") {
  return prisma.articleTag.findFirst({
    where: {
      slug,
      locale,
      status: "PUBLISHED",
    },
    include: {
      _count: {
        select: {
          articleLinks: true,
        },
      },
    },
  });
}

export async function getPublishedArticlesByTagSlug(slug: string, locale: Locale = "ZH") {
  return prisma.article.findMany({
    where: {
      ...publishedArticleWhere(locale),
      tagLinks: {
        some: {
          tag: {
            slug,
            locale,
            status: "PUBLISHED",
          },
        },
      },
    },
    include: {
      category: true,
    },
    orderBy: [
      {
        isFeatured: "desc",
      },
      {
        publishedAt: "desc",
      },
      {
        updatedAt: "desc",
      },
    ],
  });
}

export async function getPublishedArticleCategories(locale: Locale = "ZH") {
  return prisma.articleCategory.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      articles: {
        some: publishedArticleWhere(locale),
      },
    },
    include: {
      _count: {
        select: {
          articles: true,
        },
      },
    },
    orderBy: [
      {
        sortOrder: "asc",
      },
      {
        name: "asc",
      },
    ],
  });
}

export async function getPublishedArticleTags(locale: Locale = "ZH") {
  return prisma.articleTag.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      articleLinks: {
        some: {
          article: publishedArticleWhere(locale),
        },
      },
    },
    include: {
      _count: {
        select: {
          articleLinks: true,
        },
      },
    },
    orderBy: [
      {
        name: "asc",
      },
    ],
  });
}

export async function getArticleCategories(locale: Locale = "ZH") {
  return prisma.articleCategory.findMany({
    where: {
      locale,
      status: {
        in: ["DRAFT", "PUBLISHED"],
      },
    },
    orderBy: [
      {
        sortOrder: "asc",
      },
      {
        name: "asc",
      },
    ],
  });
}

export async function getArticleTags(locale: Locale = "ZH") {
  return prisma.articleTag.findMany({
    where: {
      locale,
      status: {
        in: ["DRAFT", "PUBLISHED"],
      },
    },
    orderBy: [
      {
        name: "asc",
      },
    ],
  });
}

export async function getAdminArticles({
  trashed = false,
}: { trashed?: boolean } = {}) {
  return prisma.article.findMany({
    where: {
      deletedAt: trashed
        ? {
            not: null,
          }
        : null,
    },
    include: {
      category: true,
      relations: {
        where: {
          status: "PUBLISHED",
        },
        select: {
          relationType: true,
        },
      },
    },
    orderBy: [
      {
        updatedAt: "desc",
      },
      {
        createdAt: "desc",
      },
    ],
  });
}

const unpublishedByLocale: Partial<Record<SiteLocale, string>> = {
  zh: "未发布",
  "zh-tw": "未發布",
  en: "Unpublished",
  ja: "未公開",
  ko: "미게시",
  es: "Sin publicar",
};

const articleIntlLocaleBySiteLocale: Record<SiteLocale, string> = {
  zh: "zh-CN",
  "zh-tw": "zh-TW",
  en: "en-US",
  ja: "ja-JP",
  ko: "ko-KR",
  es: "es-ES",
  tr: "tr-TR",
  ar: "ar",
  fr: "fr-FR",
  it: "it-IT",
  de: "de-DE",
  pt: "pt-PT",
};

export function formatArticleDate(
  value: Date | null | undefined,
  locale: SiteLocale = "zh",
) {
  if (!value) return unpublishedByLocale[locale] ?? "Unpublished";

  return value.toLocaleDateString(articleIntlLocaleBySiteLocale[locale] || "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}
