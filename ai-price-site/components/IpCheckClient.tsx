"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Copy, RefreshCw } from "lucide-react";
import PublicIcon from "./PublicIcon";
import PartnerTrackedLink from "./PartnerTrackedLink";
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
  intelligence: IpIntelligenceRecord;
  assessment: IpRiskAssessment;
}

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

function IpShareCard({ intelligence, assessment, isCustomQuery, locale }: {
  intelligence: IpIntelligenceRecord;
  assessment: IpRiskAssessment;
  isCustomQuery: boolean;
  locale: "zh" | "en";
}) {
  const [target, setTarget] = useState<TargetStoreRegion | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copying" | "copied" | "failed" | "unavailable">("idle");
  const copyAttempt = useRef(0);
  const copy = shareUi[locale];
  const facts = getIpShareFacts(intelligence, assessment, isCustomQuery, locale, target);
  const pricingHref = target ? getStoreRegionHref(locale, target) : null;

  function selectTarget(value: string) {
    copyAttempt.current++;
    setCopyStatus("idle");
    setTarget(targetStoreRegions.find(code => code === value) ?? null);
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
      // A different target or a newer copy request owns the current feedback.
      if (attempt === copyAttempt.current) setCopyStatus("copied");
    } catch {
      if (attempt === copyAttempt.current) setCopyStatus("failed");
    }
  }

  return (
    <section className="gs-ip-share-card" data-gs-ui="card" data-ip-share-card aria-labelledby="ip-store-heading">
      <h2 id="ip-store-heading">{copy.heading}</h2>
      <div className="gs-ip-target-field">
        <label htmlFor="ip-target-store">{copy.target}</label>
        <select id="ip-target-store" data-gs-ui="select" value={target ?? ""}
          onChange={event => selectTarget(event.currentTarget.value)}>
          <option value="">{copy.noTarget}</option>
          {targetStoreRegions.map(code => (
            <option key={code} value={code}>{getStoreRegionName(code, locale)} ({code})</option>
          ))}
        </select>
      </div>
      <dl className="gs-ip-share-facts">
        <div data-ip-fact="country">
          <dt>{copy.country}</dt>
          <dd>{facts.countryCode ?? copy.unknown}{facts.countryCode && facts.matchLabel && ` · ${facts.matchLabel}`}</dd>
        </div>
        <div data-ip-fact="timezone">
          <dt>{copy.timezone}</dt>
          <dd>{facts.timezoneLabel}</dd>
        </div>
        <div data-ip-fact="network">
          <dt>{copy.network}</dt>
          <dd>{facts.asn} · {facts.networkLabel}</dd>
        </div>
      </dl>
      <p className="gs-ip-store-caveat">{storeRegionCaveat[locale]}</p>
      <div className="gs-ip-share-actions">
        <button type="button" data-gs-ui="button" data-ip-copy onClick={copySummary}>
          <Copy size={16} aria-hidden="true" />
          {copy.copy}
        </button>
        {target && pricingHref && (
          <a href={pricingHref} className="gs-ip-store-link">
            {pricingHref.includes("/countries/") ? copy.countryPrices(getStoreRegionName(target, locale)) : copy.prices}
            <PublicIcon name="ArrowRight" size={16} />
          </a>
        )}
      </div>
      <p role="status" aria-live="polite" aria-atomic="true" data-ip-copy-status>{copy[copyStatus]}</p>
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
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<IpCheckApiResponse | null>(null);
  const [inputIp, setInputIp] = useState("");
  const [queryTarget, setQueryTarget] = useState<{ ip: string | null; nonce: number }>({
    ip: null,
    nonce: 0,
  });

  const handleSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = inputIp.trim();
      setLoading(true);
      setError(null);
      setQueryTarget((prev) => ({
        ip: trimmed || null,
        nonce: prev.nonce + 1,
      }));
    },
    [inputIp],
  );

  const handleCheckSelf = useCallback(() => {
    setInputIp("");
    setLoading(true);
    setError(null);
    setQueryTarget((prev) => ({
      ip: null,
      nonce: prev.nonce + 1,
    }));
  }, []);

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

        const payload = (await response.json()) as IpCheckApiResponse & {
          error?: string;
          message?: string;
        };

        if (!response.ok) {
          if (!controller.signal.aborted) {
            setError(
              payload.message ||
                (isEn
                  ? "Please enter a valid public IPv4 or IPv6 address."
                  : "请输入有效的公网 IPv4 或 IPv6 地址。"),
            );
            setLoading(false);
          }
          return;
        }

        if (!controller.signal.aborted) {
          setData(payload);
          setError(null);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isEn
              ? "Unable to reach the IP check endpoint right now. Please retry."
              : "暂时无法连接检测接口，请点击「检测」重试。",
          );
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
  const riskLevel = loading ? "loading" : assessment?.riskLevel ?? "unknown";
  const isElevated = riskLevel === "high" || riskLevel === "medium";

  const locationText = intelligence
    ? [intelligence.country, intelligence.city].filter(Boolean).join(" · ") ||
      (isEn ? "Unavailable" : "未知")
    : "—";

  const tzText = loading
    ? "—"
    : isCustomQuery
      ? intelligence?.timezone || (isEn ? "Unknown" : "未知")
      : assessment?.timezoneConsistent === false
        ? isEn
          ? "Mismatch"
          : "不一致"
        : assessment?.timezoneConsistent === true
          ? isEn
            ? "Matched"
            : "已一致"
          : intelligence?.timezone || (isEn ? "Unknown" : "未知");

  const tzTone = isCustomQuery
    ? undefined
    : assessment?.timezoneConsistent === false
      ? riskLevel === "high"
        ? "high"
        : "medium"
      : assessment?.timezoneConsistent === true
        ? "low"
        : undefined;

  const shortScenarioNames: Record<"ai" | "payment" | "streaming", { zh: string; en: string }> = {
    ai: { zh: "ChatGPT / Claude", en: "ChatGPT / Claude" },
    payment: { zh: "跨区绑卡", en: "Cross-region Card" },
    streaming: { zh: "流媒体解锁", en: "Streaming" },
  };

  return (
    <div className="flex flex-col gap-4">
      <section
        data-gs-ui="card"
        className="gs-ip-main-card"
        aria-live="polite"
        aria-busy={loading}
        data-ip-check-panel
      >
        <form className="gs-ip-query-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="ip-check-input" className="sr-only">
            {isEn ? "Enter a public IPv4 or IPv6 address" : "输入任意公网 IPv4 或 IPv6 地址"}
          </label>
          <input
            id="ip-check-input"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            data-gs-ui="input"
            className="gs-ip-query-input"
            value={inputIp}
            onChange={(event) => setInputIp(event.target.value)}
            placeholder={
              isEn
                ? "Enter any public IPv4/IPv6 (leave blank for your own IP)"
                : "输入任意公网 IP 查询（留空测本机出口）"
            }
          />
          <button
            type="submit"
            data-gs-ui="button"
            data-gs-variant="primary"
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? "gs-ip-spin" : undefined}
              aria-hidden="true"
            />
            <span>{inputIp.trim() ? (isEn ? "Check IP" : "查询 IP") : isEn ? "Re-check" : "重新检测"}</span>
          </button>
        </form>

        <div className="gs-ip-top-row">
          <div className="gs-ip-address-group">
            <p className="gs-ip-address">
              {loading ? (isEn ? "Checking..." : "检测中...") : intelligence?.ip || "—"}
            </p>
            {!loading && intelligence && intelligence.ipVersion !== "unknown" && (
              <span data-gs-ui="tag">{intelligence.ipVersion}</span>
            )}
            {!loading && isCustomQuery && (
              <span data-gs-ui="tag">{isEn ? "Custom IP" : "自定义查询"}</span>
            )}
          </div>

          {!loading && isCustomQuery && (
            <button
              type="button"
              data-gs-ui="button"
              onClick={handleCheckSelf}
            >
              <span>{isEn ? "Check my IP" : "测本机 IP"}</span>
            </button>
          )}
        </div>

        <div className="gs-ip-verdict" data-level={error ? "unknown" : riskLevel}>
          <div className="gs-ip-verdict-head">
            <strong className="gs-ip-verdict-title">
              {loading
                ? isEn
                  ? "Inspecting network exit..."
                  : "正在检测网络出口..."
                : error
                  ? isEn
                    ? "Unable to check IP"
                    : "无法查询该 IP"
                  : assessment
                    ? isEn
                      ? assessment.riskLabelEn
                      : assessment.riskLabelZh
                    : isEn
                      ? "Unavailable"
                      : "暂不可用"}
            </strong>
            {!loading && !error && assessment && assessment.networkType !== "unknown" && (
              <span className="gs-ip-verdict-type">
                {isEn ? assessment.networkTypeLabelEn : assessment.networkTypeLabelZh}
              </span>
            )}
          </div>
          <p>
            {error
              ? error
              : loading
                ? isEn
                  ? "Reading egress IP, ASN classification, and geolocation."
                  : "正在核验出口归属地、ASN 机房属性与风险特征。"
                : assessment
                  ? isEn
                    ? assessment.summaryEn
                    : assessment.summaryZh
                  : ""}
          </p>
          {!loading && !error && isElevated && (
            <div className="gs-ip-verdict-action">
              <PartnerTrackedLink
                href={appendPartnerUtmParams(partner.url, "ip_check_verdict")}
                placement="ip_check_verdict"
                buttonKey="ip_check_verdict_partner_cta"
                eventName="IP Partner Click (Verdict Box)"
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="gs-ip-verdict-link"
              >
                <span>
                  {isEn
                    ? "Switch to LA CN2-GIA native VPN (from ¥19.9)"
                    : "换用洛杉矶 CN2-GIA 原生 VPN（券后 ¥19.9 起）"}
                </span>
                <PublicIcon name="ExternalLink" size={16} />
              </PartnerTrackedLink>
            </div>
          )}
        </div>

        {!error && (
          <>
            <div className="gs-ip-meta-grid">
              <div className="gs-ip-meta-item">
                <span className="gs-ip-meta-label">{isEn ? "Region" : "地区"}</span>
                <span className="gs-ip-meta-value">{loading ? "—" : locationText}</span>
              </div>
              <div className="gs-ip-meta-item">
                <span className="gs-ip-meta-label">ASN</span>
                <span className="gs-ip-meta-value">
                  {loading ? "—" : intelligence?.asn || (isEn ? "Unavailable" : "未知")}
                </span>
              </div>
              <div className="gs-ip-meta-item">
                <span className="gs-ip-meta-label">{isEn ? "Provider" : "运营商"}</span>
                <span className="gs-ip-meta-value">
                  {loading ? "—" : intelligence?.org || intelligence?.isp || (isEn ? "Unavailable" : "未知")}
                </span>
              </div>
              <div className="gs-ip-meta-item">
                <span className="gs-ip-meta-label">{isEn ? "Timezone" : "时区"}</span>
                <span className="gs-ip-meta-value" data-tone={tzTone}>
                  {tzText}
                </span>
              </div>
            </div>

            {!loading && assessment && (
              <div className="gs-ip-scenarios">
                {assessment.scenarios.map((scenario) => (
                  <div key={scenario.id} className="gs-ip-scenario">
                    <span className="gs-ip-scenario-name">
                      {isEn
                        ? shortScenarioNames[scenario.id].en
                        : shortScenarioNames[scenario.id].zh}
                    </span>
                    <span className="gs-ip-scenario-status" data-status={scenario.status}>
                      {isEn ? scenario.labelEn : scenario.labelZh}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {!loading && !error && intelligence && assessment && (
        <IpShareCard key={locale} locale={locale} intelligence={intelligence}
          assessment={assessment} isCustomQuery={isCustomQuery} />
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
          className="gs-ip-accent-btn"
        >
          <span>{isEn ? "Get US VPN (From ¥19.9)" : "获取美区 VPN（券后 ¥19.9 起）"}</span>
          <PublicIcon name="ExternalLink" size={16} />
        </PartnerTrackedLink>
      </aside>
    </div>
  );
}
