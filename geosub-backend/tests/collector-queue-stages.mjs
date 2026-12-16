import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  buildWorkerConfig, claimNextQueuedCollectorRun, executeClaimedCollectorRun, reconcileStaleRuns, runWorkerPollCycle,
} from "../scripts/collector-queue-worker.mjs";

export async function verifyCollectorQueueStages(db) {
  const config = buildWorkerConfig({ GEOSUB_COLLECTOR_WORKER_CONCURRENCY: "1", GEOSUB_COLLECTOR_WORKER_ID: "fixture-worker" });
  const activeRuns = new Map();
  async function seed(state, mode, age = "0 seconds", extra = {}) {
    const { rows } = await db.query(`
      WITH job AS (INSERT INTO collector_jobs (job_config)
        VALUES ('{"collector_kind":"app_store","app_store_id":"123"}') RETURNING id)
      INSERT INTO collector_job_runs(job_id,status,started_at,raw_payload)
      SELECT id,'running',NOW()-$1::interval,$2::jsonb FROM job
      RETURNING id, job_id
    `, [age, JSON.stringify({ state, dispatch_mode: mode, ...extra })]);
    return rows[0];
  }
  async function read(id) {
    return (await db.query(`SELECT r.status, r.raw_payload, j.error_count, j.next_run_at, r.error_message
      FROM collector_job_runs r JOIN collector_jobs j ON j.id=r.job_id WHERE r.id=$1`, [id])).rows[0];
  }
  await db.query("BEGIN");
  try {
    // The actual reconciler and worker SQL resolve these tables on the transaction-local search path.
    await db.query(`CREATE TEMP TABLE collector_jobs (LIKE public.collector_jobs INCLUDING ALL);
      CREATE TEMP TABLE collector_job_runs (LIKE public.collector_job_runs INCLUDING ALL);
      SET LOCAL search_path=pg_temp,public;`);
    const jobs = [];
    for (let i = 0; i < 4; i++) jobs.push(await seed("queued_from_admin", "queue", (4 - i) + " milliseconds"));

    const revalidate = async () => ({ ok: true });
    for (const [index, { id }] of jobs.entries()) {
      let finish;
      const release = new Promise(resolve => { finish = resolve; });
      const cycle = await runWorkerPollCycle({
        db, config, activeRuns, now: (index + 1) * 120_000,
        runProcess: async () => { await release; return { ok: true }; }, revalidate,
      });
      assert.deepEqual(cycle.started, [id]);
      assert.equal((await read(id)).raw_payload.state, "worker_claimed");
      // Rebase evidence timestamps against this transaction's fixed NOW() instead of sleeping two real minutes.
      await db.query(`UPDATE collector_job_runs SET raw_payload = raw_payload ||
        jsonb_build_object('state','started','runner_started_at',NOW()-INTERVAL '2 minutes')
        WHERE id=$1`, [id]);
      await db.query("UPDATE collector_job_runs SET started_at=started_at-INTERVAL '2 minutes' WHERE status='running'");
      const whileBusy = await runWorkerPollCycle({
        db, config, activeRuns, now: (index + 1) * 120_000 + 60_000, lastReconciledAt: cycle.lastReconciledAt,
        runProcess: async () => assert.fail("A second run cannot start while the first is active"), revalidate,
      });
      assert.deepEqual(whileBusy.started, []);
      for (const waiting of jobs.slice(index + 1)) {
        const row = await read(waiting.id);
        assert.deepEqual([row.status, row.raw_payload.state, row.error_count], ["running","queued_from_admin",0]);
      }
      assert.equal((await read(id)).status, "running");
      await db.query("UPDATE collector_job_runs SET status='succeeded' WHERE id=$1", [id]);
      finish();
      await Promise.all(activeRuns.values());
    }
    const completed = await db.query("SELECT status FROM collector_job_runs WHERE id=ANY($1::uuid[])", [jobs.map(job => job.id)]);
    assert.deepEqual(completed.rows.map(run => run.status), Array(4).fill("succeeded"));

    const busy = await seed("queued_from_admin","queue","4 days");
    const claimed = await claimNextQueuedCollectorRun(db, config.workerId);
    assert.equal(claimed.runId,busy.id);
    await reconcileStaleRuns(db);
    assert.equal((await read(busy.id)).status, "running", "a newly claimed old queue row receives a full startup window");
    await executeClaimedCollectorRun({ db, run: claimed, config, revalidate: () => assert.fail("lock contention must not revalidate"),
      runProcess: async () => ({ ok:false, state:"lock_busy" }) });
    let row = await read(busy.id);
    assert.deepEqual([row.status, row.raw_payload.state, row.error_count, row.next_run_at],
      ["running","queued_from_admin",0,null]);
    assert.equal(await claimNextQueuedCollectorRun(db,config.workerId), null, "lock backoff prevents a tight reclaim loop");
    await db.query(`UPDATE collector_job_runs SET raw_payload=raw_payload ||
      jsonb_build_object('lock_retry_after',NOW()-INTERVAL '1 second') WHERE id=$1`, [busy.id]);
    assert.equal((await claimNextQueuedCollectorRun(db,config.workerId)).runId,busy.id);
    await db.query(`UPDATE collector_job_runs SET raw_payload=raw_payload ||
      jsonb_build_object('worker_claimed_at',NOW()-INTERVAL '4 minutes') WHERE id=$1`, [busy.id]);
    await reconcileStaleRuns(db);
    row = await read(busy.id);
    assert.deepEqual([row.status,row.error_count,row.raw_payload.timeout_minutes], ["failed",1,3]);
    assert.match(row.error_message, /did not start/);

    // Leave a rejected writeback unattended for a full event-loop turn, just
    // like the daemon. A lost acknowledgement must never replay the runner.
    await db.query("CREATE TEMP TABLE price_observations (LIKE public.price_observations INCLUDING DEFAULTS)");
    for (const state of ["lock_busy", "process_failed"]) {
      const original = await seed("queued_from_admin", "queue");
      const attempts = [];
      const logs = [];
      const unhandled = [];
      const onRejection = () => unhandled.push(true);
      const stderr = console.error;
      const faulty = {
        async query(sql, params) {
          if (params?.[0] === original.id && sql.includes("UPDATE collector_job_runs")) {
            attempts.push(sql.includes("lock_retry_after") ? "requeue" : "mark_failed");
            throw new Error("private database diagnostics");
          }
          return db.query(sql, params);
        },
      };
      process.on("unhandledRejection", onRejection);
      console.error = entry => logs.push(entry);
      try {
        const cycle = await runWorkerPollCycle({
          db: faulty, config, activeRuns, revalidate,
          runProcess: async () => ({ ok: false, state }),
        });
        assert.deepEqual(cycle.started, [original.id]);
        await new Promise(resolve => setImmediate(resolve));
      } finally {
        process.off("unhandledRejection", onRejection);
        console.error = stderr;
      }
      assert.deepEqual(unhandled, []);
      assert.equal(activeRuns.size, 0);
      assert.equal((await read(original.id)).raw_payload.state, "worker_claimed");
      const operation = state === "lock_busy" ? "requeue" : "mark_failed";
      assert.deepEqual(attempts, [operation]);
      assert.deepEqual(logs.map(entry => JSON.parse(entry)), [{
        event: "collector_worker_writeback_failed", workerId: config.workerId,
        runId: original.id, jobId: original.job_id, operation,
      }]);

      const next = await seed("queued_from_admin", "queue");
      const resumed = await runWorkerPollCycle({
        db, config, activeRuns, revalidate,
        runProcess: async ({ runId, jobId }) => {
          await db.query("INSERT INTO price_observations(product_id,raw_price) VALUES ($1,19.99)", [jobId]);
          await db.query("UPDATE collector_job_runs SET status='succeeded' WHERE id=$1", [runId]);
          return { ok: true };
        },
      });
      assert.deepEqual(resumed.started, [next.id]);
      await Promise.all(activeRuns.values());
      assert.equal((await read(next.id)).status, "succeeded");
      await db.query(`UPDATE collector_job_runs SET raw_payload = raw_payload ||
        jsonb_build_object('worker_claimed_at',NOW()-INTERVAL '4 minutes') WHERE id=$1`, [original.id]);
      await reconcileStaleRuns(db);
      await reconcileStaleRuns(db);
      const recovered = await read(original.id);
      assert.deepEqual([recovered.status, recovered.error_count, recovered.raw_payload.timeout_minutes], ["failed", 1, 3]);
      assert.equal(await claimNextQueuedCollectorRun(db, config.workerId), null);
      const writes = await db.query("SELECT product_id FROM price_observations WHERE product_id=ANY($1::uuid[])",
        [[original.job_id, next.job_id]]);
      assert.deepEqual(writes.rows, [{ product_id: next.job_id }]);
      console.log(`PASS ${operation}: unhandled=0 active=0 next=succeeded stale=failed errors=1 writes=0+1`);
    }

    const clock = (await db.query(`SELECT (NOW()-INTERVAL '21 minutes')::text AS old,
      (NOW()-INTERVAL '1 minute')::text AS fresh`)).rows[0];
    const running = await seed("started","queue","9 hours",{ runner_started_at:clock.fresh });
    const reviewing = await seed("collected_waiting_review","queue","9 hours",{ runner_started_at:clock.old });
    const spawn = await seed("queued_from_admin","spawn","4 minutes");
    const legacy = await seed("queued_from_admin",undefined,"4 minutes");
    const spawned = await seed("spawned","spawn","21 minutes");
    const corrupt = await seed("worker_claimed","queue","4 minutes",{ worker_claimed_at:"malformed" });
    // A queue worker must not race a spawn-mode process or steal a historical spawn row.
    assert.equal(await claimNextQueuedCollectorRun(db,config.workerId), null);
    await reconcileStaleRuns(db);
    assert.equal((await read(running.id)).status,"running");
    for (const [run,minutes] of [[reviewing,20],[spawn,3],[legacy,3],[spawned,20],[corrupt,3]]) {
      row = await read(run.id);
      assert.deepEqual([row.status,row.raw_payload.timeout_minutes,row.error_count],["failed",minutes,1]);
    }
    await reconcileStaleRuns(db);
    assert.equal((await read(reviewing.id)).error_count,1,"reconciliation is idempotent");
    console.log("PASS queue stage clocks, four serial two-minute runs, lock backoff, stale claims, execution and legacy spawn recovery");
  } finally { await db.query("ROLLBACK"); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const url = new URL(process.env.GEOSUB_VERSION_UPGRADE_DATABASE_URL);
  assert(["localhost","127.0.0.1"].includes(url.hostname));
  assert(/^\/geosub_(price_version_test_[a-z0-9_]+_e2e|collector_test_[a-z0-9_]+)$/.test(url.pathname));
  const { Client } = createRequire(new URL("../../ai-price-site/package.json", import.meta.url))("pg");
  const db = new Client({ connectionString: url.href });
  await db.connect();
  try { await verifyCollectorQueueStages(db); } finally { await db.end(); }
}
