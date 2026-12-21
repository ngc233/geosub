import Image from "next/image";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { AdminLinkButton } from "@/components/admin/AdminButton";
import { AdminCard, AdminPageHeader } from "@/components/admin/AdminCard";
import { evaluateArticleContentQuality } from "@/lib/article-content-quality";
import { articleStatusLabels, renderArticleMarkdown } from "@/lib/articles";
import { sanitizeArticleHtml } from "@/lib/content-safety";
import { adminPrisma as prisma } from "@/lib/prisma";

export default async function ArticlePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      category: true,
      relations: {
        where: { status: "PUBLISHED" },
        select: { relationType: true },
      },
    },
  });

  if (!article || article.deletedAt) {
    notFound();
  }

  const localePath = article.locale === "EN" ? "en" : "zh";
  const publicPath = `/${localePath}/guides/${article.slug}`;
  const quality = evaluateArticleContentQuality({
    locale: article.locale === "EN" ? "EN" : "ZH",
    status: article.status,
    title: article.title,
    excerpt: article.excerpt,
    bodyMarkdown: article.bodyMarkdown,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
    seoKeywords: article.seoKeywords,
    canonicalUrl: article.canonicalUrl,
    noindex: article.noindex,
    relatedProductCount: article.relations.filter(
      (relation) => relation.relationType === "RELATED_PRODUCT",
    ).length,
    relatedArticleCount: article.relations.filter(
      (relation) => relation.relationType === "RELATED_ARTICLE",
    ).length,
  });
  const html = sanitizeArticleHtml(
    article.bodyHtml || renderArticleMarkdown(article.bodyMarkdown), true,
  );

  return (
    <div>
      <AdminPageHeader
        eyebrow="Articles"
        title="文章预览"
        description="这是后台预览，不会改变发布状态，也不会向搜索引擎提交页面。"
        action={
          <div className="flex flex-wrap gap-2">
            <AdminLinkButton href={`/admin/articles/${article.id}/edit`} variant="secondary">
              <ArrowLeft size={16} />
              返回编辑
            </AdminLinkButton>
            {article.status === "PUBLISHED" ? (
              <AdminLinkButton href={publicPath}>
                <ExternalLink size={16} />
                打开正式页面
              </AdminLinkButton>
            ) : null}
          </div>
        }
      />

      <div className="mb-6 grid gap-3 md:grid-cols-[1fr_1fr_1fr_2fr]">
        <AdminCard className="p-4">
          <div className="text-xs font-semibold text-admin-text-faint">发布状态</div>
          <div className="mt-2 text-sm font-semibold text-admin-text dark:text-admin-text">
            {articleStatusLabels[article.status]}
          </div>
        </AdminCard>
        <AdminCard className="p-4">
          <div className="text-xs font-semibold text-admin-text-faint">内容质量</div>
          <div className="mt-2 text-sm font-semibold text-admin-text dark:text-admin-text">
            {quality.score}/100 · {quality.statusLabel}
          </div>
        </AdminCard>
        <AdminCard className="p-4">
          <div className="text-xs font-semibold text-admin-text-faint">搜索收录</div>
          <div className="mt-2 text-sm font-semibold text-admin-text dark:text-admin-text">
            {article.noindex ? "暂不收录" : "允许收录"}
          </div>
        </AdminCard>
        <AdminCard className="p-4">
          <div className="text-xs font-semibold text-admin-text-faint">下一步</div>
          <div className="mt-2 text-sm font-semibold text-admin-text dark:text-admin-text">{quality.nextAction}</div>
        </AdminCard>
      </div>

      <article className="mx-auto max-w-4xl rounded-admin-card border border-admin-border bg-[#faf8f2] dark:bg-admin-surface p-5 shadow-sm sm:p-8 dark:border-admin-border-strong">
        <header className="border-b border-admin-border pb-7 dark:border-admin-border-strong">
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-admin-text-muted dark:text-admin-text-muted">
            <span>{article.locale === "EN" ? "English" : "简体中文"}</span>
            <span>·</span>
            <span>{article.category?.name || "未分类"}</span>
            <span>·</span>
            <span>{publicPath}</span>
          </div>
          <h1 className="mt-4 font-semibold text-admin-text dark:text-admin-text text-xl sm:text-2xl">{article.title}</h1>
          {article.subtitle || article.excerpt ? (
            <p className="mt-4 text-base leading-7 text-admin-text-secondary dark:text-admin-text-secondary">
              {article.subtitle || article.excerpt}
            </p>
          ) : null}
        </header>
        {article.coverImageUrl?.startsWith("/media/articles/") && (
          <Image alt={article.title} width={1200} height={675} unoptimized className="mt-6 h-auto w-full"
            src={article.coverImageUrl.replace("/media/articles/", "/admin/articles/images/")} />
        )}

        <div
          className="article-body dark:[&_p]:text-admin-text-body! dark:[&_ul]:text-admin-text-body!
            dark:[&_h2]:text-admin-text! dark:[&_h3]:text-admin-text! dark:[&_h4]:text-admin-text!
            dark:[&_strong]:text-admin-text! dark:[&_a]:text-admin-accent! dark:[&_code]:bg-admin-chip!
            dark:[&_code]:text-admin-text! mt-7 rounded-admin-card border border-admin-border
            bg-admin-surface p-5 text-admin-text-body sm:p-8 dark:border-admin-border-strong
            dark:bg-admin-surface dark:text-admin-text-body"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </article>
    </div>
  );
}
