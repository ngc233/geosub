import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Only log fixed categories or a numeric response status, never URLs or proofs.
let failure = 'invalid site configuration';
async function refresh() {
  // rolling-release writes all three values into task.env for the serving slot.
  const { GEOSUB_FRONTEND_DIR: app, GEOSUB_NEXT_DIST_DIR: dist = '.next',
    GEOSUB_WEB_HEALTH_URL: health } = process.env;
  if (!app || !isAbsolute(app) || dist !== '.next' ||
      !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/api\/health$/.test(health ?? '')) {
    throw Error('Expected active local website');
  }
  const origin = new URL(health).origin;
  failure = 'build manifest unavailable';
  const manifest = JSON.parse(readFileSync(join(app, dist, 'prerender-manifest.json'), 'utf8'));
  failure = 'invalid build key';
  const key = manifest.preview?.previewModeSigningKey;
  if (typeof key !== 'string' || !/^[a-f0-9]{64}$/i.test(key)) throw Error('Missing build key');

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await delay(250 * attempt);
    const stamp = Date.now();
    const signature = createHmac('sha256', key).update('scheduled-fx-v1:' + stamp).digest('hex');
    failure = 'connection or timeout';
    try {
      const response = await fetch(origin + '/api/internal/revalidate/exchange-rates', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3000),
        headers: { 'x-geosub-fx-proof': stamp + '.' + signature },
      });
      if (response.status === 204) return;
      failure = `HTTP ${response.status}`;
      await response.body?.cancel();
    } catch { /* Retry only the idempotent notification, never the database writes. */ }
  }
  throw Error('Unconfirmed refresh');
}

try {
  await refresh();
} catch {
  console.error(`Scheduled FX cache refresh failed (${failure}). Check the active website and retry refresh-scheduled-fx.mjs only.`);
  process.exitCode = 1;
}
