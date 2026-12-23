import type { packVerifiedPriceSource } from "./verified-price-cache.ts";

type Packed = ReturnType<typeof packVerifiedPriceSource>;
type Entry = { started: number; value: Promise<Packed> };
type Generation = Map<string, Entry>;
const lifetime = 3_600_000;

// One active Next server per release. Share across its route bundles, never
// across restarts. Disk writes after invalidation could resurrect an old price.
const server = globalThis as typeof globalThis & { __geoSubPriceFlights?: Generation };

export function invalidatePriceFlights() {
  server.__geoSubPriceFlights = new Map();
}

export async function readPriceFlight(key: string, load: () => Promise<Packed>, clock = Date.now): Promise<Packed> {
  for (;;) {
    const generation = server.__geoSubPriceFlights ??= new Map();
    const now = clock();
    let entry = generation.get(key);
    if (!entry || now < entry.started || now - entry.started >= lifetime) {
      entry = { started: now, value: Promise.resolve().then(load) };
      generation.set(key, entry);
    }
    try {
      const value = await entry.value;
      if (generation === server.__geoSubPriceFlights && generation.get(key) === entry) return value;
      // A commit or expiration overtook this read. Join the replacement,
      // including when another request has already finished loading it.
    } catch (error) {
      if (generation.get(key) === entry) generation.delete(key);
      if (generation === server.__geoSubPriceFlights) throw error;
    }
  }
}

// An FX query may already have read the old rows when the sync commits.
export async function readCurrentPriceGeneration<T>(load: () => Promise<T>): Promise<T> {
  for (;;) {
    const generation = server.__geoSubPriceFlights ??= new Map();
    try {
      const value = await load();
      if (generation === server.__geoSubPriceFlights) return value;
    } catch (error) {
      if (generation === server.__geoSubPriceFlights) throw error;
    }
  }
}
