// Next creates an incremental cache handler per request. Only FX-tagged
// FETCH entries must share the lifetime of the process-local invalidations.
// Leave route, image and all other data caching to the pinned Next handler.
const FileSystemCache = require("next/dist/server/lib/incremental-cache/file-system-cache").default;
const { areTagsExpired } = require("next/dist/server/lib/incremental-cache/tags-manifest.external");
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
    if (!entry) return null;
    // Next supplies implicit path tags only at read time.
    const tags = [...ctx.tags, ...(ctx.softTags ?? [])];
    if (tags.some(tag => this.revalidatedTags?.includes(tag)) || areTagsExpired(tags, entry.lastModified)) return null;
    entries.delete(key);
    entries.set(key, entry);
    return entry;
  }

  async set(key, value, ctx) {
    // Registering a custom handler disables Next's normal FETCH size check.
    // Match Next 16.4.6's serialized string length for its framework limit.
    const serialized = ctx.fetchCache && value != null ? JSON.stringify(value) : "";
    if (!ctx.isImplicitBuildTimeCache && serialized.length > 2 * 1024 * 1024) {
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
    const size = Buffer.byteLength(serialized);
    if (!value || size > budget) return;
    while (entries.size && (entries.size >= 128 || used + size > budget)) remove(entries.keys().next().value);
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
