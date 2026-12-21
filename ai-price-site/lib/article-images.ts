import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { adminPrisma, prisma } from "./prisma";
import { publicArticleWhere, renderArticleMarkdown } from "./articles";
import { sanitizeArticleHtml } from "./content-safety";

const root = process.env.GEOSUB_ARTICLE_IMAGE_DIR ||
  (process.env.NODE_ENV === "production" ? "/var/lib/geosub/article-images" : "/tmp/geosub/article-images");
const maxBytes = 5 * 1024 * 1024;
const formats = new Map([["image/jpeg", "jpeg"], ["image/webp", "webp"], ["image/png", "png"]]);

export class ImageInputError extends Error {}

async function readImage(request: Request) {
  const length = request.headers.get("content-length");
  const size = length === null ? undefined : Number(length);
  if (!request.body || (size !== undefined && (!Number.isSafeInteger(size) || size < 1 || size > maxBytes))) {
    throw new ImageInputError("图片不能为空，最大 5 MB。");
  }
  const reader = request.body.getReader();
  const bytes = Buffer.alloc(size ?? maxBytes);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      throw new ImageInputError("图片大小不符或超过 5 MB。");
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  if (!offset || (size !== undefined && offset !== size)) throw new ImageInputError("图片传输不完整。");
  return bytes.subarray(0, offset);
}

function label(request: Request, key: string, limit: number) {
  const value = decodeURIComponent(request.headers.get(key) || "").trim();
  if (value.length > limit || /[\r\n]/.test(value)) throw new ImageInputError("请检查图片说明长度。");
  return value;
}

export async function prepareArticleImage(request: Request) {
  const format = formats.get(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "");
  if (!format) throw new ImageInputError("仅支持 JPG、PNG 和 WebP。");
  try {
    const altText = label(request, "X-Image-Alt", 180);
    const caption = label(request, "X-Image-Caption", 300);
    if (!altText) throw new ImageInputError("请填写图片替代文字。");
    const bytes = await readImage(request);
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" });
    const info = await image.metadata();
    if (info.format !== format || (info.pages ?? 1) !== 1) throw new ImageInputError("图片格式不符或包含动画。");
    // Sharp strips metadata on re-encode. Apply EXIF orientation before removing it.
    const data = await image.rotate().resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 }).toBuffer();
    const id = randomUUID();
    const fileName = id + ".webp";
    return {
      data,
      asset: {
        id, fileName, storagePath: fileName, altText, caption: caption || null,
        mimeType: "image/webp", sizeBytes: data.length, publicUrl: "/media/articles/" + fileName,
      },
    };
  } catch (error) {
    if (error instanceof ImageInputError) throw error;
    throw new ImageInputError("无法读取图片，请使用不超过 2500 万像素的静态图片。");
  }
}

// Uploads live outside the application bundle, including across release switches.
function mediaPath(file: string) {
  return join(/* turbopackIgnore: true */ root, file);
}

export async function writeArticleImage(file: string, data: Buffer) {
  await mkdir(root, { recursive: true, mode: 0o750 });
  const handle = await open(mediaPath(file), "wx", 0o640);
  try {
    await handle.writeFile(data).finally(() => handle.close());
  } catch (error) {
    await discardArticleImage(file);
    throw error;
  }
}

export async function discardArticleImage(file: string) {
  await unlink(mediaPath(file)).catch(() => undefined);
}

// Hints only skip repeated full-text searches. Each request still checks live
// publication state and the exact active body, even after edits from another process.
const hints = new Map<string, { id: string; digest: string }>();
const select = { id: true, coverImageUrl: true, ogImageUrl: true, bodyHtml: true, bodyMarkdown: true };
function bodyDigest(row: { bodyHtml: string | null; bodyMarkdown: string | null }) {
  return createHash("sha256").update(row.bodyHtml ? "html:" + row.bodyHtml : "md:" + row.bodyMarkdown).digest("hex");
}

async function isPublishedImage(url: string) {
  // Only locales with live CMS guide detail routes can expose media.
  const live = { ...publicArticleWhere(), locale: { in: ["ZH", "EN", "ES", "JA", "KO"] } } satisfies Prisma.ArticleWhereInput;
  const hint = hints.get(url);
  if (hint) {
    const row = await prisma.article.findFirst({ where: { ...live, id: hint.id }, select });
    if (row && bodyDigest(row) === hint.digest) return true;
    hints.delete(url);
  }
  const rows = await prisma.article.findMany({
    where: { AND: [live, { OR: [
      { coverImageUrl: url }, { ogImageUrl: url },
      { bodyMarkdown: { contains: url } }, { bodyHtml: { contains: url } },
    ] }] },
    select,
  });
  return rows.some(row => {
    if (row.coverImageUrl === url || row.ogImageUrl === url) return true;
    const sources = new Set<string>();
    sanitizeArticleHtml(row.bodyHtml || renderArticleMarkdown(row.bodyMarkdown), false, sources);
    const digest = bodyDigest(row);
    for (const src of sources) {
      if (!src.startsWith("/media/articles/") || src.length > 80) continue;
      if (hints.size >= 1024) hints.delete(hints.keys().next().value!);
      hints.set(src, { id: row.id, digest });
    }
    return sources.has(url);
  });
}

export async function articleImageResponse(file: string, preview: boolean) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  const missing = () => new Response(null, { status: 404, headers });
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.webp$/.test(file)) return missing();
  const db = preview ? adminPrisma : prisma;
  const url = "/media/articles/" + file;
  const asset = await db.mediaAsset.findUnique({
    where: { id: file.slice(0, -5) }, select: { publicUrl: true, storagePath: true },
  });
  if (!asset || asset.storagePath !== file || asset.publicUrl !== url) return missing();
  if (!preview && !(await isPublishedImage(url))) return missing();
  try {
    const bytes = await readFile(/* turbopackIgnore: true */ mediaPath(file));
    return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp" } });
  } catch {
    return missing();
  }
}
