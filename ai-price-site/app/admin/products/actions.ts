"use server";
import { appStoreJobSql } from "../../../lib/admin-product-scope";
import { paidApp } from "../../../lib/software-purchase-scope";
import { safeAdminReturnTo } from "@/lib/admin-workflow-context";

import { type Prisma, ProductCategory, PublishStatus, StructuredDataType } from "@prisma/client";
import { redirect } from "next/navigation";
import { AdminCommandInputError, executeAdminCommand } from "../../../lib/admin-command";
import { fetchAdminExternalJson } from "../../../lib/admin-external-fetch";
import { fetchOfficialSiteIcon } from "../../../lib/official-site-logo";
import { adminPrisma as prisma } from "../../../lib/prisma";
import { invalidatePublicPricing } from "../../../lib/public-pricing-cache-actions";
import { cacheRemoteProductLogo } from "../../../lib/product-logo-storage";

import { assertAdminVersion, adminRecordVersion, AdminSaveConflict } from "../../../lib/admin-save";

function cleanText(value: FormDataEntryValue | null) {
  return String(value || "").trim();
}

function cleanOptionalText(value: FormDataEntryValue | null) {
  const text = cleanText(value);
  return text.length > 0 ? text : null;
}

function normalizeSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

function parseSortOrder(value: FormDataEntryValue | null) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function parseCategory(value: FormDataEntryValue | null): ProductCategory {
  const category = cleanText(value);

  if (
    category === "AI" ||
    category === "STREAMING" ||
    category === "SOFTWARE" ||
    category === "GAME" ||
    category === "GIFT_CARD" ||
    category === "VPN" ||
    category === "PAYMENT" ||
    category === "OTHER"
  ) {
    return category;
  }

  return "AI";
}

function parseStatus(value: FormDataEntryValue | null): PublishStatus {
  const status = cleanText(value);

  if (
    status === "DRAFT" ||
    status === "REVIEW" ||
    status === "PUBLISHED" ||
    status === "ARCHIVED"
  ) {
    return status;
  }

  return "DRAFT";
}

function parseStructuredDataType(value: FormDataEntryValue | null): StructuredDataType {
  const text = cleanText(value);

  if (
    text === "ARTICLE" ||
    text === "BLOG_POSTING" ||
    text === "HOW_TO" ||
    text === "FAQ_PAGE" ||
    text === "NEWS_ARTICLE" ||
    text === "TECH_ARTICLE" ||
    text === "NONE"
  ) {
    return text;
  }

  return "NONE";
}

function normalizeNameForMatch(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

async function findAppStoreApp(productName: string) {
  const data = await fetchAdminExternalJson<{
    results?: Array<{
      trackId?: number;
      trackName?: string;
      trackViewUrl?: string;
      sellerName?: string;
      sellerUrl?: string;
      artworkUrl512?: string;
      artworkUrl100?: string;
      artworkUrl60?: string;
    }>;
  }>(
    `https://itunes.apple.com/search?term=${encodeURIComponent(productName)}&entity=software&limit=5`,
    { label: "itunes_product_search" },
  );

  if (!data) {
    return null;
  }

  const expected = normalizeNameForMatch(productName);
  const candidates = data.results || [];
  const exact =
    candidates.find((candidate) => normalizeNameForMatch(candidate.trackName || "") === expected) ||
    candidates.find((candidate) => {
      const trackName = normalizeNameForMatch(candidate.trackName || "");
      return trackName.includes(expected) || expected.includes(trackName);
    });

  if (!exact?.trackId || !exact.trackViewUrl) {
    return null;
  }

  return {
    appStoreId: String(exact.trackId),
    appStoreUrl: exact.trackViewUrl,
    appStoreName: exact.trackName || productName,
    sellerName: exact.sellerName || null,
    sellerUrl: exact.sellerUrl || null,
    artworkUrl: normalizeAppStoreArtworkUrl(
      exact.artworkUrl512 || exact.artworkUrl100 || exact.artworkUrl60 || null,
    ),
  };
}

function normalizeAppStoreArtworkUrl(value: string | null | undefined) {
  const url = value?.trim();

  if (!url) {
    return null;
  }

  return url.replace(/\/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i, "/512x512bb.$1");
}

async function lookupAppStoreArtwork(appStoreId: string | null) {
  if (!appStoreId) {
    return null;
  }

  const data = await fetchAdminExternalJson<{
    results?: Array<{
      trackName?: string;
      sellerName?: string;
      sellerUrl?: string;
      artworkUrl512?: string;
      artworkUrl100?: string;
      artworkUrl60?: string;
    }>;
  }>(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(appStoreId)}`,
    { label: "itunes_artwork_lookup" },
  );

  if (!data) {
    return null;
  }
  const app = data.results?.[0];
  const logoUrl = normalizeAppStoreArtworkUrl(
    app?.artworkUrl512 || app?.artworkUrl100 || app?.artworkUrl60 || null,
  );

  if (!logoUrl) {
    return null;
  }

  return {
    logoUrl,
    appName: app?.trackName || null,
    sellerName: app?.sellerName || null,
    sellerUrl: app?.sellerUrl || null,
  };
}

async function configureAppStoreSourceForProduct({
  productId,
  productName,
  productCategory,
  provider,
  appStoreUrl,
  appStoreId,
}: {
  productId: string;
  productName: string;
  productCategory: string;
  provider: string | null;
  appStoreUrl: string;
  appStoreId: string;
}, db: Prisma.TransactionClient = prisma) {
  if (appStoreId === paidApp.id || extractAppStoreId(appStoreUrl) === paidApp.id) {
    throw new AdminSaveConflict("Shadowrocket 买断价不使用内购采集任务。");
  }
  const jobType = productCategory === "SOFTWARE" ? "price_check"
    : productCategory === "STREAMING" ? "streaming_pricing" : "ai_pricing";
  return db.$queryRaw<Array<{ source_id: string }>>`
    WITH upserted_source AS (
      INSERT INTO price_sources (
        id,
        source_key,
        name,
        source_level,
        type,
        provider,
        base_url,
        country_url_pattern,
        requires_javascript,
        requires_account,
        requires_geo,
        terms_risk,
        reliability_score,
        status,
        note,
        created_at,
        updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${`product-${productId}-app-store`}::text,
        ${`${productName} App Store`}::text,
        'A'::source_level,
        'app_store'::price_source_type,
        ${provider || productName}::text,
        ${appStoreUrl}::text,
        ${appStoreUrl}::text,
        FALSE,
        FALSE,
        TRUE,
        'low'::risk_level,
        85,
        'active'::source_status,
        'Automatically configured from product onboarding.',
        NOW(),
        NOW()
      )
      ON CONFLICT (source_key)
      DO UPDATE SET
        name = EXCLUDED.name,
        provider = EXCLUDED.provider,
        base_url = EXCLUDED.base_url,
        country_url_pattern = EXCLUDED.country_url_pattern,
        reliability_score = EXCLUDED.reliability_score,
        status = 'active'::source_status,
        updated_at = NOW()
      RETURNING id
    ),
    configured_jobs AS (
      SELECT job.id
      FROM collector_jobs job
      JOIN products product ON product.id = job.product_id
      LEFT JOIN price_sources source ON source.id = job.source_id
      WHERE job.product_id = ${productId}::uuid
        AND ${appStoreJobSql()}
        AND job.status <> 'archived'
        AND (job.source_id IS NULL OR source.source_key = 'apple-app-store'
          OR job.source_id = (SELECT id FROM upserted_source))
    ),
    updated_jobs AS (
      UPDATE collector_jobs job SET
        source_id = COALESCE(job.source_id, (SELECT id FROM upserted_source)),
        job_config = job.job_config || jsonb_build_object('url', ${appStoreUrl}::text, 'app_store_id', ${appStoreId}::text),
        updated_at = NOW()
      FROM configured_jobs
      WHERE job.id = configured_jobs.id
      RETURNING job.id
    ),
    upserted_job AS (
      INSERT INTO collector_jobs (
        id,
        source_id,
        product_id,
        job_type,
        schedule,
        status,
        next_run_at,
        job_config,
        priority,
        created_at,
        updated_at
      )
      SELECT
        gen_random_uuid(),
        id,
        ${productId}::uuid,
        ${jobType},
        'daily',
        'active',
        NOW(),
        jsonb_build_object(
          'created_from', 'product_onboarding',
          'source_kind', 'app-store',
          'product_id', ${productId}::uuid,
          'url', ${appStoreUrl}::text,
          'app_store_id', ${appStoreId}::text,
          'collector_kind', 'app_store'
        ),
        100,
        NOW(),
        NOW()
      FROM upserted_source
      WHERE NOT EXISTS (SELECT 1 FROM configured_jobs)
      RETURNING id
    )
    SELECT id::text AS source_id FROM upserted_source
  `;
}

export async function createProductAction(formData: FormData) {
  let discovered: {
    appStoreApp: Awaited<ReturnType<typeof findAppStoreApp>>;
    officialUrl: string | null;
    candidateLogo: string | null;
  } = {
    appStoreApp: null,
    officialUrl: null,
    candidateLogo: null,
  };

  const result = await executeAdminCommand({
    name: "product.create",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const name = cleanText(fd.get("name"));
      const slug = normalizeSlug(cleanText(fd.get("slug")));
      if (!name || !slug) {
        throw new AdminCommandInputError("请填写名称和网址标识，输入仍保留。");
      }
      if (slug === paidApp.slug) {
        throw new AdminCommandInputError("请通过受控流程为 Shadowrocket 建立无任务草稿。");
      }
      return {
        name,
        slug,
        category: parseCategory(fd.get("category")),
        status: parseStatus(fd.get("status")),
        provider: cleanOptionalText(fd.get("provider")),
        logoUrl: cleanOptionalText(fd.get("logoUrl")),
        officialUrl: cleanOptionalText(fd.get("officialUrl")),
        description: cleanOptionalText(fd.get("description")),
        featured: fd.get("featured") === "on",
        sortOrder: parseSortOrder(fd.get("sortOrder")),
        returnTo: safeAdminReturnTo(fd.get("returnTo"), "/admin/products"),
      };
    },
    preflight: async ({ input, db }) => {
      if (await db.product.findUnique({ where: { slug: input.slug } })) {
        throw new AdminCommandInputError("网址标识已存在，请更换后保存。");
      }
      // Network discovery is optional and stays outside the database transaction.
      const appStoreApp = await findAppStoreApp(input.name).catch(() => null);
      const officialUrl = input.officialUrl || appStoreApp?.sellerUrl || null;
      const candidateLogo =
        input.logoUrl ||
        (await fetchOfficialSiteIcon(officialUrl).catch(() => null)) ||
        appStoreApp?.artworkUrl ||
        null;
      discovered = { appStoreApp, officialUrl, candidateLogo };
    },
    execute: async ({ admin, input, tx }) => {
      const product = await tx.product.create({
        data: {
          name: input.name,
          slug: input.slug,
          category: input.category,
          status: input.status,
          provider: input.provider,
          logoUrl: input.logoUrl,
          officialUrl: discovered.officialUrl,
          description: input.description,
          featured: input.featured,
          sortOrder: input.sortOrder,
        },
      });
      if (discovered.appStoreApp) {
        const rows = await configureAppStoreSourceForProduct(
          {
            productId: product.id,
            productName: product.name,
            productCategory: product.category,
            provider: product.provider,
            appStoreUrl: discovered.appStoreApp.appStoreUrl,
            appStoreId: discovered.appStoreApp.appStoreId,
          },
          tx,
        );
        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "auto_configure",
            targetType: "product_app_store_source",
            targetId: rows[0]?.source_id || product.id,
            newValue: {
              productId: product.id,
              appStoreId: discovered.appStoreApp.appStoreId,
              appStoreUrl: discovered.appStoreApp.appStoreUrl,
              logoUsage: "diagnostic-only-not-public",
            },
            note: "Automatically configured App Store source from product onboarding.",
          },
        });
      }
      return {
        product,
        returnTo: input.returnTo,
        appStoreFound: Boolean(discovered.appStoreApp),
      };
    },
    audit: ({ data }) => ({
      action: "create",
      targetType: "product",
      targetId: data.product.id,
      newValue: {
        id: data.product.id,
        name: data.product.name,
        slug: data.product.slug,
        category: data.product.category,
        status: data.product.status,
      },
      note: "Created product from GeoSub Admin.",
    }),
    invalidate: ["catalog"],
    afterCommit: async ({ data }) => {
      if (discovered.candidateLogo) {
        await cacheRemoteProductLogo({
          productSlug: data.product.slug,
          sourceUrl: discovered.candidateLogo,
        }).catch(() => null);
      }
      invalidatePublicPricing(data.product.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  return {
    redirectTo: `/admin/products/${result.data.product.id}/edit?created=1&appStoreAuto=${
      result.data.appStoreFound ? "found" : "not-found"
    }&returnTo=${encodeURIComponent(result.data.returnTo)}`,
  };
}

export async function updateProductAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "product.update",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const id = cleanText(fd.get("id"));
      const name = cleanText(fd.get("name"));
      const slug = normalizeSlug(cleanText(fd.get("slug")));
      if (!id || !name || !slug) {
        throw new AdminCommandInputError("请填写名称和网址标识。输入仍保留。");
      }
      return {
        id,
        name,
        slug,
        category: parseCategory(fd.get("category")),
        status: parseStatus(fd.get("status")),
        provider: cleanOptionalText(fd.get("provider")),
        logoUrl: cleanOptionalText(fd.get("logoUrl")),
        description: cleanOptionalText(fd.get("description")),
        officialUrl: cleanOptionalText(fd.get("officialUrl")),
        featured: fd.get("featured") === "on",
        sortOrder: parseSortOrder(fd.get("sortOrder")),
        recordVersion: fd.get("recordVersion"),
        returnTo: safeAdminReturnTo(fd.get("returnTo"), "/admin/products"),
      };
    },
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${input.id}::uuid FOR UPDATE`;
      const current = await tx.product.findUnique({
        where: { id: input.id },
      });

      if (!current) {
        throw new AdminSaveConflict("产品已不存在，请保留输入并返回列表核对。");
      }

      assertAdminVersion(current, input.recordVersion);
      if (current.slug === paidApp.slug || input.slug === paidApp.slug) {
        throw new AdminSaveConflict("Shadowrocket 的身份和上下架状态由受控流程维护。");
      }

      const slugOwner = await tx.product.findUnique({
        where: { slug: input.slug },
      });

      if (slugOwner && slugOwner.id !== input.id) {
        throw new AdminSaveConflict("网址标识已存在，请更换后保存。");
      }

      const updated = await tx.product.update({
        where: { id: input.id },
        data: {
          name: input.name,
          slug: input.slug,
          category: input.category,
          provider: input.provider,
          logoUrl: input.logoUrl,
          description: input.description,
          officialUrl: input.officialUrl,
          status: input.status,
          featured: input.featured,
          sortOrder: input.sortOrder,
        },
      });

      return { current, updated, returnTo: input.returnTo };
    },
    audit: ({ data }) => ({
      action: "update",
      targetType: "product",
      targetId: data.updated.id,
      oldValue: {
        id: data.current.id,
        name: data.current.name,
        slug: data.current.slug,
        category: data.current.category,
        status: data.current.status,
        featured: data.current.featured,
        sortOrder: data.current.sortOrder,
      },
      newValue: {
        id: data.updated.id,
        name: data.updated.name,
        slug: data.updated.slug,
        category: data.updated.category,
        status: data.updated.status,
        featured: data.updated.featured,
        sortOrder: data.updated.sortOrder,
      },
      note: "Updated product from GeoSub Admin.",
    }),
    invalidate: ["catalog"],
    afterCommit: async ({ data }) => {
      if (data.updated.logoUrl) {
        await cacheRemoteProductLogo({
          productSlug: data.updated.slug,
          sourceUrl: data.updated.logoUrl,
        }).catch(() => null);
      }
      invalidatePublicPricing(data.current.slug);
      if (data.updated.slug !== data.current.slug) {
        invalidatePublicPricing(data.updated.slug);
      }
    },
  });

  if (!result.ok) return { error: result.message };
  return {
    recordVersion: adminRecordVersion(result.data.updated),
    message: "产品已保存。",
    redirectTo: result.data.returnTo,
  };
}

function extractAppStoreId(value: string | null) {
  if (!value) return null;

  const match = value.match(/id(\d{6,})/i) || value.match(/^\d{6,}$/);
  return match ? match[1] : null;
}

export async function saveProductAppStoreSourceAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "product.save_app_store_source",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const productId = cleanText(fd.get("productId"));
      const appStoreUrl = cleanOptionalText(fd.get("appStoreUrl"));
      const appStoreId =
        cleanOptionalText(fd.get("appStoreId")) || extractAppStoreId(appStoreUrl);

      if (!productId) {
        throw new AdminCommandInputError("缺少产品信息，请重新打开页面。");
      }
      if (!appStoreUrl || !appStoreId) {
        throw new AdminCommandInputError(
          "请填写有效的 App Store 地址和 App ID，输入仍保留。",
        );
      }
      return {
        productId,
        appStoreUrl,
        appStoreId,
        recordVersion: fd.get("recordVersion"),
      };
    },
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${input.productId}::uuid FOR UPDATE`;
      const product = await tx.product.findUnique({
        where: { id: input.productId },
      });

      if (!product) {
        throw new AdminSaveConflict("产品已不存在，请重新核对。");
      }

      assertAdminVersion(product, input.recordVersion);
      if (product.slug === paidApp.slug) {
        throw new AdminSaveConflict("Shadowrocket 买断价不使用内购采集任务。");
      }
      const rows = await configureAppStoreSourceForProduct(
        {
          productId: product.id,
          productName: product.name,
          productCategory: product.category,
          provider: product.provider,
          appStoreUrl: input.appStoreUrl,
          appStoreId: input.appStoreId,
        },
        tx,
      );

      await tx.product.update({
        where: { id: input.productId },
        data: { updatedAt: new Date() },
      });
      return {
        product,
        sourceId: rows[0]?.source_id || product.id,
      };
    },
    audit: ({ input, data }) => ({
      action: "upsert",
      targetType: "product_app_store_source",
      targetId: data.sourceId,
      newValue: {
        productId: data.product.id,
        appStoreUrl: input.appStoreUrl,
        appStoreId: input.appStoreId,
      },
      note: "Configured App Store source and collector job from product edit page.",
    }),
    invalidate: ["catalog", "pricing"],
  });

  if (!result.ok) return { error: result.message };
  redirect(`/admin/products/${result.data.product.id}/edit?sourceSaved=1`);
}

export async function syncProductOfficialLogoAction(formData: FormData) {
  let prepared: {
    productId: string;
    oldLogoUrl: string | null;
    productOfficialUrl: string | null;
    officialUrl: string | null;
    selectedLogoUrl: string;
    logoSource: string;
    officialSiteLogo: string | null;
    appStoreId: string | null;
    appStoreLogo: Awaited<ReturnType<typeof lookupAppStoreArtwork>>;
    cachedFileName: string;
    cachedChecksum: string;
  } | null = null;

  const result = await executeAdminCommand({
    name: "product.sync_official_logo",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const productId = cleanText(fd.get("productId"));
      if (!productId) {
        throw new AdminCommandInputError("缺少产品信息，请重新打开页面。");
      }
      return {
        productId,
        formAppStoreId: cleanOptionalText(fd.get("appStoreId")),
        recordVersion: fd.get("recordVersion"),
      };
    },
    preflight: async ({ input, db }) => {
      const product = await db.product.findUnique({
        where: { id: input.productId },
      });

      if (!product) {
        throw new AdminCommandInputError("产品已不存在，请重新核对。");
      }

      if (adminRecordVersion(product) !== String(input.recordVersion || "")) {
        throw new AdminSaveConflict("产品已被修改，请重新打开页面核对。");
      }

      const appStoreRows = await db.$queryRaw<
        Array<{
          app_store_id: string | null;
          app_store_url: string | null;
        }>
      >`
        SELECT
          job.job_config ->> 'app_store_id' AS app_store_id,
          COALESCE(NULLIF(job.job_config ->> 'url', ''), source.base_url) AS app_store_url
        FROM collector_jobs job
        JOIN products product ON product.id = job.product_id
        LEFT JOIN price_sources source ON source.id = job.source_id
        WHERE job.product_id = ${product.id}::uuid
          AND ${appStoreJobSql()}
          AND job.status <> 'archived'
        ORDER BY job.updated_at DESC, job.created_at DESC
        LIMIT 1
      `;
      const storedAppStoreId =
        appStoreRows[0]?.app_store_id ||
        extractAppStoreId(appStoreRows[0]?.app_store_url || null);
      const appStoreId = input.formAppStoreId || storedAppStoreId;
      const appStoreLogo = appStoreId
        ? await lookupAppStoreArtwork(appStoreId).catch(() => null)
        : null;
      const officialUrl = product.officialUrl || appStoreLogo?.sellerUrl || null;
      const officialSiteLogo = await fetchOfficialSiteIcon(officialUrl).catch(
        () => null,
      );
      const selectedLogoUrl = officialSiteLogo || appStoreLogo?.logoUrl || null;
      const logoSource = officialSiteLogo
        ? "official-site-diagnostic"
        : "app-store-restricted-diagnostic";

      if (!selectedLogoUrl) {
        throw new AdminCommandInputError(
          "未找到可核验的候选图标，未更改产品资料。",
        );
      }

      const cachedOfficialSiteLogo = await cacheRemoteProductLogo({
        productSlug: product.slug,
        sourceUrl: selectedLogoUrl,
      }).catch(() => null);

      if (!cachedOfficialSiteLogo) {
        throw new AdminCommandInputError("候选图标下载失败，请稍后重试。");
      }

      prepared = {
        productId: product.id,
        oldLogoUrl: product.logoUrl,
        productOfficialUrl: product.officialUrl,
        officialUrl,
        selectedLogoUrl,
        logoSource,
        officialSiteLogo,
        appStoreId,
        appStoreLogo,
        cachedFileName: cachedOfficialSiteLogo.fileName,
        cachedChecksum: cachedOfficialSiteLogo.checksum,
      };
    },
    execute: async ({ input, tx }) => {
      const ctx = prepared!;
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${input.productId}::uuid FOR UPDATE`;
      const current = await tx.product.findUnique({
        where: { id: input.productId },
      });
      assertAdminVersion(current, input.recordVersion);
      if (!ctx.productOfficialUrl && ctx.officialUrl) {
        await tx.product.update({
          where: { id: ctx.productId },
          data: { officialUrl: ctx.officialUrl },
        });
      }
      return ctx;
    },
    audit: ({ data }) => ({
      action: "sync",
      targetType: "product_logo",
      targetId: data.productId,
      oldValue: {
        logoUrl: data.oldLogoUrl,
      },
      newValue: {
        logoCandidateUrl: data.selectedLogoUrl,
        logoSource: data.logoSource,
        logoUsage: "diagnostic-only-not-public",
        cachedFileName: data.cachedFileName,
        cachedChecksum: data.cachedChecksum,
        appStoreId: data.appStoreId,
        officialUrl: data.officialUrl,
        appName: data.appStoreLogo?.appName || null,
        sellerName: data.appStoreLogo?.sellerName || null,
      },
      note: data.officialSiteLogo
        ? "Cached a high-confidence official website icon for rights review; it was not published."
        : "Cached App Store artwork as restricted diagnostic evidence; it was not published.",
    }),
    invalidate: ["catalog"],
  });

  if (!result.ok) return { error: result.message };
  redirect(`/admin/products/${result.data.productId}/edit?logoSynced=diagnostic`);
}

export async function saveProductSeoAction(formData: FormData) {
  const result = await executeAdminCommand({
    name: "product.save_seo",
    capability: "manage",
    input: formData,
    parseInput: (raw) => {
      const fd = raw as FormData;
      const productId = cleanText(fd.get("productId"));
      const title = cleanText(fd.get("title"));
      if (!productId || !title) {
        throw new AdminCommandInputError("请填写 SEO 标题。输入仍保留。");
      }
      return {
        productId,
        title,
        description: cleanOptionalText(fd.get("description")),
        h1: cleanOptionalText(fd.get("h1")),
        canonicalUrl: cleanOptionalText(fd.get("canonicalUrl")),
        schemaType: parseStructuredDataType(fd.get("schemaType")),
        status: parseStatus(fd.get("status")),
        recordVersion: String(fd.get("recordVersion") || ""),
      };
    },
    execute: async ({ input, tx }) => {
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${input.productId}::uuid FOR UPDATE`;
      const product = await tx.product.findUnique({
        where: { id: input.productId },
      });

      if (!product) {
        throw new AdminSaveConflict("产品已不存在，请保留输入后返回列表核对。");
      }

      if (product.slug === paidApp.slug) {
        throw new AdminSaveConflict("请通过受控流程同步变更 Shadowrocket 的中英文 SEO。");
      }
      const existing = await tx.seoMeta.findFirst({
        where: {
          productId: input.productId,
          planId: null,
          articleId: null,
          categoryId: null,
          locale: "ZH",
        },
      });

      if (input.recordVersion !== adminRecordVersion(existing)) {
        throw new AdminSaveConflict(
          "SEO 信息已被修改，本次输入仍保留，请在新标签页核对最新版本。",
        );
      }

      const data = {
        productId: input.productId,
        planId: null,
        articleId: null,
        categoryId: null,
        locale: "ZH" as const,
        title: input.title,
        description: input.description,
        h1: input.h1,
        canonicalUrl: input.canonicalUrl,
        schemaType: input.schemaType,
        status: input.status,
      };

      const seo = existing
        ? await tx.seoMeta.update({
            where: { id: existing.id },
            data,
          })
        : await tx.seoMeta.create({
            data,
          });

      return { product, seo, existed: Boolean(existing) };
    },
    audit: ({ input, data }) => ({
      action: data.existed ? "update" : "create",
      targetType: "product_seo",
      targetId: data.seo.id,
      newValue: {
        productId: input.productId,
        title: data.seo.title,
        status: data.seo.status,
      },
      note: "Saved product SEO metadata from product edit page.",
    }),
    invalidate: ["catalog", "seo"],
    afterCommit: ({ data }) => {
      invalidatePublicPricing(data.product.slug);
    },
  });

  if (!result.ok) return { error: result.message };
  return { recordVersion: adminRecordVersion(result.data.seo) };
}
