import { homepageChangesErrorCategory } from "./homepage-changes-resilience.ts";

// Inspect only known driver fields. Never pass the error or its message to the logger.
function readFailureCategory(error: unknown) {
  if (!error || typeof error !== "object") return "read-error";
  const { code, message, meta } = error as {
    code?: unknown;
    message?: unknown;
    meta?: {
      code?: unknown; error?: unknown; timeout?: unknown; timeTaken?: unknown;
      driverAdapterError?: { cause?: { originalCode?: unknown } };
    };
  };
  // 57014 is query_canceled. Keep the SQLSTATE rather than assuming who cancelled it.
  if (code === "57014" || meta?.code === "57014" || meta?.driverAdapterError?.cause?.originalCode === "57014") {
    return "timeout-pg-57014";
  }
  if (code === "P2028") {
    const matches = (pattern: RegExp) => [message, meta?.error].some(value =>
      typeof value === "string" && pattern.test(value));
    if (matches(/unable to start a transaction in the given time/i)) return "timeout-prisma-max-wait";
    if ((typeof meta?.timeout === "number" && typeof meta.timeTaken === "number" && meta.timeTaken >= meta.timeout)
      || matches(/expired transaction|transaction (?:has )?(?:already )?expired/i)) {
      return "timeout-prisma-transaction";
    }
  }
  return homepageChangesErrorCategory(error);
}

// Bound the cache lookup as well as the transaction. Keep the fallback
// outside unstable_cache so a failed request never caches an empty result.
export async function optionalAffordability<T>(read: () => Promise<T>) {
  const deadline = new Error("Affordability timeout");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(deadline), 500);
      }),
    ]);
  } catch (error) {
    const category = error === deadline
      ? "timeout-outer" : readFailureCategory(error);
    console.error("plan-affordability-read-failed", category);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
