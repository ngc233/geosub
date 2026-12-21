import { guardAdminRoute } from "@/lib/admin-route-guard";
import { articleImageResponse } from "@/lib/article-images";

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const guard = await guardAdminRoute(request, { capability: "read", forceJson: true });
  if (!guard.ok) return guard.response;
  return articleImageResponse((await params).file, true);
}
