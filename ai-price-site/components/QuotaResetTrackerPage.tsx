import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { getQuotaSnapshot } from "../lib/quota-reset-store";
import { platforms, type Tool, type Locale } from "../lib/quota-reset-tracker";
import { getPublicPricingProduct } from "../lib/pricing-product-store";
import {
  getPricingPagePlan,
  getPricingChannelLabel,
} from "../lib/pricing-page-facts";
import { formatUsd, getDefaultPlanRegions } from "../lib/public-pricing-model";
import { Board } from "./QuotaResetTrackerClient";
import "../app/public-quota-reset.css";

type Props = { locale: Locale; tool: Tool };
async function Prices({ locale, tool }: Props) {
  const slug = platforms[tool].product,
    href = "/" + locale + "/ai-pricing/" + slug,
    zh = locale === "zh";
  const mark = (
    <Image
      unoptimized
      width={32}
      height={32}
      alt=""
      src={"/brand-assets/thumbs/" + slug + ".webp"}
    />
  );
  const product = await getPublicPricingProduct(slug, locale).catch(() => {
    console.warn("quota_price_unavailable");
    return null;
  });
  const personal =
    tool === "codex"
      ? ["plus", "go", "pro-5x", "pro", "pro-500"]
      : ["pro", "plus", "pro-10tb", "ultra-20tb", "ultra"];
  const rows =
    product?.plans
      .slice()
      .sort((a, b) => personal.indexOf(a.slug) - personal.indexOf(b.slug))
      .flatMap((plan) => {
        if (
          plan.billing !== "monthly" ||
          !personal.includes(plan.slug) ||
          (plan.priceStatus && plan.priceStatus !== "published")
        )
          return [];
        const path = href + "/" + plan.slug,
          view = getPricingPagePlan(plan, path);
        const regions = getDefaultPlanRegions(view)
          .slice()
          .sort((a, b) => a.priceUsd - b.priceUsd);
        const low = regions[0],
          us = regions.find((r) => r.code.toUpperCase() === "US");
        if (
          !low ||
          getPricingChannelLabel({ ...view, regions }) === "available sources"
        )
          return [];
        return [
          <Link
            key={path}
            href={path}
            className="qr-panel qr-price qr-split"
            data-gs-ui="card"
          >
            <h3>
              {mark}
              {plan.name.match(/ChatGPT|Gemini|Google AI/i)
                ? plan.name
                : (tool === "codex" ? "ChatGPT " : "Gemini ") + plan.name}
            </h3>
            <small>
              {getPricingChannelLabel({ ...view, regions })} · USD /{" "}
              {zh ? "月" : "month"}
            </small>
            <strong>
              {zh ? "最低" : "Lowest"} · {low.country} {formatUsd(low.priceUsd)}
            </strong>
            <span>
              {zh ? "美国" : "US"} {us ? formatUsd(us.priceUsd) : "—"}
            </span>
            <u>{zh ? "查看全球各地价格 →" : "Compare global prices →"}</u>
          </Link>,
        ];
      }) ?? [];
  return (
    <section>
      {rows[0] ?? (
        <Link className="qr-panel qr-price qr-split" href={href}>
          <h3>
            {mark}
            {tool === "codex" ? "ChatGPT Plus" : "Gemini Pro"}
          </h3>
          {zh ? "查看全球各地价格 →" : "Compare global prices →"}
        </Link>
      )}
    </section>
  );
}
const snapshotTime = () => Date.now();
export default async function QuotaResetTrackerPage({ locale, tool }: Props) {
  await connection();
  const { events, monitor } = await getQuotaSnapshot();
  return (
    <div className="gs-public-unified gs-quota-reset">
      <div className="qr-wrap">
        <Board
          key={tool}
          {...{ locale, tool, monitor }}
          initial={snapshotTime()}
          events={events.filter((e) => e.tool === tool)}
        />
        <Prices locale={locale} tool={tool} />
      </div>
    </div>
  );
}
