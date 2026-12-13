"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { Locale, Tool, QuotaResetEvent } from "../lib/quota-reset-tracker";

type Kind = QuotaResetEvent["kind"];
export function Timeline({
  filters,
  items,
  locale,
}: {
  filters: Record<Kind | "all", string>;
  items: { id: string; kind: Kind; card: ReactNode }[];
  locale: Locale;
}) {
  const [filter, setFilter] = useState<Kind | "all">("all");
  const visible = items.filter((i) => filter === "all" || i.kind === filter);
  return (
    <>
      <div className="qr-row">
        {(Object.keys(filters) as (Kind | "all")[]).map((k) => (
          <button
            key={k}
            data-gs-ui="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
          >
            {filters[k]}
          </button>
        ))}
      </div>
      {visible.map((i) => (
        <div key={i.id}>{i.card}</div>
      ))}
      {!visible.length && (
        <p role="status">
          {locale === "zh"
            ? "该分类暂无已核验记录。"
            : "No verified records in this category. "}
          <button data-gs-ui="button" onClick={() => setFilter("all")}>
            {locale === "zh" ? "重置筛选" : "Reset filters"}
          </button>
        </p>
      )}
    </>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
export function Timer({ tool, locale }: { tool: Tool; locale: Locale }) {
  const key = "geosub_quota_timer_v1:" + tool;
  const zh = locale === "zh";
  const [end, setEnd] = useState(0),
    [now, setNow] = useState(0),
    [edit, setEdit] = useState(true);
  const [feedback, setFeedback] = useState(""),
    [storageError, setStorageError] = useState(false);
  useEffect(() => {
    function restore() {
      try {
        const saved = Number(localStorage.getItem(key));
        const valid =
          Number.isSafeInteger(saved) && saved > 0 && saved <= 8640000000000000;
        setEnd(valid ? saved : 0);
        setEdit(!valid);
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
    setEdit(!target);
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
    <section data-gs-ui="card" className="qr-panel">
      <h2>{zh ? "我的额度倒计时" : "My quota timer"}</h2>
      <div role="timer">
        {end
          ? [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
              .map(pad)
              .join(" : ")
          : "-- : -- : --"}
      </div>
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
      ) : (
        <p>
          {zh
            ? "填入用量面板的剩余时间，仅保存在此浏览器。"
            : "Enter the time left in your usage panel. Saved in this browser only."}
        </p>
      )}
      {edit ? (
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
          {end > 0 && (
            <button
              type="button"
              data-gs-ui="button"
              onClick={() => setEdit(false)}
            >
              {zh ? "取消" : "Cancel"}
            </button>
          )}
        </form>
      ) : (
        <div className="qr-row">
          <button data-gs-ui="button" onClick={() => setEdit(true)}>
            {zh ? "修改" : "Edit"}
          </button>
          <button data-gs-ui="button" onClick={() => save(0)}>
            {zh ? "清除" : "Clear"}
          </button>
        </div>
      )}
      <div className="qr-row">
        {(tool === "codex"
          ? ["/usage"]
          : ["agy usage", "agy usage --json"]
        ).map((cmd) => (
          <button data-gs-ui="button" key={cmd} onClick={() => copy(cmd)}>
            {zh ? "复制 " : "Copy "}
            <code>{cmd}</code>
          </button>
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

type Mode = "manual" | "active" | "delayed";
export function MonitorBadge({
  initial,
  labels,
  expires,
}: {
  initial: Mode;
  labels: Record<Mode, string>;
  expires: number;
}) {
  const [expired, setExpired] = useState<number | null>(null);
  useEffect(() => {
    if (initial !== "active") return;
    const check = () => {
      if (Date.now() > expires) setExpired(expires);
    };
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [expires, initial]);
  const mode =
    initial === "active" && expired === expires ? "delayed" : initial;
  return (
    <span className="qr-tag" data-mode={mode}>
      {labels[mode]}
    </span>
  );
}
