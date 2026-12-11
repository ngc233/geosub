import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCollectionRedirectPath,
  getCollectionStatusMessage,
  getCollectionStatusTone,
  normalizeCollectionRunStatus,
} from "./collection-status.ts";

test("collection redirect stays relative and preserves product scope", () => {
  assert.equal(
    buildCollectionRedirectPath(
      {
        queuedCount: 2,
        runStatus: "queued",
      },
      " netflix ",
    ),
    "/admin/pipeline?tab=runs&collectionQueued=2&collectionRun=queued&collectionScope=netflix&q=netflix&product=netflix",
  );
});

test("collection redirect without product scope does not leak hostnames", () => {
  const path = buildCollectionRedirectPath({
    queuedCount: 0,
    runStatus: "none",
  });

  assert.equal(path, "/admin/pipeline?tab=runs&collectionQueued=0&collectionRun=none");
  assert.equal(path.includes("localhost"), false);
  assert.equal(path.startsWith("http"), false);
});

test("unknown collection status is normalized away", () => {
  assert.equal(normalizeCollectionRunStatus("queued"), "queued");
  assert.equal(normalizeCollectionRunStatus("unexpected"), null);
  assert.equal(normalizeCollectionRunStatus(null), null);
});

test("missing app store job gets a configuration message, not a freshness message", () => {
  const message = getCollectionStatusMessage({
    queuedCount: 0,
    collectionRun: "not_configured",
    collectionScope: "grok",
  });

  assert.match(message, /还没有可用的 App Store 采集任务/);
  assert.doesNotMatch(message, /12 小时内已经成功采集过/);
  assert.equal(getCollectionStatusTone("not_configured"), "warning");
});

test("queued collection links to progress before the worker starts", () => {
  const message = getCollectionStatusMessage({
    queuedCount: 1,
    collectionRun: "queued",
    collectionScope: "chatgpt",
  });

  assert.match(message, /已提交 1 个 chatgpt App Store 补采任务/);
  assert.match(message, /运行记录/);
  assert.doesNotMatch(message, /已唤起|已启动/);
  assert.match(message, /chatgpt/);
  assert.equal(getCollectionStatusTone("queued"), "success");
});

test("missing product is shown as an error", () => {
  const message = getCollectionStatusMessage({
    queuedCount: 0,
    collectionRun: "not_found",
    collectionScope: "unknown-product",
  });

  assert.match(message, /没有找到 unknown-product 对应的产品/);
  assert.equal(getCollectionStatusTone("not_found"), "error");
});

test("a failed dispatch reports its outcome without claiming the job is queued", () => {
  const message = getCollectionStatusMessage({ queuedCount: 0, collectionRun: "failed" });
  assert.match(message, /未能启动/);
  assert.doesNotMatch(message, /已排队/);
});
