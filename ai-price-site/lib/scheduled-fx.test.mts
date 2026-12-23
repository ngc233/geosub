import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { validScheduledFxProof } from "./scheduled-fx-proof.ts";

const key = randomBytes(32).toString("hex");
test("scheduled FX proof is time-, purpose- and build-bound", () => {
  const now = Date.now();
  const sign = (prefix: string) => now + "." + createHmac("sha256", key).update(prefix + now).digest("hex");
  const proof = sign("scheduled-fx-v1:");
  assert.ok(validScheduledFxProof(proof, () => key, now));
  for (const time of [now - 30_001, now + 30_001]) assert.equal(validScheduledFxProof(proof, () => assert.fail("expired proof read the key"), time), false);
  assert.equal(validScheduledFxProof("bad", () => assert.fail("invalid proof read the key")), false);
  for (const bad of [null, "", proof + ".extra", sign("collector-publication-v1:")]) {
    assert.equal(validScheduledFxProof(bad, () => key, now), false);
  }
  assert.equal(validScheduledFxProof(proof, () => "0".repeat(64), now), false);
  assert.equal(validScheduledFxProof(proof, () => undefined, now), false);
});

test("only retry the loopback refresh, reject redirects and propagate refresh failure", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "scheduled-fx-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, ".next"));
  await writeFile(path.join(dir, ".next/prerender-manifest.json"), JSON.stringify({preview:{previewModeSigningKey:key}}));
  const script = path.resolve(import.meta.dirname, "../../geosub-backend/scripts/refresh-scheduled-fx.mjs");
  const calls: boolean[] = [];
  let redirect = false;
  const server = createServer((req, res) => {
    calls.push(req.method === "POST" && req.url === "/api/internal/revalidate/exchange-rates" &&
      validScheduledFxProof(String(req.headers["x-geosub-fx-proof"]), () => key));
    res.writeHead(redirect ? 307 : calls.length === 1 ? 503 : 204, { Location: "/unexpected" }).end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.close(); });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const health = "http://127.0.0.1:" + address.port + "/api/health";
  const run = (url: string) => promisify(execFile)(process.execPath, [script], {
    env: { NODE_ENV: "test", GEOSUB_FRONTEND_DIR: dir, GEOSUB_WEB_HEALTH_URL: url }, timeout: 15_000,
  });
  await run(health);
  assert.deepEqual(calls, [true, true]);
  await assert.rejects(run(health.replace("127.0.0.1", "localhost")));
  redirect = true;
  await assert.rejects(run(health), /cache refresh failed/);
  assert.deepEqual(calls, Array(5).fill(true));
});

test("both scheduled writers refresh after partial failure and preserve sync exit codes", {
  skip: process.platform === "win32",
}, async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "fx-task-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const runner = path.resolve(import.meta.dirname, "../../geosub-backend/deploy/linux-arm64/run-exchange-rate-sync.sh");
  await writeFile(path.join(dir, "pwsh"), '#!/bin/bash\necho legacy\nexit "$WRITE_STATUS"\n', { mode: 0o700 });
  await writeFile(path.join(dir, "node"), `#!/bin/bash
case "$1" in
  */check-exchange-rate-shadow-evidence.mjs) exit "$GATE_STATUS" ;;
  */sync-exchange-rates.mjs) echo node; exit "$WRITE_STATUS" ;;
  */refresh-scheduled-fx.mjs) echo refresh; exit "$REFRESH_STATUS" ;;
  *) exit 99 ;;
esac
`, { mode: 0o700 });
  for (const mode of ["legacy", "node"]) {
    for (const [write, refresh] of [[0, 0], [7, 0], [7, 8], [0, 8]]) {
      const status = write || refresh;
      const outcome = await promisify(execFile)("/bin/bash", [runner], {
        env: {
          NODE_ENV: "test", PATH: dir, GEOSUB_ENV_FILE: "/dev/null", GEOSUB_BACKEND_DIR: dir,
          GEOSUB_EXCHANGE_RATE_RUNTIME: mode, GATE_STATUS: "0",
          WRITE_STATUS: String(write), REFRESH_STATUS: String(refresh),
        },
      }).then(({ stdout }) => ({ code: 0, stdout }), error => ({ code: error.code, stdout: error.stdout }));
      assert.equal(outcome.code, status);
      assert.equal(outcome.stdout, mode + "\nrefresh\n");
    }
  }
});
