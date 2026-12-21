import { guardAdminRoute, adminRouteJson } from "@/lib/admin-route-guard";
import { executeAdminCommand } from "@/lib/admin-command";
import {
  prepareArticleImage, ImageInputError, writeArticleImage, discardArticleImage,
} from "@/lib/article-images";

export async function POST(request: Request) {
  const guard = await guardAdminRoute(request, {
    capability: "manage", verifyOrigin: true, forceJson: true, routeName: "/admin/articles/images",
  });
  if (!guard.ok) return guard.response;

  let pendingFile: string | undefined;
  try {
    const { asset, data } = await prepareArticleImage(request);
    const result = await executeAdminCommand({
      name: "article.image", capability: "manage", input: asset,
      preflight: async () => {
        await writeArticleImage(asset.fileName, data);
        pendingFile = asset.fileName;
      },
      execute: ({ admin, tx }) => tx.mediaAsset.create({
        data: { ...asset, uploadedById: admin.id },
        select: { publicUrl: true, altText: true, caption: true },
      }),
      audit: () => ({
        action: "create", targetType: "media_asset", targetId: asset.id,
        newValue: { mimeType: asset.mimeType, sizeBytes: asset.sizeBytes },
      }),
    });
    if (result.ok) {
      pendingFile = undefined;
      return adminRouteJson(result.data, { status: 201 });
    }
  } catch (error) {
    if (error instanceof ImageInputError) return adminRouteJson({ message: error.message }, { status: 400 });
  } finally {
    if (pendingFile) await discardArticleImage(pendingFile);
  }
  return adminRouteJson({ message: "图片保存失败，正文未改动。" }, { status: 500 });
}
