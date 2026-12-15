import { connection } from "next/server";
import { getQuotaSnapshot } from "../lib/quota-reset-store";
import { platforms, type Tool, type Locale } from "../lib/quota-reset-tracker";
import { getPublicPricingProduct } from "../lib/pricing-product-store";
import {
  getPricingPagePlan,
  getPricingChannelLabel,
} from "../lib/pricing-page-facts";
import { formatUsd, getDefaultPlanRegions } from "../lib/public-pricing-model";
import { Board, type QuotaPriceSummary } from "./QuotaResetTrackerClient";
import "../app/public-quota-reset.css";

type Props = { locale: Locale; tool: Tool };
async function priceSummary(
  locale: Locale,
  tool: Tool,
): Promise<QuotaPriceSummary> {
  const slug = platforms[tool].product,
    href = "/" + locale + "/ai-pricing/" + slug;
  const product = await getPublicPricingProduct(slug, locale);
  const personal =
    tool === "codex"
      ? ["plus", "go", "pro-5x", "pro", "pro-500"]
      : ["pro", "plus", "pro-10tb", "ultra-20tb", "ultra"];
  for (const id of personal) {
    const plan = product?.plans.find(
      (p) =>
        p.slug === id &&
        p.billing === "monthly" &&
        (!p.priceStatus || p.priceStatus === "published"),
    );
    if (!plan) continue;
    const path = href + "/" + plan.slug;
    const view = getPricingPagePlan(plan, path);
    const regions = getDefaultPlanRegions(view)
      .slice()
      .sort((a, b) => a.priceUsd - b.priceUsd);
    const low = regions[0];
    if (!low) continue;
    const channel = getPricingChannelLabel({ ...view, regions });
    if (channel === "available sources") continue;
    const us = regions.find((r) => r.code.toUpperCase() === "US");
    return {
      href: path,
      name: plan.name.match(/ChatGPT|Gemini|Google AI/i)
        ? plan.name
        : (tool === "codex" ? "ChatGPT " : "Gemini ") + plan.name,
      channel,
      country: low.country,
      low: formatUsd(low.priceUsd),
      us: us ? formatUsd(us.priceUsd) : "—",
    };
  }
  return null;
}

async function readPrices(
  locale: Locale,
): Promise<Record<Tool, QuotaPriceSummary>> {
  const read = (tool: Tool) =>
    priceSummary(locale, tool).catch(() => {
      console.warn("quota_price_unavailable", tool);
      return null;
    });
  const [codex, antigravity] = await Promise.all([
    read("codex"),
    read("antigravity"),
  ]);
  return { codex, antigravity };
}

const snapshotTime = () => Date.now();
export default async function QuotaResetTrackerPage({ locale, tool }: Props) {
  await connection();
  const [{ events, monitor }, prices] = await Promise.all([
    getQuotaSnapshot(),
    readPrices(locale),
  ]);
  return (
    <div className="gs-public-unified gs-quota-reset">
      <div className="qr-wrap">
        <Board
          key={locale + tool}
          {...{ locale, tool, monitor, events, prices }}
          initial={snapshotTime()}
        />
      </div>
    </div>
  );
}
