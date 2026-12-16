import { homepageChangesErrorCategory } from "./homepage-changes-resilience.ts";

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
      ? "timeout" : homepageChangesErrorCategory(error);
    console.error("plan-affordability-read-failed", category);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
