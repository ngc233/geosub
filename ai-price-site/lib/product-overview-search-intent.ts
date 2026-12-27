import { getProductEditorialContent } from "./product-editorial-content.ts";
import {
  getProductOverviewDecisionPlans,
  getProductOverviewRegionCount,
  getProductOverviewPriceFact,
  getProductOverviewChannel,
} from "./pricing-product-overview-copy.ts";
import { getPlanDisplayName } from "./pricing-labels.ts";
import type { PricingFaq } from "./pricing-seo.ts";
import type { SubscriptionProduct } from "./public-pricing-model.ts";
import type { SiteLocale } from "./site-locale.ts";
import { getBillingSourceFaqs } from './billing-source-copy.ts';
import { shadowrocketMainlandCheck } from "./shadowrocket-metadata.ts";

function getPlanChoiceSummary(
  locale: SiteLocale,
  product: SubscriptionProduct,
) {
  const choices = getProductOverviewDecisionPlans(product)
    .map((plan) => {
      const editorial = getProductEditorialContent(
        locale,
        product.slug,
        plan.slug,
      );
      if (!editorial) return null;

      return `${getPlanDisplayName(product.name, plan.name)}: ${editorial.plan.bestFor
        .trim()
        .replace(/[。.!?！？]+$/u, "")}`;
    })
    .filter((value): value is string => Boolean(value));

  if (choices.length === 0) return "";
  return `${choices.join(locale === "zh" ? "；" : ". ")}${
    locale === "zh" ? "。" : "."
  }`;
}

export function getProductOverviewSearchFaqs({
  locale,
  product,
  oneTimeOnly,
}: {
  locale: SiteLocale;
  product: SubscriptionProduct;
  oneTimeOnly?: boolean;
}): PricingFaq[] {
  if (locale !== "zh" && locale !== "en") return [];

  const lowest = getProductOverviewPriceFact(product);
  const plans = getProductOverviewDecisionPlans(product);
  const planCount = plans.length;
  const regionCount = getProductOverviewRegionCount(product);
  const channel = getProductOverviewChannel(product);
  const scope = plans.length ? plans : product.plans;
  const isOneTime = scope.length
    ? scope.every((plan) => plan.billing === "one_time")
    : oneTimeOnly;
  if (isOneTime) {
    const zh = locale === "zh";
    const shadowrocket = product.slug === "shadowrocket" && channel === "App Store";
    const displayName = shadowrocket && zh ? "Shadowrocket（小火箭）" : product.name;
    const faqs: PricingFaq[] = [{
      q: zh
        ? `${displayName} 在哪个地区的一次性购买价最低？`
        : `Where is the one-time price of ${displayName} lowest?`,
      a: lowest
        ? zh
          ? `在本次比较的 ${regionCount} 个 ${channel} 地区中，${lowest.country}的标价最低，折合约 ${lowest.price}。`
          : `Of the ${regionCount} ${channel} regions compared, ${lowest.country} has the lowest price at about ${lowest.price}.`
        : zh ? "目前缺少可比较的地区价格，暂时无法确定最低价。"
          : "There are no comparable regional prices to establish a minimum yet.",
    }];
    const editorial = scope.length === 1 &&
      getProductEditorialContent(locale, product.slug, scope[0].slug);
    if (editorial) {
      faqs.push({
        q: zh ? `购买 ${displayName} 包含哪些内容？` : `What do I get when I buy ${displayName}?`,
        a: editorial.plan.difference,
      });
    }
    if (shadowrocket) {
      const rows = plans.find((plan) => plan.slug === "shadowrocket-one-time")?.regions ?? [];
      const comparable = ["HK", "US"].every((code) => rows.some((row) =>
        row.code === code && row.billingPlatform?.toLowerCase() === "ios" && row.priceUsd > 0,
      ));
      faqs.push({
        q: zh ? "Shadowrocket（小火箭）港区和美区价格怎么比？"
          : "How do I compare Shadowrocket prices in Hong Kong and the US?",
        a: comparable
          ? zh ? "在地区价格表中找到中国香港和美国，选择同一种显示货币，再比较两行的折算价。港元和美元标价不能直接相减。"
            : "Find Hong Kong and the United States in the regional table. Select a single display currency and compare the converted amounts. The original prices use different currencies."
          : zh ? "比较港区和美区时，先把当地标价换算为同一种货币。本次缺少可直接对照的两区数据，暂时无法判断价差。"
            : "Compare both local prices in the same currency. The current table lacks a comparable pair, so the price difference is unavailable.",
      }, shadowrocketMainlandCheck[locale]);
    }
    faqs.push({
      q: zh ? "为什么折算价和实际扣款可能不同？" : "Why might my final charge differ from the converted price?",
      a: zh
        ? "折算价使用参考汇率。结账时的税费和付款机构使用的汇率可能不同，请核对当地结账金额和账单。"
        : "The conversion uses a reference exchange rate. Checkout taxes and your payment provider’s rate may differ. Check the local checkout total and your statement.",
    });
    return faqs;
  }
  if (!plans.length) return [];
  const cycle = plans.find(plan => plan.billing === "monthly")?.billing ?? plans[0].billing;
  const period = { yearly: ["年付", "annual"], weekly: ["周付", "weekly"], monthly: ["月付", "monthly"],
    quarterly: ["季付", "quarterly"], lifetime: ["终身", "lifetime"], one_time: ["买断", "one-time"],
    unknown: ["同周期", "same-period"] }[cycle];
  const planChoiceSummary = getPlanChoiceSummary(locale, product);

  if (locale === "zh") {
    return getBillingSourceFaqs([
      {
        q: `${product.name} 哪个套餐和地区最便宜？`,
        a: lowest
          ? `按当前已核验的${period[0]}套餐比较，${lowest.country}的 ${lowest.planName} 最低，折合约 ${lowest.price}。GeoSub 共比较 ${planCount} 个已发布套餐和 ${regionCount} 个地区；价格、税费和可购买性仍以结账页为准。`
          : `GeoSub 当前比较 ${planCount} 个已发布套餐和 ${regionCount} 个地区。不同计费周期的标价需分别比较。`,
      },
      {
        q: `${product.name} 不同套餐应该怎么选？`,
        a: planChoiceSummary ||
          `${product.name} 的套餐通常按功能、使用额度、画质或设备数量区分。先按自己的使用强度选择套餐，再进入对应套餐页比较地区价格。`,
      },
      {
        q: `${product.name} 为什么不同国家价格不一样？`,
        a: `不同国家和地区的 ${product.name} 价格会受到平台定价、当地税费、汇率和区域策略影响。美元折算价便于横向比较，但最终扣款金额以当地 App Store 结账页为准。`,
      },
      {
        q: `可以直接切换到最便宜地区订阅 ${product.name} 吗？`,
        a: `不一定。跨地区订阅可能受到 Apple ID 地区、付款方式、账单地址、税务和服务条款限制。GeoSub 只提供公开价格比较，不建议为了低价规避平台规则。`,
      },
    ], channel);
  }

  return getBillingSourceFaqs([
    {
      q: `Which ${product.name} plan and country are cheapest?`,
      a: lowest
        ? `Among the currently reviewed ${period[1]} plans, ${lowest.planName} is lowest in ${lowest.country} at about ${lowest.price}. GeoSub compares ${planCount} published plans across ${regionCount} regions; checkout price, tax and availability remain authoritative.`
        : `GeoSub currently compares ${planCount} published plans across ${regionCount} regions. Compare prices within each billing period separately.`,
    },
    {
      q: `Which ${product.name} plan should I choose?`,
      a: planChoiceSummary ||
        `${product.name} plans usually differ by features, usage capacity, video quality or device limits. Choose for your actual usage first, then compare regional prices on the relevant plan page.`,
    },
    {
      q: `Why does ${product.name} cost different amounts by country?`,
      a: `${product.name} prices can vary because of platform pricing, local taxes, exchange rates and regional strategy. USD conversions support comparison, while the local App Store checkout remains the final price.`,
    },
    {
      q: `Can I switch regions to buy ${product.name} at the lowest price?`,
      a: `Not necessarily. Cross-region subscriptions may be restricted by Apple ID region, payment method, billing address, tax and service terms. GeoSub compares public prices and does not recommend bypassing platform rules.`,
    },
  ], channel);
}
