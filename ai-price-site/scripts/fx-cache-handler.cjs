// Next creates an incremental cache handler per request. Only FX-tagged
// FETCH entries must share the lifetime of the process-local invalidations.
// Leave route, image and all other data caching to the pinned Next handler.
const FileSystemCache = require("next/dist/server/lib/incremental-cache/file-system-cache").default;
const fxTag = "public-pricing-exchange-rates";
const entries = new Map();
const budget = 8 * 1024 * 1024;
let used = 0;
let generation = 0;

function remove(key) {
  const entry = entries.get(key);
  if (entry) {
    used -= entry.size;
    entries.delete(key);
  }
}

module.exports = class FxCacheHandler extends FileSystemCache {
  requestGeneration = generation;

  async get(key, ctx) {
    if (ctx.kind !== "FETCH" || !ctx.tags?.includes(fxTag)) return super.get(key, ctx);
    const entry = entries.get(key);
    if (!entry || entry.tags.some(tag => this.revalidatedTags?.includes(tag))) return null;
    return entry;
  }

  async set(key, value, ctx) {
    // Registering a custom handler disables Next's normal FETCH size check.
    const size = ctx.fetchCache ? JSON.stringify(value).length : 0;
    if (!ctx.isImplicitBuildTimeCache && size > 2 * 1024 * 1024) {
      const message = "Next FETCH cache entry exceeds 2 MiB";
      if (process.env.NODE_ENV === "development") throw new Error(message);
      console.warn(message);
      return;
    }
    if (!ctx.fetchCache || !ctx.tags?.includes(fxTag)) return super.set(key, value, ctx);
    // A slow query or background refresh started before invalidation cannot
    // repopulate the new generation, even if the replacement finished first.
    if (this.requestGeneration !== generation) return;
    remove(key);
    if (!value || size > budget) return;
    while (entries.size >= 128 || used + size > budget) remove(entries.keys().next().value);
    entries.set(key, { value, lastModified: Date.now(), tags: ctx.tags, size });
    used += size;
  }

  async revalidateTag(tags, durations) {
    const changed = new Set([tags].flat());
    if (changed.size) {
      generation++;
      for (const [key, entry] of entries) {
        if (entry.tags.some(tag => changed.has(tag))) remove(key);
      }
    }
    return super.revalidateTag(tags, durations);
  }
};
