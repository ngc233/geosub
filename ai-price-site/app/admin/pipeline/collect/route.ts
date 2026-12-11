import { safeAdminReturnTo } from "@/lib/admin-workflow-context";
import {
  adminRouteJson,
  adminRouteRedirect,
  guardAdminRoute,
  logAdminRouteError,
  requestWantsJson,
} from "../../../../lib/admin-route-guard";
import { buildCollectionRedirectPath } from "../../review/collection-status";
import {
  queueAndRunAppStoreCollection,
  queueBatchAppStoreCollections,
} from "../../review/collection-runner";
import { normalizeBatchProductSlugs } from "../batch-collection";

export async function POST(request: Request) {
  const guard = await guardAdminRoute(request, {
    capability: "manage",
    verifyOrigin: true,
    forbiddenMessage: "当前账号没有采集权限。",
    routeName: "/admin/pipeline/collect",
  });
  if (!guard.ok) return guard.response;

  const formData = await request.formData();
  const wantsJson = requestWantsJson(request);
  const singleProductSlug = String(formData.get("productSlug") ?? "").trim();

  // Single-product dispatch (canonical control-plane entry; /admin/review/collect stays as legacy alias)
  if (singleProductSlug || (formData.has("productSlug") && !formData.has("productSlugs"))) {
    let redirectPath: string;
    let ok = true;
    let queuedCount = 0;
    let runStatus = "failed";
    let requestId: string | undefined;

    try {
      const result = await queueAndRunAppStoreCollection(singleProductSlug);
      queuedCount = result.queuedCount;
      runStatus = result.runStatus;
      ok = runStatus !== "failed";
      redirectPath = buildCollectionRedirectPath(result, singleProductSlug);
    } catch (error) {
      ok = false;
      requestId = logAdminRouteError("/admin/pipeline/collect", error, {
        actorId: guard.admin.id,
        target: singleProductSlug || null,
      });
      redirectPath = buildCollectionRedirectPath(
        {
          queuedCount: 0,
          runStatus: "failed",
        },
        singleProductSlug,
      );
    }

    if (formData.get("returnTo")) {
      const url = new URL(redirectPath, "http://admin.local");
      url.searchParams.set(
        "returnTo",
        safeAdminReturnTo(formData.get("returnTo"), "/admin/pipeline"),
      );
      redirectPath = url.pathname + url.search + url.hash;
    }

    if (wantsJson) {
      return adminRouteJson(
        {
          ok,
          redirectPath,
          queuedCount,
          runStatus,
          ...(requestId ? { requestId } : {}),
        },
        { status: ok ? 200 : 500 },
      );
    }

    return adminRouteRedirect(redirectPath, 303);
  }

  // Batch product dispatch
  const productSlugs = normalizeBatchProductSlugs(formData.getAll("productSlugs"));

  if (productSlugs.length === 0) {
    const payload = {
      ok: false,
      message: "请至少选择一个产品。",
      redirectPath: "/admin/pipeline?batchError=empty",
    };

    return wantsJson
      ? adminRouteJson(payload, { status: 400 })
      : adminRouteRedirect(payload.redirectPath, 303);
  }

  try {
    const result = await queueBatchAppStoreCollections(productSlugs);
    const params = new URLSearchParams({
      batchRequested: String(result.requestedCount),
      batchQueued: String(result.queuedCount),
      batchStarted: String(result.startedCount),
      batchProtected: String(result.protectedCount),
      batchSkipped: String(result.skippedCount),
      batchStartFailed: String(result.failedToStartCount),
    });
    const redirectPath = `/admin/pipeline?${params.toString()}`;
    const ok = result.failedToStartCount === 0 || result.queuedCount > 0;
    const payload = { ok, result, redirectPath };

    return wantsJson
      ? adminRouteJson(payload, { status: ok ? 200 : 500 })
      : adminRouteRedirect(redirectPath, 303);
  } catch (error) {
    const requestId = logAdminRouteError("/admin/pipeline/collect", error, {
      actorId: guard.admin.id,
      target: productSlugs.slice(0, 10).join(","),
    });
    const payload = {
      ok: false,
      message: "批量采集任务未能加入队列，请查看系统状态后重试。",
      redirectPath: "/admin/pipeline?batchError=failed",
      requestId,
    };

    return wantsJson
      ? adminRouteJson(payload, { status: 500 })
      : adminRouteRedirect(payload.redirectPath, 303);
  }
}
