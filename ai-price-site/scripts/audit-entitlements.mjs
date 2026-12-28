// Standalone, read-only. No database, browser session, scheduler or publication API.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import sanitizeHtml from "sanitize-html";

const pilot = new Set(["kimi", "reelshort", "goodnotes", "you-com", "spotify", "claude", "chatgpt", "microsoft-365"]);
const day = 86_400_000;
const digest = (s) => createHash("sha256").update(s).digest("hex");
const sgDate = (t) => new Date(t + 8 * 3_600_000).toISOString().slice(0, 10);
const epoch = (s) => Date.parse(s + "T00:00:00Z");
const hosts = new Set([
  "www.kimi.ai", "www.kimi.com", "apps.apple.com", "support.goodnotes.com", "support.you.com",
  "www.spotify.com", "support.spotify.com", "support.claude.com", "claude.com",
  "help.openai.com", "support.microsoft.com", "support.google.com", "docs.grok.com",
  "grok.com", "help.x.com", "help.suno.com", "suno.com", "help.crunchyroll.com",
  "www.crunchyroll.com", "help.heygen.com", "help.udio.com", "help.runwayml.com",
  "investors.duolingo.com", "blog.duolingo.com", "1password.com", "help.dropbox.com",
  "support.vsco.co",
]);

export function sourceURL(link) {
  const u = new URL(link);
  if (u.protocol !== "https:" || !hosts.has(u.hostname) || u.port || u.username || u.password)
    throw Error("unapproved_source");
  u.hash = "";
  return u.href;
}

// Store just a signature and a small set of short, commercial terms, not page copies.
export function extract(html) {
  const body = html.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1] ?? html;
  const text = sanitizeHtml(body, {
    allowedTags: [], allowedAttributes: {},
    nonTextTags: ["style", "script", "textarea", "option", "nav", "header", "footer", "svg", "noscript", "form", "aside"],
    textFilter: (s) => " " + s + " ",
  }).normalize("NFKC").replace(/&(?:amp;)?nbsp;/gi, " ").replace(/\s+/gu, " ").trim();
  if (text.length < 100 || /verify (you are|you're) human|captcha challenge|checking your browser|access denied|just a moment\.\.\./i.test(text))
    throw Error("source_unreadable");
  const terms = text.match(/(?:[$€£¥]|USD|RM|US\$)\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:[tg]b|credits?|hours?|premium accounts?|devices?|members?|seats?|days?|users?|months?|years?|人|天|积分|设备|小时|倍|GB)|\b(?:no longer|not available|not included|discontinued|unlimited|excluded|add-on|opt in|redeem|legacy|weekly|yearly|monthly|offline|downloads?)\b|停售|不含|不再|仅限|续订|加购|共享/giu) ?? [];
  return { hash: digest(text), terms: [...new Set(terms.map(x => x.toLowerCase()))].sort().slice(0, 80) };
}

export async function readSource(url, request = fetch) {
  const response = await request(sourceURL(url), {
    signal: AbortSignal.timeout(12_000), redirect: "manual", credentials: "omit",
    headers: { "Accept-Language": "en-US,en;q=0.9", Accept: "text/html", "User-Agent": "GeoSub-Editorial-Check/1.0 (+https://geosub.org)" },
  });
  if (response.status !== 200 || !/^text\/html\b/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    throw Error(response.status === 200 ? "manual_format" : "http_" + response.status);
  }
  const buffers = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 5_000_000) throw Error("size_limit");
    buffers.push(chunk);
  }
  return extract(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(buffers)));
}

// Only a reviewer with an existing report can choose a new *local* baseline.
export function acceptBaseline(prior, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error("invalid_baseline");
  const copies = Object.entries(prior?.sources ?? {}).filter(([, v]) => v.latest?.hash === hash);
  if (copies.length !== 1 || copies[0][1].status !== "changed" || copies[0][1].failures)
    throw Error("review_exactly_one_changed_source");
  const [url, state] = copies[0];
  return { ...prior, sources: { ...prior.sources,
    [url]: { ...state, baseline: state.latest, added: [], removed: [], status: "acknowledged" } } };
}

export function reviewDates(fact, today) {
  const signals = [];
  const days = (epoch(fact.reviewDueAt) - epoch(today)) / day;
  if (days <= 0) signals.push(days === 0 ? "due" : "overdue");
  else if (days <= 7) signals.push("due_in_week");
  for (const key of ["effectiveFrom", "effectiveUntil", "nextMilestone"]) {
    if (!fact[key]) continue;
    const delta = (epoch(today) - epoch(fact[key])) / day;
    if (delta >= -7 && delta <= 7)
      signals.push(key + (delta < 0 ? "_upcoming" : delta === 0 ? "_today" : "_follow_up"));
  }
  return signals;
}

// Keep the previous baseline until a human accepts a new one. A failed fetch
// never erases a good observation, and no scan advances reviewedAt.
export async function audit(facts, {
  now = Date.now(), prior = {}, scan = false, all = false, force = false,
  load = readSource, pause = () => delay(1_000),
} = {}) {
  const today = sgDate(now);
  const sources = { ...prior.sources };
  const work = new Map();
  const entries = [];
  const seen = new Set();
  for (const fact of facts) {
    if (!fact.id || seen.has(fact.id) || !fact.sources.length || !fact.planSlugs.length ||
        !Number.isFinite(epoch(fact.reviewedAt)) || !Number.isFinite(epoch(fact.reviewDueAt)) ||
        epoch(fact.reviewDueAt) <= epoch(fact.reviewedAt)) throw Error("invalid_fact: " + fact.id);
    seen.add(fact.id);
    const weekly = pilot.has(fact.productSlug);
    const signals = reviewDates(fact, today);
    const urls = [...new Set(fact.sources.map(sourceURL))];
    const entry = { id: fact.id, product: fact.productSlug, plans: fact.planSlugs, platform: fact.platform,
      markets: fact.markets, audience: fact.audience, field: fact.field, reviewedAt: fact.reviewedAt,
      reviewDueAt: fact.reviewDueAt, nextMilestone: fact.nextMilestone, current: { zh: fact.zh, en: fact.en }, signals, urls };
    entries.push(entry);
    for (const url of urls) {
      const old = sources[url];
      const days = old?.failures || signals.length ? 1 : weekly ? 7 : 30;
      if (scan && (weekly || all) && (force || !old?.checkedAt || now - Date.parse(old.checkedAt) >= days * day))
        work.set(url, true);
    }
  }
  let count = 0;
  for (const url of work.keys()) {
    if (count++) await pause();
    const old = sources[url] ?? {};
    const checkedAt = new Date(now).toISOString();
    try {
      const evidence = await load(url);
      const baseline = old.baseline ?? evidence;
      const delta = (a, b) => a.filter(x => !b.includes(x));
      sources[url] = { checkedAt, failures: 0, baseline, latest: evidence,
        status: !old.baseline ? "first_capture" : evidence.hash !== baseline.hash ? "changed" : "unchanged",
        added: delta(evidence.terms, baseline.terms), removed: delta(baseline.terms, evidence.terms) };
    } catch (error) {
      const failures = (old.failures ?? 0) + 1;
      const reason = /^(http_\d{3}|source_unreadable|manual_format|size_limit)$/.test(error.message) ? error.message : "fetch_failed";
      sources[url] = { ...old, checkedAt, failures, status: failures > 1 ? "source_review" : "source_error", reason };
    }
  }
  for (const entry of entries) {
    for (const url of entry.urls) {
      const state = sources[url];
      if (state?.status === "changed" || (state?.baseline && state.latest?.hash !== state.baseline.hash))
        entry.signals.push(state.added?.length || state.removed?.length ? "terms_changed" : "text_changed");
      if (state?.failures) entry.signals.push(state.status);
    }
    entry.signals = [...new Set(entry.signals)];
  }
  const queue = entries.filter(x => x.signals.length);
  return { version: 1, today, scanned: count, facts: entries.length, queue, sources };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { values } = parseArgs({ options: { prior: { type: "string" }, ack: { type: "string" }, scan: { type: "boolean" },
    all: { type: "boolean" }, force: { type: "boolean" } } });
  let prior = values.prior ? JSON.parse(await readFile(values.prior, "utf8")) : undefined;
  if (prior && (prior.version !== 1 || !prior.sources)) throw Error("invalid_previous_report");
  if (values.ack) {
    if (values.scan) throw Error("ack_and_scan_are_separate");
    prior = acceptBaseline(prior, values.ack);
  }
  const facts = JSON.parse(await readFile(new URL("../lib/entitlement-facts.json", import.meta.url), "utf8"));
  const report = await audit(facts, { ...values, prior });
  console.log(JSON.stringify(report, null, 2));
}
