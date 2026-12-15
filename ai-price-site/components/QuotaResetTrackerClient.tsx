"use client";
import { useEffect, useMemo, useState, Fragment, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Zap,
  Radio,
  Calendar,
  Layers,
  ChartNoAxesColumn,
  Clock,
  RotateCw,
  CircleCheck,
  FileTerminal,
  Copy,
  ArrowUpRight,
  CircleHelp,
} from "lucide-react";
import {
  computeQuotaCadenceStats,
  quotaMetadata,
  heartbeat,
  platforms,
  kinds,
  type State,
  type Locale,
  type Tool,
  type QuotaResetEvent,
} from "../lib/quota-reset-tracker";

type Kind = QuotaResetEvent["kind"];
const pad = (n: number) => String(n).padStart(2, "0");
export function Timer({ tool, locale }: { tool: Tool; locale: Locale }) {
  const key = "geosub_quota_timer_v1:" + tool;
  const zh = locale === "zh";
  const [end, setEnd] = useState(0),
    [now, setNow] = useState(0),
    [edit, setEdit] = useState(false);
  const [feedback, setFeedback] = useState(""),
    [storageError, setStorageError] = useState(false);
  useEffect(() => {
    function restore() {
      try {
        const saved = Number(localStorage.getItem(key));
        const valid =
          Number.isSafeInteger(saved) && saved > 0 && saved <= 8640000000000000;
        setEnd(valid ? saved : 0);
        setEdit(false);
        setNow(Date.now());
      } catch {
        setStorageError(true);
      }
    }
    function sync(e: StorageEvent) {
      if (e.key === key || e.key === null) restore();
    }
    restore();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  const running = end > now;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  function save(minutes: number) {
    const time = Date.now(),
      target = minutes ? time + minutes * 60000 : 0;
    setNow(time);
    setEnd(target);
    setEdit(false);
    setFeedback("");
    try {
      if (target) localStorage.setItem(key, String(target));
      else localStorage.removeItem(key);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setFeedback(zh ? "已复制 " + command : "Copied " + command);
    } catch {
      setFeedback(
        (zh
          ? "剪贴板不可用，请手动复制 "
          : "Clipboard unavailable. Copy manually: ") + command,
      );
    }
  }
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  return (
    <section className="qr-panel qr-timer">
      <div className="qr-split">
        <h2>
          <Zap />
          {zh ? "我的倒计时" : "My timer"}
        </h2>
        {!edit && (
          <div className="qr-row">
            <button className="qr-quiet" onClick={() => setEdit(true)}>
              {end ? (zh ? "修改" : "Edit") : zh ? "自定义时长" : "Custom"}
            </button>
            {end > 0 ? (
              <button onClick={() => save(0)}>{zh ? "清除" : "Clear"}</button>
            ) : (
              <button className="qr-start" onClick={() => save(300)}>
                +5h
              </button>
            )}
          </div>
        )}
      </div>
      {(end > 0 || edit) && (
        <div role="timer">
          {end
            ? [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
                .map(pad)
                .join(" : ")
            : "-- : -- : --"}
        </div>
      )}
      {end > 0 ? (
        <p>
          {running ? (
            <>
              {zh ? "预计恢复（本地时间）" : "Expected reset (local) "}
              <time dateTime={new Date(end).toISOString()}>
                {new Date(end).toLocaleString(zh ? "zh-CN" : "en-GB", {
                  dateStyle: "medium",
                  timeStyle: "medium",
                })}
              </time>
            </>
          ) : zh ? (
            "计时已到，请在账户中确认额度是否恢复。"
          ) : (
            "Timer finished. Check your account for restored quota."
          )}
        </p>
      ) : null}
      {edit && (
        <form
          className="qr-row"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const mins =
              Number(data.get("hours")) * 60 + Number(data.get("minutes"));
            if (mins > 0) save(mins);
            else
              setFeedback(
                zh ? "请输入大于零的时长" : "Enter a positive duration",
              );
          }}
        >
          {["hours", "minutes"].map((name, i) => (
            <label key={name}>
              <input
                name={name}
                type="number"
                inputMode="numeric"
                min={0}
                max={i ? 59 : 999}
                placeholder="0"
              />{" "}
              {zh ? (i ? "分钟" : "小时") : i ? "min" : "hr"}
            </label>
          ))}
          <button data-gs-ui="button" data-gs-variant="primary">
            {zh ? "开始" : "Start"}
          </button>
          <button type="button" data-gs-ui="button" onClick={() => save(300)}>
            +5h
          </button>
          {
            <button
              type="button"
              data-gs-ui="button"
              onClick={() => setEdit(false)}
            >
              {zh ? "取消" : "Cancel"}
            </button>
          }
        </form>
      )}
      <div className="qr-commands">
        {(tool === "codex"
          ? ["/usage"]
          : ["agy usage", "agy usage --json"]
        ).map((cmd) => (
          <div key={cmd}>
            <FileTerminal />
            <code>{cmd}</code>
            <button
              aria-label={(zh ? "复制 " : "Copy ") + cmd}
              onClick={() => copy(cmd)}
            >
              <Copy />
              {zh ? "复制" : "Copy"}
            </button>
          </div>
        ))}
      </div>
      {storageError && (
        <p role="alert">
          {zh
            ? "浏览器禁止存储，无法同步本地计时。"
            : "Browser storage unavailable. Timer changes may not persist."}
        </p>
      )}
      <span role="status">{feedback}</span>
    </section>
  );
}

function shift(month: string, n: number) {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export type QuotaPriceSummary = {
  href: string;
  name: string;
  channel: string;
  country: string;
  low: string;
  us: string;
} | null;

function Price({
  price,
  tool,
  locale,
}: {
  price: QuotaPriceSummary;
  tool: Tool;
  locale: Locale;
}) {
  const zh = locale === "zh";
  const slug = platforms[tool].product;
  const action = zh ? "查看全球各地价格 →" : "Compare global prices →";
  return (
    <section>
      <Link
        className="qr-panel qr-price qr-split"
        prefetch={false}
        data-gs-ui={price ? "card" : undefined}
        href={price?.href ?? "/" + locale + "/ai-pricing/" + slug}
      >
        <h3>
          <Image
            unoptimized
            width={32}
            height={32}
            alt=""
            src={"/brand-assets/thumbs/" + slug + ".webp"}
          />
          {price?.name ?? (tool === "codex" ? "ChatGPT Plus" : "Gemini Pro")}
        </h3>
        {price ? (
          <>
            <small>
              {price.channel} · USD / {zh ? "月" : "month"}
            </small>
            <strong>
              {zh ? "最低" : "Lowest"} · {price.country} {price.low}
            </strong>
            <span>
              {zh ? "美国" : "US"} {price.us}
            </span>
            <u>{action}</u>
          </>
        ) : (
          action
        )}
      </Link>
    </section>
  );
}

export function Board({
  events: published,
  prices,
  locale,
  tool: initialTool,
  monitor,
  initial,
}: {
  events: QuotaResetEvent[];
  prices: Record<Tool, QuotaPriceSummary>;
  locale: Locale;
  tool: Tool;
  monitor: State["monitor"];
  initial: number;
}) {
  const [activeTool, setActiveTool] = useState(initialTool);
  const toolEvents = useMemo(
    () => published.filter((e) => e.tool === activeTool),
    [published, activeTool],
  );
  const zh = locale === "zh",
    t = (a: string, b: string) => (zh ? a : b),
    name = platforms[activeTool].name;
  const [clock, setClock] = useState({ now: initial, zone: "UTC" });
  const [chosen, choose] = useState(""),
    [highlight, mark] = useState(""),
    [filter, setFilter] = useState<Kind | "all">("all");
  const rail = useRef<HTMLDivElement>(null),
    feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () =>
      setClock({
        now: Date.now(),
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    const start = setTimeout(sync, 0),
      tick = setInterval(sync, 30000);
    return () => {
      clearTimeout(start);
      clearInterval(tick);
    };
  }, []);
  const { local, today, resets, months, gaps, elapsed, median, longest } =
    useMemo(
      () => computeQuotaCadenceStats(toolEvents, clock.now, clock.zone),
      [toolEvents, clock.now, clock.zone],
    );
  const current = today.slice(0, 7),
    first = resets.at(-1)?.day.slice(0, 7) ?? current,
    month = chosen || current,
    latest = resets[0];
  const list = months.get(month) ?? [],
    grants = list.filter((r) => r.event.kind === "banked_grant").length;
  const monthKeys: string[] = [];
  for (let m = first; m <= current; m = shift(m, 1)) monthKeys.push(m);
  const [expanded, expand] = useState(false);
  function activate(next: Tool) {
    setActiveTool(next);
    choose("");
    mark("");
    setFilter("all");
    expand(false);
  }
  useEffect(() => {
    function restore() {
      const next = (Object.keys(platforms) as Tool[]).find(
        (key) =>
          window.location.pathname ===
          "/" + locale + "/tools/" + key + "-reset",
      );
      if (next) activate(next);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [locale]);

  useEffect(() => {
    const { title, alternates } = quotaMetadata(locale, activeTool);
    document.title = title + " - GeoSub";
    const update = (selector: string, path: string) => {
      const link = document.head.querySelector<HTMLLinkElement>(selector);
      if (link) link.href = new URL(path, link.href).href;
    };
    update('link[rel="canonical"]', alternates.canonical);
    for (const [lang, path] of Object.entries(alternates.languages)) {
      update('link[hreflang="' + lang + '"]', path);
    }
  }, [activeTool, locale]);

  const preview = toolEvents.find((e) => e.evidenceQuote) ?? toolEvents[0];
  // Show one verbatim excerpt in the compact card. Full evidence stays in the feed.
  const excerpt = preview?.evidenceQuote
    ?.split(/(?<=[.!?])\s+|\n+/)
    .find((sentence) => /\breset\w*|\bbanked\b/i.test(sentence));
  const teaser = Array.from(
    excerpt || preview?.evidenceQuote || preview?.summary[locale] || "",
  );
  const dateText = (iso: string, year = false) =>
    zh
      ? (year ? iso.slice(0, 4) + "年" : "") +
        Number(iso.slice(5, 7)) +
        "月" +
        Number(iso.slice(8, 10)) +
        "日"
      : new Intl.DateTimeFormat("en-US", {
          timeZone: "UTC",
          month: "short",
          day: "numeric",
          ...(year ? { year: "numeric" } : {}),
        }).format(new Date(iso));
  const duration = (n: number | null) =>
    n === null ? "—" : n + t(" 天", n === 1 ? " day" : " days");
  const metrics = [
    [
      RotateCw,
      latest?.event.kind === "banked_grant"
        ? t("上次发券", "Last grant")
        : t("上次重置", "Last reset"),
      latest
        ? dateText(latest.day, latest.day.slice(0, 4) !== today.slice(0, 4)) +
          " " +
          latest.time
        : "—",
    ],
    [Calendar, t("距今", "Elapsed"), duration(elapsed)],
    [Layers, t("累计", "Total"), resets.length + t(" 次", "")],
    [ChartNoAxesColumn, t("间隔中位数", "Median gap"), duration(median)],
    [Clock, t("最长空窗", "Longest gap"), duration(longest)],
  ] as const;
  useEffect(() => {
    const el = rail.current,
      selected = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!el || !selected) return;
    const index = Array.from(el.children).indexOf(selected);
    const align = () => {
      if (!selected.offsetWidth) return;
      const columns = Math.round(el.clientWidth / selected.offsetWidth);
      const first = Math.max(0, index - Math.floor(columns / 2));
      el.scrollLeft = first * selected.offsetWidth;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(el);
    return () => observer.disconnect();
  }, [month, activeTool, first, current]);
  const mode = heartbeat(monitor, clock.now);
  const label = (m: string) =>
    zh
      ? m.slice(0, 4) + "年" + Number(m.slice(5)) + "月"
      : new Intl.DateTimeFormat("en", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(m + "-01"));
  const reviewed =
    toolEvents
      .map((e) => e.reviewedAt)
      .sort()
      .at(-1) ?? "—";
  const stats = t(
    "自 " +
      label(first) +
      "以来共 " +
      resets.length +
      " 次 · 间隔中位数 " +
      (median ?? "—") +
      " 天 · 最长空窗 " +
      (longest ?? "—") +
      " 天",
    resets.length +
      " events since " +
      label(first) +
      " · Median gap " +
      (median ?? "—") +
      " days · Longest gap " +
      (longest ?? "—") +
      " days",
  );
  const title = (k: Kind) =>
    k === "global_reset"
      ? t("官方重置", "Official reset")
      : k === "banked_grant"
        ? t("重置券", "Banked reset")
        : kinds[k][locale];
  const date = new Date(month + "-01"),
    offset = (date.getUTCDay() + 6) % 7,
    count = new Date(Date.parse(shift(month, 1) + "-01") - 1).getUTCDate();
  const visible = toolEvents.filter(
    (e) => filter === "all" || e.kind === filter,
  );
  const filters = ["all", ...Object.keys(kinds)] as (Kind | "all")[];
  function locate(id: string, target: string) {
    mark(id);
    requestAnimationFrame(() => {
      const el = document.getElementById(target);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
  }
  return (
    <>
      <h1>
        {name}
        {t(" 额度重置追踪", " quota reset tracker")}
      </h1>
      <section className="qr-hero" data-gs-ui="verdict">
        <nav aria-label={t("选择平台", "Platform")}>
          {Object.entries(platforms).map(([key, p]) => (
            <a
              data-route-progress="off"
              onClick={(e) => {
                if (
                  e.button !== 0 ||
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey ||
                  e.defaultPrevented
                )
                  return;
                e.preventDefault();
                if (key === activeTool) return;
                activate(key as Tool);
                window.history.pushState(
                  null,
                  "",
                  e.currentTarget.getAttribute("href"),
                );
              }}
              data-gs-ui="button"
              key={key}
              href={"/" + locale + "/tools/" + key + "-reset"}
              aria-current={key === activeTool ? "page" : undefined}
            >
              <Image
                unoptimized
                src={"/brand-assets/thumbs/" + p.product + ".webp"}
                alt=""
                width={22}
                height={22}
              />
              {p.name}
            </a>
          ))}
        </nav>
        <span data-mode={mode}>
          <CircleCheck />
          {mode === "active"
            ? t("自动监控中", "Monitoring")
            : mode === "manual"
              ? t("人工核验模式", "Manual review")
              : t("监控延迟", "Monitoring delayed")}
        </span>
        <h2>
          {t(
            (activeTool === "codex" ? "Codex" : "Antigravity") +
              " 今天重置了吗？",
            "Did " +
              (activeTool === "codex" ? "Codex" : "Antigravity") +
              " reset today?",
          )}
        </h2>
        <div className="qr-date">
          <Calendar />
          {t("今天是 ", "Today · ")}
          {dateText(today, true)}
        </div>
        <strong
          className="qr-answer"
          data-today={elapsed === 0}
          aria-live="polite"
        >
          {!latest
            ? t("暂无记录", "No records")
            : elapsed !== 0
              ? t("还没有", "Not yet")
              : latest.event.kind === "banked_grant"
                ? t("已发券", "Granted!")
                : t("已重置", "Reset!")}
        </strong>
        <dl>
          {metrics.map(([Icon, key, value]) => (
            <div key={key}>
              <dt>
                <Icon />
                {key}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {latest && elapsed === 0 && (
          <p>
            {title(latest.event.kind)} · {latest.event.scopeNote[locale]}
          </p>
        )}
      </section>
      <section
        className="qr-panel qr-calendar"
        id="reset-calendar"
        tabIndex={-1}
      >
        <div className="qr-history">
          <h2>
            <ChartNoAxesColumn />
            {t("历史重置频次", "Reset history")}
            <small>{t("（按月滑动）", " · Scroll by month")}</small>
          </h2>
          <div ref={rail} className="qr-rail">
            {monthKeys.map((m) => {
              const entries = months.get(m) ?? [];
              return (
                <button
                  key={m}
                  title={label(m)}
                  aria-label={label(m) + " · " + entries.length}
                  aria-pressed={month === m}
                  onClick={() => choose(m)}
                >
                  <span>
                    {entries.length}
                    {t(" 次", "")}
                  </span>
                  {entries.map((r) => (
                    <i key={r.event.id} data-kind={r.event.kind} />
                  ))}
                  <b>
                    {zh
                      ? Number(m.slice(5)) + "月"
                      : new Intl.DateTimeFormat("en", {
                          month: "short",
                          timeZone: "UTC",
                        }).format(new Date(m + "-01"))}
                  </b>
                </button>
              );
            })}
          </div>
        </div>
        <div className="qr-month">
          <div className="qr-split">
            <button
              aria-label={t("上个月", "Previous month")}
              disabled={month <= first}
              onClick={() => choose(shift(month, -1))}
            >
              <ChevronLeft />
            </button>
            <h3 aria-live="polite">{label(month)}</h3>
            <button
              aria-label={t("下个月", "Next month")}
              disabled={month >= current}
              onClick={() => choose(shift(month, 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="qr-grid">
            {(zh
              ? Array.from("一二三四五六日")
              : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
            ).map((w) => (
              <small key={w}>{w}</small>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <span key={"blank" + i} />
            ))}
            {Array.from({ length: count }, (_, i) => {
              const day = month + "-" + pad(i + 1),
                items = list.filter((r) => r.day === day),
                row = items.find((r) => r.event.id === highlight) ?? items[0],
                both = new Set(items.map((r) => r.event.kind)).size > 1;
              const content = <b>{i + 1}</b>;
              return row ? (
                <button
                  key={day}
                  title={items
                    .map((r) => title(r.event.kind) + " " + r.time)
                    .join(", ")}
                  data-kind={both ? "both" : row.event.kind}
                  aria-current={today === day ? "date" : undefined}
                  data-highlight={row.event.id === highlight}
                  aria-label={
                    day +
                    " " +
                    items
                      .map((r) => title(r.event.kind) + " " + r.time)
                      .join(", ")
                  }
                  onClick={() => {
                    expand(true);
                    setFilter("all");
                    locate(row.event.id, "post-" + row.event.id);
                  }}
                >
                  {content}
                </button>
              ) : (
                <div
                  key={day}
                  aria-current={today === day ? "date" : undefined}
                >
                  {content}
                </div>
              );
            })}
            {Array.from(
              { length: (7 - ((offset + count) % 7)) % 7 },
              (_, i) => (
                <span key={"pad" + i} />
              ),
            )}
          </div>
        </div>
        <aside className="qr-key">
          <span>
            <i />
            {title("global_reset")}
          </span>
          {(activeTool === "codex" ||
            resets.some((r) => r.event.kind === "banked_grant")) && (
            <span title={t("需手动兑换", "Redeem manually")}>
              <i data-kind="banked_grant" />
              {title("banked_grant")}
            </span>
          )}
          <span>
            <i data-kind="today" />
            {t("今天", "Today")}
          </span>
        </aside>
        <small className="qr-meta">
          {list.length - grants}
          {t(" 次重置", " resets")}
          {grants > 0 && " · " + grants + t(" 张重置券", " banked")} ·{" "}
          {clock.zone} · {t("最近核验 ", "Reviewed ")}
          {reviewed}
        </small>
      </section>
      <div className="qr-tools">
        <section className="qr-panel qr-news">
          <div className="qr-split">
            <h2>
              <Radio />
              {t("官方动态", "Official updates")}
            </h2>
            <button
              className="qr-quiet"
              aria-controls="qr-all"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded
                ? t("收起", "Collapse")
                : t("查看全部", "View all") + " (" + toolEvents.length + ")"}
              {expanded ? <ChevronUp /> : <ChevronDown />}
            </button>
          </div>
          {preview ? (
            <div className="qr-preview">
              <span aria-hidden="true">
                {(preview.authorName ?? name).slice(0, 1)}
              </span>
              <div>
                <b>{preview.authorName ?? name}</b>
                {preview.authorHandle && " · @" + preview.authorHandle}
                <p>
                  {teaser.slice(0, 48).join("")}
                  {teaser.length > 48 ? "…" : ""}
                </p>
              </div>
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={preview.sources[0].url}
              >
                {t("查看原帖", "Source")}
                <ArrowUpRight />
              </a>
            </div>
          ) : (
            <p>{t("暂无已核验记录", "No verified updates")}</p>
          )}
        </section>
        <Timer key={activeTool} tool={activeTool} locale={locale} />
      </div>
      <section id="qr-all" hidden={!expanded}>
        <div className="qr-split">
          <h2>
            {t("官方原帖与公告", "Official posts and notices")} ·{" "}
            {toolEvents.length}
          </h2>
          <div className="qr-row">
            {[-1, 1].map((n) => (
              <button
                key={n}
                aria-label={
                  n < 0
                    ? t("上一条", "Previous post")
                    : t("下一条", "Next post")
                }
                onClick={() =>
                  feed.current?.scrollBy({
                    left:
                      n *
                      ((feed.current.querySelector("article")?.offsetWidth ??
                        300) +
                        16),
                    behavior: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? "instant"
                      : "smooth",
                  })
                }
              >
                {n < 0 ? <ChevronLeft /> : <ChevronRight />}
              </button>
            ))}
          </div>
        </div>
        <div className="qr-row">
          {filters.map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => {
                setFilter(k);
                feed.current?.scrollTo(0, 0);
              }}
            >
              {k === "all" ? t("全部", "All") : kinds[k][locale]} ·{" "}
              {k === "all"
                ? toolEvents.length
                : toolEvents.filter((e) => e.kind === k).length}
            </button>
          ))}
        </div>
        <div ref={feed} className="qr-feed">
          {visible.map((e) => {
            const row = resets.find((r) => r.event.id === e.id),
              gap = gaps.get(e.id) ?? 0;
            return (
              <Fragment key={e.id}>
                <article
                  className="qr-panel"
                  tabIndex={-1}
                  id={"post-" + e.id}
                  data-highlight={highlight === e.id}
                >
                  <div className="qr-split">
                    <strong>
                      {e.authorName ?? name}
                      {e.authorHandle && " · @" + e.authorHandle}
                    </strong>
                    <span className="qr-tag">{title(e.kind)}</span>
                  </div>
                  <small>
                    {e.id.endsWith("-rules-baseline")
                      ? t("规则收录", "Baseline added")
                      : t("公告", "Posted")}{" "}
                    · {local(e.announcedAtUtc)}
                  </small>
                  <h3>{e.title[locale]}</h3>
                  {e.evidenceQuote ? (
                    <blockquote lang="en">{e.evidenceQuote}</blockquote>
                  ) : (
                    <p>{e.summary[locale]}</p>
                  )}
                  <p>
                    {t("适用范围", "Scope")} · {e.scopeNote[locale]}
                  </p>
                  <div className="qr-row">
                    {e.sources.map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {s.url.startsWith("https://x.com/")
                          ? t("查看 X 原帖", "View on X") +
                            (e.sources.length > 1 ? " " + s.label : "")
                          : s.label}{" "}
                        ↗
                      </a>
                    ))}
                    {row && (
                      <button
                        onClick={() => {
                          choose(row.day.slice(0, 7));
                          locate(e.id, "reset-calendar");
                        }}
                      >
                        {t("在日历定位 ↑", "Show on calendar ↑")}
                      </button>
                    )}
                  </div>
                </article>
                {filter === "all" && gap >= 5 && (
                  <div className="qr-gap">
                    {gap}
                    {t(" 天没有重置", "d without reset")}
                  </div>
                )}
              </Fragment>
            );
          })}
          {!visible.length && (
            <p role="status">
              {t("暂无已核验记录", "No verified events")}{" "}
              <button onClick={() => setFilter("all")}>
                {t("重置筛选", "Reset filters")}
              </button>
            </p>
          )}
        </div>
      </section>
      <section className="qr-panel qr-faq">
        <h2>
          <CircleHelp />
          {t("常见问题", "Frequently asked questions")}
        </h2>
        {[
          [
            t(
              "有固定的全局重置时间吗？",
              "Is there a fixed global reset schedule?",
            ),
            t(
              "没有固定时间。历史间隔不能预测下一次重置。",
              "No. Past intervals cannot predict the next reset. ",
            ) + stats,
          ],
          ...(activeTool === "codex"
            ? [
                [
                  t(
                    "我的 5 小时与周额度何时刷新？",
                    "When do my five-hour and weekly windows refresh?",
                  ),
                  t(
                    "在 /usage 查看各窗口的恢复时间。个人倒计时只记录你输入的时长。",
                    "Check /usage for each window. The local timer tracks only the duration you enter.",
                  ),
                ],
                [
                  t(
                    "自动重置与重置券有什么区别？",
                    "How do automatic and banked resets differ?",
                  ),
                  t(
                    "自动重置直接刷新指定额度。至少一项覆盖额度剩余低于 80% 时，可在 /usage 选择 Redeem reset 兑换券。",
                    "Automatic resets apply directly. When a covered allowance has less than 80% left, choose Redeem reset in /usage.",
                  ),
                ],
                [
                  t("重置券会过期吗？", "Do banked resets expire?"),
                  t(
                    "会。请查看用量页中的到期时间，过期前使用。",
                    "Yes. Check the expiry in Usage and redeem before that date.",
                  ),
                ],
                [
                  t(
                    "为什么我的额度没变？",
                    "Why did my balance stay the same?",
                  ),
                  t(
                    "核对公告档位、额度类型和到账时间。发券后还需兑换。",
                    "Check eligibility, covered limits and rollout timing. Banked resets require redemption.",
                  ),
                ],
                [
                  t("哪些账户能购买即时重置？", "Who can buy instant resets?"),
                  t(
                    "部分 Plus 和 Pro 个人账户可购买，购买后立即生效。",
                    "Selected personal Plus and Pro accounts can buy an immediate reset.",
                  ),
                ],
              ]
            : [
                [
                  t(
                    "Free、Plus 和 Pro、Ultra 刷新周期有何区别？",
                    "How often do Free, Plus, Pro and Ultra refresh?",
                  ),
                  t(
                    "Free 和 AI Plus 按周刷新。AI Pro 和 Ultra 每 5 小时刷新，达到周上限后需等下周。",
                    "Free and AI Plus refresh weekly. Pro and Ultra refresh every five hours until the weekly cap.",
                  ),
                ],
                [
                  t(
                    "什么是模型组共享上限？",
                    "How do model groups share limits?",
                  ),
                  t(
                    "同组模型共用额度。用 agy usage --json 查看分组用量。",
                    "Models in one group share a cap. Run agy usage --json to see group usage.",
                  ),
                ],
                [
                  t(
                    "如何使用 AI Credits 支付超额用量？",
                    "How can I use AI Credits for overages?",
                  ),
                  t(
                    "Pro 和 Ultra 用户在 /config 开启 Use AI Credits，超额时会消耗点数。",
                    "On Pro or Ultra, enable Use AI Credits in /config. Overages consume credits.",
                  ),
                ],
              ]),
        ].map(([q, a], i) => (
          <details key={q} open={i === 0}>
            <summary>
              {q}
              <ChevronDown />
              <ChevronUp />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <Price price={prices[activeTool]} tool={activeTool} locale={locale} />
    </>
  );
}
