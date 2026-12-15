import { z } from "zod";
import seed from "../data/verified-quota-reset-events.json" with { type: "json" };

export const quotaKey = "tools.ai_quota_reset_events.v1";
export const PUBLIC_QUOTA_RESET_CACHE_TAG = "public-quota-reset-events";
export type Locale = "zh" | "en";
export const platforms = {
  codex: {
    name: "OpenAI Codex",
    product: "chatgpt",
    hosts: [
      "openai.com",
      "help.openai.com",
      "developers.openai.com",
      "status.openai.com",
    ],
    github: /^\/openai\/.+/,
    post: /^\/(?:thsottiaux|OpenAIDevs|OpenAI)\/status\/\d+\/?$/i,
  },
  antigravity: {
    name: "Google Antigravity",
    product: "gemini",
    hosts: [
      "antigravity.google",
      "blog.google",
      "developers.googleblog.com",
      "developers.google.com",
      "one.google.com",
      "aistudio.google.com",
    ],
    github: /^\/(?:google-antigravity|google-gemini)\/.+/,
    post: /^\/(?:_mohansolo|_anshulr|googleaidevs|GoogleDeepMind|googledevs)\/status\/\d+\/?$/i,
  },
};
export type Tool = keyof typeof platforms;
export const kinds = {
  global_reset: { zh: "官方重置", en: "Official resets" },
  banked_grant: { zh: "重置券", en: "Banked resets" },
  rate_boost: { zh: "临时提额", en: "Temporary boosts" },
  rule_change: { zh: "规则变化", en: "Rule changes" },
};

export function officialSource(tool: Tool, raw: string) {
  const authority = /^https:\/\/([a-zA-Z0-9.-]+)(?:[/?#]|$)/.exec(raw);
  if (
    !authority ||
    /[\s\\\p{Cc}]/u.test(raw) ||
    /%(?![a-f\d]{2})/i.test(raw) ||
    !URL.canParse(raw)
  )
    return false;
  const url = new URL(raw),
    config = platforms[tool];
  if (
    url.host !== authority[1].toLowerCase() ||
    url.username ||
    url.password ||
    url.port
  )
    return false;
  if (url.host === "x.com" || url.host === "github.com") {
    if (
      raw.slice(8 + authority[1].length).split(/[?#]/)[0] !== url.pathname ||
      /%2f|%5c/i.test(url.pathname)
    )
      return false;
    return (url.host === "x.com" ? config.post : config.github).test(
      url.pathname,
    );
  }
  return config.hosts.includes(url.host);
}

const text = z.string().trim().min(1).max(2000);
const bilingual = z.strictObject({ zh: text, en: text });
const id = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const instant = z.iso.datetime();
const when = z.union([z.iso.date(), instant]);
export const eventSchema = z
  .strictObject({
    id,
    tool: z.enum(["codex", "antigravity"]),
    kind: z.enum(["global_reset", "banked_grant", "rate_boost", "rule_change"]),
    announcedAtUtc: when,
    effectiveAtUtc: when.nullable(),
    reviewedAt: z.iso.date(),
    authorName: text.optional(),
    authorHandle: text.optional(),
    evidenceQuote: text.optional(),
    tiers: z.array(text).nonempty(),
    scopeNote: bilingual,
    title: bilingual,
    summary: bilingual,
    sources: z
      .array(z.strictObject({ url: z.string().max(2048), label: text }))
      .nonempty(),
    archivedAt: instant.nullish(),
  })
  .refine((e) => e.sources.every((s) => officialSource(e.tool, s.url)), {
    path: ["sources"],
  });
export type QuotaResetEvent = z.infer<typeof eventSchema>;
const candidate = z.strictObject({
  candidateId: id,
  detectedAtUtc: instant,
  evidenceQuote: text,
  status: z.enum(["pending", "approved", "rejected"]),
  draft: eventSchema,
});
export type QuotaResetCandidate = z.infer<typeof candidate>;
const events = z
  .array(eventSchema)
  .refine((rows) => new Set(rows.map((e) => e.id)).size === rows.length);
export const seeds = events.parse(seed);
const stateSchema = z.strictObject({
  version: z.literal(1),
  published: events,
  candidates: z
    .array(candidate)
    .refine(
      (rows) => new Set(rows.map((c) => c.candidateId)).size === rows.length,
    ),
  monitor: z.strictObject({
    enabled: z.boolean(),
    lastSucceededAtUtc: instant.nullable(),
    lastAttemptedAtUtc: instant.nullable(),
    staleAfterMinutes: z.number().int().positive(),
    lastError: text.nullable(),
    activeSources: z.array(text),
  }),
});
export type State = z.infer<typeof stateSchema>;
export function readState(value?: string | null): State {
  return stateSchema.parse(
    value == null
      ? {
          version: 1,
          published: [],
          candidates: [],
          monitor: {
            enabled: false,
            lastSucceededAtUtc: null,
            lastAttemptedAtUtc: null,
            staleAfterMinutes: 30,
            lastError: null,
            activeSources: [],
          },
        }
      : JSON.parse(value),
  );
}
export function heartbeat(m: State["monitor"], now = Date.now()) {
  if (!m.enabled) return "manual";
  const age = m.lastSucceededAtUtc
    ? now - Date.parse(m.lastSucceededAtUtc)
    : Infinity;
  return !m.lastError && age >= 0 && age <= m.staleAfterMinutes * 60000
    ? "active"
    : "delayed";
}
export function mergedEvents(state: State, includeArchived = false) {
  const byId = new Map(seeds.map((e) => [e.id, e]));
  for (const row of state.published) byId.set(row.id, row);
  return [...byId.values()]
    .filter((e) => includeArchived || !e.archivedAt)
    .sort(
      (a, b) => Date.parse(b.announcedAtUtc) - Date.parse(a.announcedAtUtc),
    );
}
export async function publicSnapshot(
  load: () => Promise<string | null | undefined>,
) {
  let state: State;
  try {
    state = readState(await load());
  } catch {
    console.warn("quota_reset_unavailable");
    state = readState();
  }
  return { events: mergedEvents(state), monitor: state.monitor };
}
export function quotaMetadata(locale: Locale, tool: Tool) {
  const path = "/tools/" + tool + "-reset";
  const title =
    platforms[tool].name +
    (locale === "zh" ? " 额度重置追踪" : " quota reset tracker");
  return {
    title,
    description:
      locale === "zh"
        ? "核对官方重置范围、查询额度规则并设置本地恢复倒计时。"
        : "Review official reset notices, check plan limits and set a local timer.",
    alternates: {
      canonical: "/" + locale + path,
      languages: {
        zh: "/zh" + path,
        en: "/en" + path,
        "x-default": "/en" + path,
      },
    },
    robots: { index: false, follow: true },
  };
}

// Work in civil dates so a DST transition never adds or removes a day.
export function computeQuotaCadenceStats(
  events: readonly QuotaResetEvent[],
  now: number,
  timeZone = "UTC",
) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  function local(iso: string) {
    if (iso.length === 10) return iso;
    return formatter.format(Date.parse(iso));
  }
  const today = formatter.format(now).slice(0, 10);
  const seen = new Set<string>();
  const resets = events
    .filter((e) => {
      const t = e.effectiveAtUtc ?? e.announcedAtUtc;
      if (
        e.archivedAt ||
        !["global_reset", "banked_grant"].includes(e.kind) ||
        Date.parse(t) > now ||
        seen.has(e.id)
      )
        return false;
      seen.add(e.id);
      return true;
    })
    .map((event) => {
      const stamp = local(event.effectiveAtUtc ?? event.announcedAtUtc);
      return { event, day: stamp.slice(0, 10), time: stamp.slice(11) };
    })
    .sort(
      (a, b) =>
        Date.parse(b.event.effectiveAtUtc ?? b.event.announcedAtUtc) -
        Date.parse(a.event.effectiveAtUtc ?? a.event.announcedAtUtc),
    );
  const days = (a: string, b: string) =>
    (Date.parse(a) - Date.parse(b)) / 86400000;
  const months = new Map<string, typeof resets>();
  const gaps = new Map<string, number>();
  for (const [i, row] of resets.entries()) {
    const key = row.day.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(row);
    if (resets[i + 1]) gaps.set(row.event.id, days(row.day, resets[i + 1].day));
  }
  const sorted = [...gaps.values()].sort((a, b) => a - b),
    mid = sorted.length / 2;
  return {
    local,
    today,
    resets,
    months,
    gaps,
    elapsed: resets.length ? days(today, resets[0].day) : null,
    median: sorted.length
      ? (sorted[Math.floor(mid)] + sorted[Math.ceil(mid) - 1]) / 2
      : null,
    longest: sorted.at(-1) ?? null,
  };
}
