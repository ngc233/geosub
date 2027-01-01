"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import PublicIcon, { type PublicIconName } from "./PublicIcon";
import PartnerTrackedLink from "./PartnerTrackedLink";
import { getTimezoneTone } from "../lib/public-state-tones";
import type { IpIntelligenceRecord, IpRiskAssessment } from "../lib/ip-risk-evaluator";
import {
  appendPartnerUtmParams,
  type IpPartnerRecommendation,
} from "../lib/partner-links";
import {
  formatIpDiagnosticShare,
  getIpShareFacts,
  getStoreRegionHref,
  getStoreRegionName,
  storeRegionCaveat,
  targetStoreRegions,
  type TargetStoreRegion,
} from "../lib/ip-diagnostic-share";

interface IpCheckApiResponse {
  checkedAt: string;
  isCustomQuery?: boolean;
  clientTimezone?: string | null;
  intelligence: IpIntelligenceRecord;
  assessment: IpRiskAssessment;
}

interface IpCheckErrorState {
  code: string;
  target: string | null;
  message: string;
}

function getLocalizedErrorMessage(code: string | undefined, isEn: boolean): string {
  switch (code) {
    case "invalid_ip":
      return isEn
        ? "Please enter a valid public IPv4 or IPv6 address (private, loopback, and reserved ranges are not supported)."
        : "请输入有效的公网 IPv4 或 IPv6 地址（不支持内网、回环或保留地址段）。";
    case "rate_limited":
      return isEn
        ? "Too many IP check requests in a short time. Please wait a minute and try again."
        : "短时间内检测请求过多，请稍等 1 分钟后再试。";
    case "ip_check_failed":
      return isEn
        ? "The IP check service is temporarily unavailable. Please retry in a moment."
        : "IP 检测服务暂时不可用，请稍后重试。";
    default:
      return isEn
        ? "Unable to reach the IP check endpoint right now. Please retry."
        : "暂时无法连接检测接口，请点击「重试」再试一次。";
  }
}

const SOURCE_LABELS: Record<IpIntelligenceRecord["source"], { zh: string; en: string }> = {
  "ipapi.is": { zh: "ipapi.is", en: "ipapi.is" },
  "ip-api": { zh: "ip-api.com", en: "ip-api.com" },
  "ipwho.is": { zh: "ipwho.is（备用）", en: "ipwho.is (fallback)" },
  "ipapi.co": { zh: "ipapi.co（备用）", en: "ipapi.co (fallback)" },
  "headers-fallback": { zh: "仅请求头", en: "Headers only" },
};

const SCENARIO_NAMES: Record<"ai" | "payment" | "streaming", { zh: string; en: string }> = {
  ai: { zh: "ChatGPT / Claude", en: "ChatGPT / Claude" },
  payment: { zh: "跨区绑卡与商店", en: "Cross-region Billing" },
  streaming: { zh: "流媒体解锁参考", en: "Streaming Access" },
};

const shareUi = {
  zh: {
    heading: "订阅商店地区核对",
    target: "目标商店地区（可选）",
    noTarget: "未选择",
    country: "出口国家或地区",
    timezone: "浏览器与出口时区",
    network: "ASN 与网络类型",
    unknown: "未知",
    prices: "查看订阅价格",
    countryPrices: (region: string) => `查看${region}的订阅价格`,
    copy: "复制脱敏诊断摘要",
    idle: "",
    copying: "正在复制…",
    copied: "已复制脱敏诊断摘要。",
    unavailable: "当前浏览器无法使用剪贴板。",
    failed: "复制失败，请检查浏览器的剪贴板权限后重试。",
  },
  en: {
    heading: "Subscription store region check",
    target: "Target store region (optional)",
    noTarget: "None selected",
    country: "Exit country or region",
    timezone: "Browser and exit time zones",
    network: "ASN and network type",
    unknown: "Unknown",
    prices: "Browse subscription prices",
    countryPrices: (region: string) => `View subscription prices for ${region}`,
    copy: "Copy masked diagnostic summary",
    idle: "",
    copying: "Copying…",
    copied: "Masked diagnostic summary copied.",
    unavailable: "Clipboard access is unavailable in this browser.",
    failed: "Copy failed. Check clipboard permissions and try again.",
  },
} as const;

function IpShareCard({
  intelligence,
  assessment,
  isCustomQuery,
  locale,
}: {
  intelligence: IpIntelligenceRecord;
  assessment: IpRiskAssessment;
  isCustomQuery: boolean;
  locale: "zh" | "en";
}) {
  const [target, setTarget] = useState<TargetStoreRegion | null>(null);
  const [copyStatus, setCopyStatus] = useState<
    "idle" | "copying" | "copied" | "failed" | "unavailable"
  >("idle");
  const copyAttempt = useRef(0);
  const copy = shareUi[locale];
  const facts = getIpShareFacts(intelligence, assessment, isCustomQuery, locale, target);
  const pricingHref = target ? getStoreRegionHref(locale, target) : null;

  function selectTarget(value: string) {
    copyAttempt.current++;
    setCopyStatus("idle");
    setTarget(targetStoreRegions.find((code) => code === value) ?? null);
  }

  async function copySummary() {
    const attempt = ++copyAttempt.current;
    try {
      if (!navigator.clipboard?.writeText) {
        setCopyStatus("unavailable");
        return;
      }
      setCopyStatus("copying");
      await navigator.clipboard.writeText(formatIpDiagnosticShare(intelligence, assessment, isCustomQuery, locale, target));
      if (attempt === copyAttempt.current) setCopyStatus("copied");
    } catch {
      if (attempt === copyAttempt.current) setCopyStatus("failed");
    }
  }

  return (
    <section
      className="gs-ip-share-card"
      data-gs-ui="card"
      data-ip-share-card
      aria-labelledby="ip-store-heading"
    >
      <div className="gs-ip-share-head">
        <h2 id="ip-store-heading">{copy.heading}</h2>
        <div className="gs-ip-target-field">
          <label htmlFor="ip-target-store">{copy.target}</label>
          <select
            id="ip-target-store"
            data-gs-ui="select"
            value={target ?? ""}
            onChange={(event) => selectTarget(event.currentTarget.value)}
          >
            <option value="">{copy.noTarget}</option>
            {targetStoreRegions.map((code) => (
              <option key={code} value={code}>
                {getStoreRegionName(code, locale)} ({code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <dl className="gs-ip-share-facts">
        <div data-ip-fact="country">
          <dt>{copy.country}</dt>
          <dd>
            {facts.countryCode ?? copy.unknown}
            {facts.countryCode && facts.matchLabel && ` · ${facts.matchLabel}`}
          </dd>
        </div>
        <div data-ip-fact="timezone">
          <dt>{copy.timezone}</dt>
          <dd>{facts.timezoneLabel}</dd>
        </div>
        <div data-ip-fact="network">
          <dt>{copy.network}</dt>
          <dd>
            {facts.asn} · {facts.networkLabel}
          </dd>
        </div>
      </dl>

      <p className="gs-ip-store-caveat">{storeRegionCaveat[locale]}</p>

      <div className="gs-ip-share-actions">
        <button type="button" data-gs-ui="button" data-ip-copy onClick={copySummary}>
          <PublicIcon name="Copy" size={16} />
          <span>{copy.copy}</span>
        </button>
        {target && pricingHref && (
          <a href={pricingHref} className="gs-ip-store-link">
            <span>
              {pricingHref.includes("/countries/")
                ? copy.countryPrices(getStoreRegionName(target, locale))
                : copy.prices}
            </span>
            <PublicIcon name="ArrowRight" size={16} />
          </a>
        )}
      </div>
      <p role="status" aria-live="polite" aria-atomic="true" data-ip-copy-status>
        {copy[copyStatus]}
      </p>
    </section>
  );
}

export default function IpCheckClient({
  locale,
  partner,
}: {
  locale: "zh" | "en";
  partner: IpPartnerRecommendation;
}) {
  const isEn = locale === "en";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<IpCheckErrorState | null>(null);
  const [data, setData] = useState<IpCheckApiResponse | null>(null);
  const [inputIp, setInputIp] = useState("");
  const [invalidInput, setInvalidInput] = useState(false);
  const [copyIpStatus, setCopyIpStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [queryTarget, setQueryTarget] = useState<{ ip: string | null; nonce: number }>({
    ip: null,
    nonce: 0,
  });
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const resetCopyIpFeedback = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopyIpStatus("idle");
  }, []);

  const handleSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (loading) return;
      const trimmed = inputIp.trim();
      resetCopyIpFeedback();
      setInvalidInput(false);
      setLoading(true);
      setError(null);
      setInputIp(trimmed);
      setQueryTarget((prev) => ({
        ip: trimmed || null,
        nonce: prev.nonce + 1,
      }));
    },
    [inputIp, loading, resetCopyIpFeedback],
  );

  const handleCheckSelf = useCallback(() => {
    if (loading) return;
    setInputIp("");
    setInvalidInput(false);
    resetCopyIpFeedback();
    setLoading(true);
    setError(null);
    setQueryTarget((prev) => ({
      ip: null,
      nonce: prev.nonce + 1,
    }));
  }, [loading, resetCopyIpFeedback]);

  const handleRetry = useCallback(() => {
    if (loading) return;
    resetCopyIpFeedback();
    setInvalidInput(false);
    setLoading(true);
    setError(null);
    setQueryTarget((prev) => ({
      ip: prev.ip,
      nonce: prev.nonce + 1,
    }));
  }, [loading, resetCopyIpFeedback]);

  const handleCopyIp = useCallback(
    async (ipValue: string) => {
      if (!ipValue) return;
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error("clipboard_unavailable");
        }
        await navigator.clipboard.writeText(ipValue);
        setCopyIpStatus("copied");
        setLiveAnnouncement(isEn ? "IP address copied." : "已复制 IP 地址。");
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopyIpStatus("idle");
        }, 2000);
      } catch {
        setCopyIpStatus("failed");
        setLiveAnnouncement(
          isEn
            ? "Could not copy IP address automatically. Please select and copy it manually."
            : "无法自动复制 IP 地址，请手动选中复制。",
        );
      }
    },
    [isEn],
  );

  useEffect(() => {
    const controller = new AbortController();

    async function fetchIpCheck() {
      let detectedTz: string | null = null;
      try {
        detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
      } catch {
        detectedTz = null;
      }

      try {
        const params = new URLSearchParams();
        if (queryTarget.ip) {
          params.set("ip", queryTarget.ip);
        } else if (detectedTz) {
          params.set("tz", detectedTz);
        }
        const query = params.toString() ? `?${params.toString()}` : "";
        const response = await fetch(`/api/ip-check${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        const contentType = response.headers.get("content-type") ?? "";
        const isJson = contentType.includes("application/json");

        if (!isJson) {
          if (!controller.signal.aborted) {
            const code = response.status === 429 ? "rate_limited" : "ip_check_failed";
            const message = getLocalizedErrorMessage(code, isEn);
            setData(null);
            setInvalidInput(false);
            setError({ code, target: queryTarget.ip, message });
            setLoading(false);
          }
          return;
        }

        const payload = (await response.json()) as IpCheckApiResponse & {
          error?: string;
        };

        if (!response.ok) {
          if (!controller.signal.aborted) {
            const code = payload.error ?? (response.status >= 500 ? "ip_check_failed" : "request_failed");
            const message = getLocalizedErrorMessage(code, isEn);
            setData(null);
            setInvalidInput(code === "invalid_ip");
            setError({ code, target: queryTarget.ip, message });
            setLoading(false);
          }
          return;
        }

        if (!controller.signal.aborted) {
          setData(payload);
          setInvalidInput(false);
          setError(null);
          setLiveAnnouncement(
            isEn
              ? `Check complete: ${payload.assessment.riskLabelEn}`
              : `检测完成：${payload.assessment.riskLabelZh}`,
          );
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          const message = getLocalizedErrorMessage("network_error", isEn);
          setData(null);
          setInvalidInput(false);
          setError({ code: "network_error", target: queryTarget.ip, message });
          setLoading(false);
        }
      }
    }

    void fetchIpCheck();
    return () => controller.abort();
  }, [queryTarget, isEn]);

  const intelligence = data?.intelligence;
  const assessment = data?.assessment;
  const isCustomQuery = Boolean(data?.isCustomQuery);
  const riskLevel = assessment?.riskLevel ?? "unknown";
  const isElevated = !loading && !error && (riskLevel === "high" || riskLevel === "medium");
  const hasPublicIp = Boolean(intelligence?.ip);
  const signals = isEn ? assessment?.signalsEn ?? [] : assessment?.signalsZh ?? [];

  const verdictIconName: PublicIconName =
    riskLevel === "low"
      ? "ShieldCheck"
      : riskLevel === "high"
        ? "ShieldAlert"
        : riskLevel === "medium"
          ? "AlertTriangle"
          : "Info";

  const tzTone = getTimezoneTone({ loading, isCustomQuery, assessment });

  const locationText = intelligence
    ? [intelligence.country, intelligence.city].filter(Boolean).join(" · ") ||
      (intelligence.countryCode ?? (isEn ? "Unavailable" : "未知"))
    : "—";

  const formattedCheckedAt = (() => {
    if (!data?.checkedAt) return "—";
    try {
      return new Intl.DateTimeFormat(isEn ? "en-US" : "zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date(data.checkedAt));
    } catch {
      return "—";
    }
  })();

  const meterFraction =
    assessment?.score !== null && assessment?.score !== undefined
      ? Math.max(0.04, Math.min(1, assessment.score / 100))
      : 0;

  return (
    <div className="gs-ip-workspace" data-ip-check-panel>
      <div className="gs-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <form className="gs-ip-query-bar" onSubmit={handleSubmit} noValidate>
        <div className="gs-ip-input-wrap">
          <label htmlFor="ip-check-input" className="gs-sr-only">
            {isEn
              ? "Enter any public IPv4 or IPv6 address"
              : "输入任意公网 IPv4 或 IPv6 地址"}
          </label>
          <input
            id="ip-check-input"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            data-gs-ui="input"
            data-has-clear={Boolean(inputIp) || undefined}
            className="gs-ip-query-input"
            aria-invalid={invalidInput || undefined}
            aria-describedby={error ? "ip-check-error-msg" : undefined}
            value={inputIp}
            onChange={(event) => {
              setInputIp(event.target.value);
              if (invalidInput) setInvalidInput(false);
            }}
            placeholder={
              isEn
                ? "Enter IPv4 / IPv6 (blank = your IP)"
                : "输入任意公网 IPv4 / IPv6（留空测本机出口）"
            }
          />
          {inputIp && (
            <button
              type="button"
              className="gs-ip-clear-btn"
              aria-label={isEn ? "Clear IP input" : "清空输入"}
              onClick={() => {
                setInputIp("");
                setInvalidInput(false);
              }}
            >
              <PublicIcon name="X" size={16} />
            </button>
          )}
        </div>
        <div className="gs-ip-query-actions">
          <button
            type="submit"
            data-gs-ui="button"
            data-gs-variant="primary"
            className="gs-ip-submit-btn"
            disabled={loading}
          >
            <PublicIcon
              name="RefreshCw"
              size={16}
              className={loading ? "gs-ip-spin" : undefined}
            />
            <span>
              {inputIp.trim() && (Boolean(error) || inputIp.trim() !== queryTarget.ip)
                ? isEn
                  ? "Check IP"
                  : "查询 IP"
                : isEn
                  ? "Re-check"
                  : "重新检测"}
            </span>
          </button>
          {!error && isCustomQuery && (
            <button
              type="button"
              data-gs-ui="button"
              onClick={handleCheckSelf}
              disabled={loading}
            >
              <span>{isEn ? "Check my IP" : "测本机 IP"}</span>
            </button>
          )}
        </div>
      </form>

      {loading ? (
        <div
          className="gs-ip-skeleton-shell"
          role="status"
          aria-busy="true"
        >
          <span className="gs-sr-only">
            {isEn ? "Inspecting network exit..." : "正在检测网络出口..."}
          </span>
          <div className="gs-ip-workbench">
            <div data-gs-ui="card" className="gs-ip-verdict-card gs-ip-skeleton-card">
              <div className="gs-ip-skeleton-line" data-size="lg" />
              <div className="gs-ip-skeleton-box" />
              <div className="gs-ip-skeleton-line" data-size="md" />
              <div className="gs-ip-skeleton-line" data-size="sm" />
            </div>
            <div data-gs-ui="card" className="gs-ip-facts-card gs-ip-skeleton-card">
              <div className="gs-ip-skeleton-line" data-size="sm" />
              <div className="gs-ip-skeleton-row" />
              <div className="gs-ip-skeleton-row" />
              <div className="gs-ip-skeleton-row" />
              <div className="gs-ip-skeleton-row" />
              <div className="gs-ip-skeleton-row" />
              <div className="gs-ip-skeleton-row" />
            </div>
          </div>
          <div className="gs-ip-scenarios">
            <div className="gs-ip-scenario-card gs-ip-skeleton-scenario" />
            <div className="gs-ip-scenario-card gs-ip-skeleton-scenario" />
            <div className="gs-ip-scenario-card gs-ip-skeleton-scenario" />
          </div>
          <div data-gs-ui="card" className="gs-ip-skeleton-share" />
        </div>
      ) : error ? (
        <section
          data-gs-ui="card"
          className="gs-ip-error-card"
          role="alert"
        >
          <div className="gs-ip-error-head">
            <PublicIcon name="AlertTriangle" size={20} className="gs-ip-error-icon" />
            <div>
              <h2>{isEn ? "Unable to inspect this IP" : "无法查询该 IP"}</h2>
              {error.target && (
                <p className="gs-ip-error-target">
                  {isEn ? "Requested input: " : "查询内容："}
                  <code>{error.target}</code>
                </p>
              )}
            </div>
          </div>
          <p id="ip-check-error-msg" className="gs-ip-error-message">
            {error.message}
          </p>
          <div className="gs-ip-error-actions">
            {error.code !== "invalid_ip" && (
              <button
                type="button"
                data-gs-ui="button"
                data-gs-variant="primary"
                onClick={handleRetry}
              >
                <PublicIcon name="RefreshCw" size={16} />
                <span>{isEn ? "Retry" : "重试"}</span>
              </button>
            )}
            <button
              type="button"
              data-gs-ui="button"
              onClick={handleCheckSelf}
            >
              <span>{isEn ? "Check my IP" : "测本机 IP"}</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="gs-ip-workbench">
            <section data-gs-ui="card" className="gs-ip-verdict-card">
              <div className="gs-ip-address-row">
                <div className="gs-ip-address-group">
                  <p className="gs-ip-address" data-empty={!hasPublicIp || undefined}>
                    {hasPublicIp
                      ? intelligence?.ip
                      : isEn
                        ? "Undetected"
                        : "未识别"}
                  </p>
                  {hasPublicIp && (
                    <button
                      type="button"
                      data-gs-ui="icon-button"
                      className="gs-ip-copy-btn"
                      aria-label={
                        copyIpStatus === "copied"
                          ? isEn
                            ? "IP address copied"
                            : "已复制 IP 地址"
                          : isEn
                            ? "Copy IP address"
                            : "复制 IP 地址"
                      }
                      title={
                        copyIpStatus === "copied"
                          ? isEn
                            ? "Copied"
                            : "已复制"
                          : isEn
                            ? "Copy IP"
                            : "复制 IP"
                      }
                      onClick={() => void handleCopyIp(intelligence?.ip ?? "")}
                    >
                      <PublicIcon
                        name={copyIpStatus === "copied" ? "Check" : "Copy"}
                        size={16}
                      />
                    </button>
                  )}
                  {copyIpStatus === "failed" && (
                    <span className="gs-ip-copy-fallback">
                      {isEn ? "Copy manually" : "请手动复制"}
                    </span>
                  )}
                </div>

                <div className="gs-ip-tags">
                  {intelligence && intelligence.ipVersion !== "unknown" && (
                    <span data-gs-ui="tag">{intelligence.ipVersion}</span>
                  )}
                  <span data-gs-ui="tag">
                    {isCustomQuery
                      ? isEn
                        ? "Custom IP"
                        : "自定义查询"
                      : isEn
                        ? "Your Exit"
                        : "本机出口"}
                  </span>
                </div>
              </div>

              <div className="gs-ip-verdict" data-level={riskLevel}>
                <div className="gs-ip-verdict-head">
                  <span className="gs-ip-verdict-badge" data-level={riskLevel}>
                    <PublicIcon name={verdictIconName} size={16} className="gs-ip-verdict-icon" />
                    <strong className="gs-ip-verdict-title">
                      {assessment
                        ? isEn
                          ? assessment.riskLabelEn
                          : assessment.riskLabelZh
                        : isEn
                          ? "Unavailable"
                          : "暂不可用"}
                    </strong>
                  </span>
                  {assessment && assessment.score !== null && (
                    <span className="gs-ip-score">
                      <span className="gs-ip-score-label">
                        {isEn ? "Risk score" : "风险分"}
                      </span>
                      <strong>{assessment.score}</strong>
                      <span>/ 100</span>
                    </span>
                  )}
                </div>

                {assessment && assessment.score !== null && (
                  <div
                    className="gs-ip-meter"
                    role="meter"
                    aria-label={
                      isEn
                        ? "Estimated IP risk score (higher means higher risk)"
                        : "IP 风险评估分值（数值越高风险越高）"
                    }
                    aria-valuenow={assessment.score}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span
                      className="gs-ip-meter-fill"
                      data-level={riskLevel}
                      style={{ "--gs-fraction": meterFraction } as React.CSSProperties}
                    />
                  </div>
                )}

                <p className="gs-ip-verdict-summary">
                  {assessment
                    ? isEn
                      ? assessment.summaryEn
                      : assessment.summaryZh
                    : ""}
                </p>
              </div>

              {signals.length > 0 && (
                <div className="gs-ip-signals">
                  <h2 className="gs-ip-block-title">
                    {isEn ? "Assessment Evidence" : "判定依据"}
                  </h2>
                  <ul className="gs-ip-signals-list">
                    {signals.map((signal) => (
                      <li key={signal}>{signal}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section
              data-gs-ui="card"
              className="gs-ip-facts-card"
              aria-labelledby="ip-facts-title"
            >
              <div className="gs-ip-facts-head">
                <h2 id="ip-facts-title" className="gs-ip-block-title">
                  {isEn ? "Network Facts" : "网络属性与核对"}
                </h2>
                {data?.checkedAt && (
                  <time dateTime={data.checkedAt} className="gs-ip-checked-at">
                    {isEn ? `Checked ${formattedCheckedAt}` : `检测于 ${formattedCheckedAt}`}
                  </time>
                )}
              </div>

              <dl className="gs-ip-facts-list">
                <div className="gs-ip-fact-row">
                  <dt>{isEn ? "Region" : "归属地区"}</dt>
                  <dd>
                    {locationText}
                    {intelligence?.countryCode && !locationText.includes(intelligence.countryCode)
                      ? ` (${intelligence.countryCode})`
                      : ""}
                  </dd>
                </div>

                <div className="gs-ip-fact-row">
                  <dt>ASN</dt>
                  <dd className="gs-ip-mono">
                    {intelligence?.asn || (isEn ? "Unavailable" : "未知")}
                  </dd>
                </div>

                <div className="gs-ip-fact-row">
                  <dt>{isEn ? "Provider" : "运营商 / 组织"}</dt>
                  <dd>
                    {intelligence?.org ||
                      intelligence?.isp ||
                      (isEn ? "Unavailable" : "未知")}
                  </dd>
                </div>

                <div className="gs-ip-fact-row">
                  <dt>{isEn ? "Network Type" : "网络类型"}</dt>
                  <dd>
                    {assessment
                      ? isEn
                        ? assessment.networkTypeLabelEn
                        : assessment.networkTypeLabelZh
                      : isEn
                        ? "Unavailable"
                        : "未知"}
                  </dd>
                </div>

                <div className="gs-ip-fact-row">
                  <dt>{isEn ? "Timezone Check" : "时区核对"}</dt>
                  <dd className="gs-ip-tz-cell" data-tone={tzTone}>
                    <span>
                      {isEn ? "IP: " : "出口："}
                      <strong>{intelligence?.timezone || (isEn ? "Unknown" : "未知")}</strong>
                    </span>
                    {!isCustomQuery && data?.clientTimezone && (
                      <span>
                        {isEn ? "Device: " : "本地："}
                        <strong>{data.clientTimezone}</strong>
                      </span>
                    )}
                    {!isCustomQuery &&
                      assessment?.timezoneConsistent !== null &&
                      assessment?.timezoneConsistent !== undefined && (
                        <span
                          className="gs-ip-status-pill"
                          data-status={assessment.timezoneConsistent ? "good" : "warning"}
                        >
                          {assessment.timezoneConsistent
                            ? isEn
                              ? "Matched"
                              : "已一致"
                            : isEn
                              ? "Mismatch"
                              : "不一致"}
                        </span>
                      )}
                  </dd>
                </div>

                <div className="gs-ip-fact-row">
                  <dt>{isEn ? "Intel Source" : "情报来源"}</dt>
                  <dd>
                    {intelligence
                      ? isEn
                        ? (SOURCE_LABELS[intelligence.source]?.en ?? intelligence.source)
                        : (SOURCE_LABELS[intelligence.source]?.zh ?? intelligence.source)
                      : "—"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {assessment && (
            <section className="gs-ip-scenarios-section" aria-labelledby="ip-scenarios-title">
              <h2 id="ip-scenarios-title" className="gs-sr-only">
                {isEn ? "Scenario Suitability" : "常见场景适用性参考"}
              </h2>
              <div className="gs-ip-scenarios">
                {assessment.scenarios.map((scenario) => {
                  const detail = isEn ? scenario.detailEn : scenario.detailZh;
                  return (
                    <article key={scenario.id} className="gs-ip-scenario-card">
                      <div className="gs-ip-scenario-head">
                        <h3>
                          {isEn
                            ? (SCENARIO_NAMES[scenario.id]?.en ?? scenario.titleEn ?? scenario.id)
                            : (SCENARIO_NAMES[scenario.id]?.zh ?? scenario.titleZh ?? scenario.id)}
                        </h3>
                        <span className="gs-ip-status-pill" data-status={scenario.status}>
                          {isEn ? scenario.labelEn : scenario.labelZh}
                        </span>
                      </div>
                      {detail && <p>{detail}</p>}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {!loading && !error && intelligence && assessment && (
        <IpShareCard
          key={locale}
          locale={locale}
          intelligence={intelligence}
          assessment={assessment}
          isCustomQuery={isCustomQuery}
        />
      )}

      <aside
        data-gs-ui="card"
        className="gs-ip-partner-row"
        aria-labelledby="ip-partner-heading"
      >
        <div className="gs-ip-partner-copy">
          <strong id="ip-partner-heading">
            {isElevated
              ? isEn
                ? "Elevated risk detected? Switch to a low-contention US VPN"
                : "当前出口风险偏高？换用少人共享美区 VPN 更稳"
              : isEn
                ? "Need a stable low-contention Los Angeles VPN?"
                : "需要更稳的洛杉矶原生低复用 VPN？"}
          </strong>
          <span>{isEn ? partner.badgeEn : partner.badgeZh}</span>
        </div>

        <PartnerTrackedLink
          href={appendPartnerUtmParams(partner.url, "ip_check_bottom")}
          placement="ip_check_bottom"
          buttonKey="ip_check_bottom_partner_cta"
          eventName="IP Partner Click (Bottom Card)"
          target="_blank"
          rel="sponsored noopener noreferrer"
          data-gs-ui="button"
          data-gs-variant="primary"
        >
          <span>{isEn ? "Get US VPN (From CNY ¥19.9)" : "获取美区 VPN（券后 ¥19.9 起）"}</span>
          <PublicIcon name="ExternalLink" size={16} />
        </PartnerTrackedLink>
      </aside>
    </div>
  );
}
