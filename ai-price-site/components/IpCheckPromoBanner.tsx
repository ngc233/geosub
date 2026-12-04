import Link from "next/link";
import "../app/public-ip-check.css";
import PublicIcon from "./PublicIcon";
import { getIpPartnerRecommendation } from "../lib/partner-links";

export default function IpCheckPromoBanner({
  locale,
  legacy = false,
}: {
  locale: "zh" | "en";
  legacy?: boolean;
}) {
  const isEn = locale === "en";
  const ipCheckHref = `/${locale}/ip-check`;
  const partner = getIpPartnerRecommendation();

  return (
    <aside
      data-gs-ui={legacy ? undefined : "card"}
      className={legacy ? "gs-ip-pricing-strip-legacy" : "gs-ip-pricing-strip"}
      aria-label={isEn ? "Network purity & native exit notice" : "出口纯净度与美区原生出口提示"}
    >
      <div className="gs-ip-pricing-strip-copy">
        <strong>
          {isEn
            ? "Avoid card declines & AI throttling before subscribing"
            : "跨区订阅 / 登录 AI 防锁卡降智"}
        </strong>
        <span>{isEn ? partner.badgeEn : partner.badgeZh}</span>
      </div>
      <div className="gs-ip-pricing-strip-actions">
        <Link
          href={ipCheckHref}
          data-gs-ui={legacy ? undefined : "button"}
          className={legacy ? "gs-ip-legacy-ghost-btn" : "gs-ip-strip-btn"}
        >
          <span>{isEn ? "Check IP" : "自检 IP"}</span>
        </Link>
        <a
          href={partner.url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          data-gs-ui={legacy ? undefined : "button"}
          className={legacy ? "gs-ip-legacy-accent-btn" : "gs-ip-accent-btn gs-ip-strip-btn"}
        >
          <span>{isEn ? "Native IP (¥5 Off)" : "原生出口 ¥5 券"}</span>
          <PublicIcon name="ExternalLink" size={16} />
        </a>
      </div>
    </aside>
  );
}
