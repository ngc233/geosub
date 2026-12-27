// Probe the retained application's actual HTML, not a private endpoint or a cache
// invalidation receipt. Use the top priority subset in selectDefaultPlanPrices:
// a plan with verified iOS list prices always displays those rows by default.
// updated_at changes on replacement, whereas published_at may retain the first date.
const sample = `
  WITH eligible AS MATERIALIZED (
    SELECT p.slug AS product, p.category::text AS category, pl.slug AS plan,
           pl.billing_cycle::text AS cycle, c.code AS country, rp.currency,
           rp.local_price::text AS amount, rp.updated_at,
           floor(extract(epoch FROM rp.last_checked_at) * 1000)::bigint AS checked,
           rp.confidence_score AS confidence
    FROM public.region_prices rp
    JOIN public.products p ON p.id = rp.product_id
    JOIN public.plans pl ON pl.id = rp.plan_id AND pl.product_id = p.id
    JOIN public.countries c ON c.id = rp.country_id
    WHERE p.status = 'published' AND p.category IN ('ai', 'streaming')
      AND pl.status = 'published' AND pl.billing_cycle IN ('monthly', 'yearly', 'weekly')
      AND rp.status = 'published' AND rp.data_quality = 'verified'
      AND rp.billing_platform = 'ios' AND rp.price_type = 'list_price'
      AND rp.price_usd IS NOT NULL
  ), latest AS (
    SELECT DISTINCT ON (product) product, plan, updated_at
    FROM eligible ORDER BY product, updated_at DESC, plan
  ), targets AS (
    SELECT * FROM latest ORDER BY updated_at DESC, product LIMIT 4
  )
  SELECT product, category, plan, cycle, country, currency, amount, checked, confidence
  FROM targets t JOIN eligible e USING (product, plan)
  ORDER BY t.updated_at DESC, product, country`;

const cycles = {
  zh: { monthly: '月', yearly: '年', weekly: '周' },
  en: { monthly: 'mo', yearly: 'yr', weekly: 'wk' }
};
const isSlug = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

async function loadPage(url, signal) {
  const response = await fetch(url, { redirect: 'error', signal, headers: { 'Cache-Control': 'no-cache' } });
  if (response.status !== 200 || response.redirected || !response.body ||
      !/^text\/html(?:;|$)/i.test(response.headers.get('content-type') || '')) {
    await response.body?.cancel();
    throw Error('Rollback price page rejected');
  }
  let bytes = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 2_000_000) throw Error('Rollback price page too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8')
    .replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
}

// No code is loaded from the web slot by the privileged controller. This
// independent expectation covers the probe's iOS subscription scope only.
// A reference row is never accepted as a substitute for a current price.
export function expectedReference({product, plan, country, cycle, checked, confidence}, now, limitDays) {
  if (!Number.isSafeInteger(checked) || checked <= 0 || checked > now ||
      !Number.isFinite(confidence) || confidence < 80) throw Error('Invalid price evidence');
  const key = product + '/' + plan;
  if (['manus/basic','manus/plus','netflix/basic','runwayml/unlimited','suno/basic',
       'you-com/pro','you-com/pro-yearly'].includes(key)) return 'renewal';
  if (key === 'crunchyroll/ultimate-fan' &&
      !'AU BD BT CA IN IE MV NP NZ PK LK GB US'.split(' ').includes(country)) return 'eligibility';
  if (product === 'kimi' && ['moderato','allegretto','allegro','vivace'].includes(plan) &&
      'AE AR AU BR CA CH CL CO DE DK EG ES FR GB ID IL IN IT JP KE KR MX MY NG NL NO NZ PH PK PL SA SE SG TH TR TW US VN ZA'.split(' ').includes(country)) return 'unavailable';
  if (cycle === 'monthly' && ['reelshort/subscription','dramabox/membership'].includes(key)) return 'cycle';
  if (key === 'boomplay/premium' && country === 'KE') return 'promo';
  if (key === 'gemini/plus' && country === 'CA') return 'capacity';
  const days = Number(limitDays ?? 14);
  if (!Number.isFinite(days) || days <= 0) throw Error('Invalid price age limit');
  if (now > checked + Math.min(14, days) * 86400000) return 'expired';
}

function checkReferenceRows(main, expected, locale, fail) {
  const sections = [...main.matchAll(/<section class="gs-plan-panel gs-plan-refresh-notice" data-price-reference="true">([\s\S]*?)<\/section>/g)];
  if (sections.length !== (expected.size ? 1 : 0)) fail();
  if (!expected.size) return;
  const body = sections[0][1];
  const title = locale === 'zh' ? '参考标价' : 'Reference prices';
  if (!body.includes('>'+title+' ('+expected.size+')</summary>')) fail();
  const items = [...body.matchAll(/<li data-reference-country="([A-Z]{2})" data-reference-cycle="([a-z]+)" data-reference-reason="([a-z]+)">([^<]+)<bdi>([^<]+)<\/bdi> · App Store · <time dateTime="([0-9-]+)">([0-9-]+)<\/time> · ([^<]+)<\/li>/g)];
  if (items.length !== expected.size || (body.match(/<li\b/g) ?? []).length !== expected.size) fail();
  for (const [,country,cycle,reason,label,amount,stamp,date,note] of items) {
    const row = expected.get(country);
    if (!row || row.cycle !== cycle || row.reason !== reason || !label.trim() || !note.trim() ||
        amount !== row.currency+' '+Number(row.amount) ||
        date !== stamp || date !== new Date(row.checked).toISOString().slice(0, 10)) fail();
    expected.delete(country);
  }
}

function checkPage(html, path, locale, sampleRows, splitPrices) {
  const fail = () => { throw Error('Rollback price mismatch: ' + path); };
  const links = [...html.matchAll(/<link rel="canonical" href="([^"]+)"\s*\/?>/g)];
  if (links.length !== 1 || !URL.canParse(links[0][1])) fail();
  const canonical = new URL(links[0][1]);
  if (!['http:', 'https:'].includes(canonical.protocol) || canonical.username || canonical.password ||
      canonical.pathname !== path || canonical.search || canonical.hash) fail();

  const mains = [...html.matchAll(/<main\b[^>]*>([\s\S]*?)<\/main>/g)];
  if (mains.length !== 1) fail();
  const main = mains[0][1];
  if (new Set(sampleRows.map(row => row.country)).size !== sampleRows.length) fail();
  const references = new Map(), rows = [];
  const now = Date.now();
  for (const row of sampleRows) {
    const reason = splitPrices && expectedReference(row, now, process.env.GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS);
    if (reason) references.set(row.country, { ...row, reason });
    else rows.push(row);
  }
  checkReferenceRows(main, references, locale, fail);
  // Every disclosure is itself a section. Do not stop at the first </section>.
  const regions = mains[0][1].split(/<section class="gs-plan-regions"[^>]*>/);
  const tabs = [...regions[0].matchAll(/<a [^>]*class="gs-plan-keycap"[^>]*>/g)];
  if (tabs.length) {
    const active = tabs.filter(([link]) => link.includes('aria-current="page"'));
    if (active.length !== 1 || !active[0][0].includes(`href="${path}"`)) fail();
  }

  if (!rows.length) {
    if (regions.length !== 1 || /gs-plan-row"|data-overflow-country=|<\/h1><p>App Store ·/.test(main)) fail();
    return;
  }
  const cycle = cycles[locale][rows[0].cycle];
  const scope = locale === 'zh' ? `每${cycle} · ${rows.length} 个地区`
    : `/${cycle} · ${rows.length} ${rows.length === 1 ? 'region' : 'regions'}`;
  if (regions.length !== 2 || !regions[0].includes(`</h1><p>App Store · ${scope}`)) fail();

  // PlanCanvasPricing renders the first nine rows in disclosures and the rest
  // in a server-rendered table. Compare each local amount in its own country
  // row, including its currency and billing suffix (pricing-detail-adapter.ts).
  const expected = new Map(rows.map(row => [row.country, row]));
  if (expected.size !== rows.length) fail();
  const markers = [...regions[1].matchAll(/<span class="gs-plan-row" data-country="([A-Z]{2})">|<tr data-overflow-country="([A-Z]{2})">/g)];
  if (markers.length !== rows.length) fail();
  for (const [i, marker] of markers.entries()) {
    const [, visible, overflow] = marker;
    const row = expected.get(visible || overflow);
    if (!row || Boolean(visible) !== (i < 9)) fail();
    expected.delete(row.country);
    const end = regions[1].indexOf(visible ? '</button>' : '</tr>', marker.index);
    if (end < 0 || end >= (markers[i + 1]?.index ?? regions[1].length)) fail();
    const body = regions[1].slice(marker.index, end);
    const value = Number(row.amount);
    const original = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en', {
      style: 'currency', currency: row.currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2
    }).format(value) + '/' + cycle;
    let converted;
    if (visible) {
      const mobile = [...body.matchAll(/<small class="gs-plan-mobile-local">([^<]+)<\/small>/g)];
      const desktop = [...body.matchAll(/<span class="gs-plan-desktop-local">([^<]+)<\/span>/g)];
      if (mobile.length !== 1 || !mobile[0][1].startsWith(original + ' · ') ||
          desktop.length !== 1 || desktop[0][1] !== original) fail();
      converted = body.match(/<span class="gs-plan-row-price"[^>]*>[\s\S]*?<span aria-hidden="true">([^<]+)<\/span>/)?.[1];
    } else {
      const cells = body.match(/^<tr [^>]*><td>[^<]*<\/td><td>[^<]*<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td>/);
      if (cells?.[2] !== original) fail();
      converted = cells[1];
    }
    // English displays USD by default. For USD quotes no FX snapshot or
    // rounding assumption is required to check the converted column too.
    if (row.currency === 'USD') {
      if (locale === 'zh' && /^¥[\d,]+\.\d{2}$/.test(converted)) continue;
      if (converted !== value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })) fail();
    }
  }
}

export async function verifyPrices({ query, origin, signal, version }) {
  if (typeof origin !== 'string' || !/^http:\/\/127\.0\.0\.1:300[012]$/.test(origin)) {
    throw Error('Rollback price origin must be a local web slot');
  }
  if (version !== undefined && !/^\d+\.\d+\.\d+$/.test(version)) throw Error('Invalid price target version');
  // Apply the original all-ranked contract to retained versions through 2.55.
  const [major, minor] = (version ?? '0.0.0').split('.').map(Number);
  const splitPrices = major > 2 || (major === 2 && minor >= 56);
  const deadline = AbortSignal.timeout(15_000);
  const limit = signal ? AbortSignal.any([signal, deadline]) : deadline;
  limit.throwIfAborted();
  const { rows } = await query(sample);
  if (!Array.isArray(rows) || !rows.length) throw Error('Rollback price sample is empty');
  const plans = new Map();
  for (const row of rows) {
    if (!isSlug(row.product) || !isSlug(row.plan) || !['ai', 'streaming'].includes(row.category) ||
        !Object.hasOwn(cycles.en, row.cycle) || !/^[A-Z]{2}$/.test(row.country) ||
        !/^[A-Z]{3}$/.test(row.currency) || !/^\d{1,10}(?:\.\d{1,2})?$/.test(row.amount) || Number(row.amount) <= 0) {
      throw Error('Invalid rollback price sample');
    }
    const path = `/${row.category}-pricing/${row.product}/${row.plan}`;
    if (!plans.has(path)) plans.set(path, []);
    plans.get(path).push(row);
  }
  for (const [path, prices] of plans) {
    for (const locale of ['zh', 'en']) {
      limit.throwIfAborted();
      const route = '/' + locale + path;
      checkPage(await loadPage(origin + route, limit), route, locale, prices, splitPrices);
    }
  }
  limit.throwIfAborted();
  return { plans: plans.size, pages: 2 * plans.size, prices: 2 * rows.length };
}
