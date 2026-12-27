import { createHmac, timingSafeEqual } from "node:crypto";

// Bind the callback to this build, this one operation and a short time window.
// No secret is sent over HTTP or passed as a command-line argument.
export function validScheduledFxProof(value: string | null, readKey: () => unknown, now = Date.now()) {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(value ?? "");
  if (!match || Math.abs(now - Number(match[1])) > 30_000) return false;
  const key = readKey();
  if (typeof key !== "string" || !/^[a-f0-9]{64}$/i.test(key)) return false;
  const expected = createHmac("sha256", key).update("scheduled-fx-v1:" + match[1]).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], "hex"));
}
