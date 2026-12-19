import type { ProductPlan } from "./public-pricing-model";
import type { ProductEditorialContent } from "./product-editorial-content";
import type { PricingFaq } from "./pricing-seo";
import type { SiteLocale } from "./site-locale";
import { isPlanSummaryProtected } from "./plan-summary-protection.ts";
import { getShadowrocketPlanCopy, shadowrocketMainlandCheck } from "./shadowrocket-metadata.ts";

type EditorialContent = ProductEditorialContent & {
  plan: ProductEditorialContent["plans"][string];
};

function withoutTerminalPunctuation(value: string) {
  return value.trim().replace(/[。.!?！？]+$/u, "");
}

function firstSentence(value: string) {
  return withoutTerminalPunctuation(value).split(/[。.!?！？]/u, 1)[0].trim();
}

function lowerFirst(value: string) {
  return value ? value[0].toLocaleLowerCase("en") + value.slice(1) : value;
}

const SEO_DESCRIPTION_MAX_LENGTH = 160;

function clampDescription(value: string, maxLength = SEO_DESCRIPTION_MAX_LENGTH) {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) return compact;

  const shortened = compact.slice(0, maxLength - 1);
  const lastBoundary = Math.max(
    shortened.lastIndexOf("。"),
    shortened.lastIndexOf("."),
    shortened.lastIndexOf("；"),
    shortened.lastIndexOf(";"),
  );

  return `${
    lastBoundary >= Math.floor(maxLength * 0.55)
      ? shortened.slice(0, lastBoundary)
      : shortened
  }…`;
}

function summarizeSegment(value: string, maxLength: number) {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) return compact;

  const shortened = compact.slice(0, Math.max(1, maxLength - 1)).trimEnd();
  const wordBoundary = shortened.lastIndexOf(" ");
  const body =
    wordBoundary >= Math.floor(maxLength * 0.6)
      ? shortened.slice(0, wordBoundary)
      : shortened;

  return `${body}…`;
}

function buildIntentDescription({
  prefix,
  difference,
  separator,
  context,
}: {
  prefix: string;
  difference: string;
  separator: string;
  context: string;
}) {
  const available =
    SEO_DESCRIPTION_MAX_LENGTH -
    prefix.length -
    separator.length -
    context.length;
  if (available < 24) {
    return clampDescription(`${prefix}${difference}${separator}${context}`);
  }

  return `${prefix}${summarizeSegment(difference, available)}${separator}${context}`;
}

function englishDescription(priceLead: string, difference: string, context: string) {
  // Keep the verified facts together. An optional editorial sentence must
  // fit in full, including punctuation. Its full text remains in the FAQ.
  const facts = `${priceLead} ${context}`;
  if (facts.length > SEO_DESCRIPTION_MAX_LENGTH) {
    return priceLead.length <= SEO_DESCRIPTION_MAX_LENGTH ? priceLead : context;
  }
  const sentence = difference.trim().replace(/\s+/g, " ").match(/^.+?[.!?](?=\s|$)/u)?.[0];
  if (!sentence || sentence.includes("…") || sentence.includes("...")) return facts;
  const detailed = `${priceLead} ${sentence} ${context}`;
  return detailed.length <= SEO_DESCRIPTION_MAX_LENGTH ? detailed : facts;
}

export function getPlanSearchIntentCopy({
  locale,
  canonicalPath,
  displayName,
  productName,
  productSlug,
  regionCount,
  lowestCountry,
  lowestPrice,
  content,
  priceScope,
  billing = "monthly",
  platformLabel = "App Store",
}: {
  locale: SiteLocale;
  canonicalPath?: string;
  displayName: string;
  productName: string;
  productSlug?: string;
  regionCount: number;
  lowestCountry?: string | null;
  lowestPrice?: string | null;
  content: EditorialContent | null;
  priceScope?: string;
  billing?: ProductPlan["billing"];
  platformLabel?: string;
}): {
  description: string;
  faqs: PricingFaq[];
} | null {
  if (!content || (locale !== "zh" && locale !== "en")) return null;

  const cycle = { monthly: ["月费", "per month"], yearly: ["年费", "per year"], weekly: ["周费", "per week"], quarterly: ["季度费用", "per quarter"], one_time: ["一次性费用", "one time"], lifetime: ["终身费用", "for lifetime access"], unknown: ["价格", ""] }[billing];
  const difference = withoutTerminalPunctuation(content.plan.difference);
  const primaryDifference = firstSentence(difference);
  const availability = content.plan.availabilityNote
    ? ` ${content.plan.availabilityNote.trim()}`
    : "";

  if (billing === "one_time") {
    const zh = locale === "zh";
    const detail = getShadowrocketPlanCopy(locale, productSlug, platformLabel, {
      regionCount, lowestCountry, lowestPrice,
    });
    if (detail) {
      return {
        description: detail.description,
        faqs: [
          {
            q: zh ? "Shadowrocket（小火箭）地区价格表怎么读？" : "How do I read the Shadowrocket regional price table?",
            a: zh ? "先查所在地区的 Apple App Store 当地标价，再比较统一币种的折算价。按价格排序时，仅比较有有效汇率的地区。"
              : "Find the local Apple App Store price for your region, then compare converted prices in one currency. Only prices with valid exchange rates enter the ranking.",
          },
          {
            q: zh ? "怎样确认比较的是同一款小火箭客户端？" : "How do I identify the same app across regions?",
            a: `${content.plan.difference}${availability}`.trim(),
          },
          {
            q: zh ? "汇率换算会改变当地标价吗？" : "How are local prices converted?",
            a: zh ? "当地标价保留商店原币。折算时先用参考汇率换算为美元，再按所选货币显示。汇率变化会影响折算结果，实际金额以结账页为准。"
              : "The table keeps the original store currency. It converts prices to US dollars at reference rates, then to your display currency. Rates can move, so check the final amount at checkout.",
          },
          shadowrocketMainlandCheck[locale],
        ],
      };
    }
    const hasPrice = regionCount > 0 && lowestCountry && lowestPrice;
    const subject = priceScope ? `${displayName} ${priceScope}` : displayName;
    const lead = zh
      ? `${subject} 的一次性购买价`
      : `The one-time price of ${subject}`;
    const price = zh
      ? `${lead}在${lowestCountry}最低，约 ${lowestPrice}。`
      : `${lead} is lowest in ${lowestCountry} at ${lowestPrice}.`;
    const context = zh
      ? `对比 ${regionCount} 个 ${platformLabel} 地区的当地标价和汇率折算结果，实际金额以结账页为准。`
      : `Compare ${regionCount} ${platformLabel} regions.`;
    const unavailable = zh
      ? `暂时无法确定哪个地区最便宜。购买前请先核对自己所在地区 ${lead}和实际结算金额。`
      : `Check the one-time price of ${subject} at checkout. A regional minimum is unavailable.`;
    return {
      description: buildIntentDescription({
        prefix: hasPrice ? price + (zh ? "" : " ") : "",
        difference: primaryDifference,
        separator: zh ? "。" : ". ",
        context: hasPrice ? context : unavailable,
      }),
      faqs: [
        {
          q: zh ? `${displayName} 适合哪些用户？` : `Who is ${displayName} best for?`,
          a: content.plan.bestFor,
        },
        {
          q: zh ? `${displayName} 的价格包含什么？` : `What does the price of ${displayName} cover?`,
          a: `${content.plan.difference}${availability}`.trim(),
        },
      ],
    };
  }

  if (locale === "zh") {
    const priceContext =
      lowestCountry && lowestPrice
        ? `已核验 ${regionCount} 个地区，当前最低约 ${lowestPrice}（${lowestCountry}），并可查看税费、汇率和购买力。`
        : `比较 ${regionCount} 个已核验地区的${cycle[0]}、税费、汇率和购买力。`;

    return {
      description: buildIntentDescription({
        prefix: `${displayName} ${priceScope || "套餐价格"}：`,
        difference: primaryDifference,
        separator: "。",
        context: priceContext,
      }),
      faqs: [
        {
          q: `${displayName} 适合哪些用户？`,
          a: content.plan.bestFor,
        },
        {
          q: `${displayName} 与其他 ${productName} 套餐有什么区别？`,
          a: `${content.plan.difference}${availability}`.trim(),
        },
      ],
    };
  }

  const priceLead =
    lowestCountry && lowestPrice
      ? `${displayName}${priceScope ? ` ${priceScope}` : ""} ${priceScope ? "start" : "starts"} at ${lowestPrice} ${cycle[1]} in ${lowestCountry}.`
      : `${displayName} prices are compared across ${regionCount} reviewed regions.`;

  const context = `Compare ${regionCount} reviewed ${platformLabel} regions.`;
  return {
    description: canonicalPath && isPlanSummaryProtected(canonicalPath)
      ? buildIntentDescription({
          prefix: `${priceLead} `,
          difference: primaryDifference,
          separator: " ",
          context,
        })
      : englishDescription(priceLead, content.plan.difference, context),
    faqs: [
      {
        q: `Who is ${displayName} best for?`,
        a: content.plan.bestFor,
      },
      {
        q: `How is ${displayName} different from other ${productName} plans?`,
        a: `${content.plan.difference}${availability}`.trim(),
      },
    ],
  };
}

export function getPlanIntentSimilarityText(content: EditorialContent) {
  return [
    content.plan.bestFor,
    content.plan.difference,
    content.plan.availabilityNote || "",
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeIntentText(value: string) {
  return lowerFirst(
    value
      .normalize("NFKC")
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

export function calculateIntentSimilarity(left: string, right: string) {
  const toTrigrams = (value: string) => {
    const compact = normalizeIntentText(value).replace(/\s+/g, "");
    const grams = new Set<string>();

    if (compact.length < 3) {
      if (compact) grams.add(compact);
      return grams;
    }

    for (let index = 0; index <= compact.length - 3; index += 1) {
      grams.add(compact.slice(index, index + 3));
    }
    return grams;
  };

  const leftGrams = toTrigrams(left);
  const rightGrams = toTrigrams(right);
  if (leftGrams.size === 0 && rightGrams.size === 0) return 1;

  let overlap = 0;
  for (const gram of leftGrams) {
    if (rightGrams.has(gram)) overlap += 1;
  }

  return (2 * overlap) / (leftGrams.size + rightGrams.size);
}
