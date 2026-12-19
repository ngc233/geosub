import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCommand } from "./shadowrocket-intake.mjs";

const batch = "SR-20261219-LOCALB";
const database = "geosub_collector_test_shadowrocket_b";
const actor = "00000000-0000-4000-8000-000000000001";
const argv = (action: string) => [action, "--target", "local", "--database", database, "--port", "55508",
  "--user", "op_test", "--batch", batch, "--actor", actor, "--reason", "unit test",
  "--confirm", ["local", database, "55508", action, batch].join("/")];

test("explicit action, target, batch, actor and confirmation required even with a configured environment", () => {
  const args = argv("init");
  assert.equal(parseCommand(args).database, database);
  assert.throws(() => parseCommand([]));
  for (let i = 1; i < args.length; i += 2) {
    assert.throws(() => parseCommand([...args.slice(0, i), ...args.slice(i + 2)]));
  }
  for (const [from, to] of [["init", "publish"], ["local", "production"], ["55508", "5432"],
    [batch, batch + "-OTHER"], [actor, "unknown"], [database, database.slice(0, -2)]]) {
    assert.throws(() => parseCommand(args.map(s => s === from ? to : s)));
  }
  assert.throws(() => parseCommand([...args, "--batch", batch]));
  assert.throws(() => parseCommand([...args, "--url", "postgresql://localhost"]));
});

test("no offline evidence input, no ambient stage or bulk review", () => {
  assert.throws(() => parseCommand(argv("stage")));
  assert.throws(() => parseCommand([...argv("stage"), "--archive", "relative"]));
  assert.throws(() => parseCommand([...argv("stage"), "--archive", "/tmp/captures", "--input", "preview"]));
  const digest = ["--digest", "a".repeat(64), "--approval-id", "APR-LOCAL-0123"];
  assert.throws(() => parseCommand(argv("publish")));
  assert.throws(() => parseCommand([...argv("approve-us"), ...digest]));
  assert.throws(() => parseCommand([...argv("approve-rest"), ...digest, "--ids", Array(39).fill(actor).join(",")]));
  assert.throws(() => parseCommand([...argv("publish"), ...digest, "--ids", actor]));
  assert.equal(parseCommand([...argv("approve-us"), ...digest, "--ids", actor]).observationIds.length, 1);
});

test("owner must supply a review number and exact per-step UUID sets on one login", () => {
  const ids = Array.from({ length: 40 }, (_, i) => actor.slice(0, -2) + String(i).padStart(2, "0"));
  for (const [step, list] of [["approve-us",ids.slice(0, 1)], ["approve-rest",ids.slice(1)],
    ["publish",ids], ["cancel",ids], ["hide",[]]] as const) {
    const args = [...argv(step), ...(list.length ? ["--digest","b".repeat(64),"--ids",list.join(",")] : [])];
    assert.throws(() => parseCommand(args), /invalid_approval_id/);
    for (const invalid of ["", "APR-", "local", "APR-123", "APR-aaaa", "APR-1234/log"]) {
      assert.throws(() => parseCommand([...args, "--approval-id", invalid]), /invalid_approval_id/);
    }
    const ok = parseCommand([...args, "--approval-id", "APR-SR-1234"]);
    assert.equal(ok.approvalId, "APR-SR-1234");
    assert.deepEqual(ok.observationIds, list);
    if (list.length > 1) assert.throws(() => parseCommand([...args.slice(0,-1),
      list.slice(1).join(","), "--approval-id", "APR-SR-1234"]), /invalid_observation_ids/);
  }
  assert.throws(() => parseCommand([...argv("inspect"), "--approval-id", "APR-1234"]));
  const action = "inspect";
  const prod = [action,"--target","production","--database","geosub_app","--port","5432","--user",
    "geosub_admin","--batch",batch,"--actor",actor,"--reason","local parser test",
    "--confirm",`production/geosub_app/5432/inspect/${batch}`];
  assert.equal(parseCommand(prod).user, "geosub_admin");
});
