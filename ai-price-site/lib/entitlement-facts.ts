import facts from "./entitlement-facts.json" with { type: "json" };

// Approved wording lives alongside its evidence. This registry never sets
// prices, changes SKU identity or advances an editorial date on price refresh.
type EntitlementFact = (typeof facts)[number] & { effectiveUntil?: string };
const byId = new Map<string, EntitlementFact>(facts.map(fact => [fact.id, fact]));

export function entitlement(id: string) {
  const fact = byId.get(id);
  if (!fact) throw new Error(`Missing reviewed entitlement: ${id}`);
  return fact;
}

export function entitlementReviewDate(productSlug: string, planSlug: string) {
  const dates = facts
    .filter(fact => fact.productSlug === productSlug && fact.planSlugs.includes(planSlug))
    .map(fact => fact.reviewedAt);
  // A newly reviewed fact must not move older facts' dates forward.
  return dates.sort()[0];
}

// Evaluate when rendering, including in workers that outlive a review window.
// These fallbacks keep purchase restrictions visible without repeating a quota
// or promising that a new account can obtain a previously listed benefit.
const pending: Record<string, { zh: string; en: string }> = {
  api: {
    zh: "API 单独计费。赠额和领取资格尚待复核，请先在账单页查看可领金额和适用条件。",
    en: "API usage is billed separately. Credit eligibility is under review. Check your billing page before budgeting for a grant.",
  },
  max: {
    zh: "Max 的用量规则待复核。升级前请根据当前 Pro 的使用记录，比较每次会话和每周限制。",
    en: "Max usage limits are under review. Compare your Pro session and weekly limits before you upgrade.",
  },
  ultra: {
    zh: "Ultra 的迁移与验证规则待复核。请核对原 Max 20x 账单、验证状态和账户当前显示的上限。",
    en: "Ultra migration terms are under review. Check your old Max 20x bill, account verification status and current limits.",
  },
  quota: {
    zh: "Suno 各档的积分、下载次数和 Studio 权限正在复核。请先在官方账户查看本月剩余额度。",
    en: "Suno credits, download limits and Studio access are under review. Check your remaining allowance for the current month.",
  },
  channel: {
    zh: "官网与商店内购的对应关系正在复核。请查看原订阅的续费状态和所关联的账号，以免重复购买。",
    en: "How store plans match website offers is under review. Check the linked account and renewal status to avoid paying twice.",
  },
  pool: {
    zh: "家庭存储权益正在复核。请在 OneDrive 中查看全组总容量、成员用量和下次续费时的分配方式。",
    en: "Family storage is under review. Check total OneDrive space, member usage and how storage will be allocated at renewal.",
  },
  seats: {
    zh: "家庭版的基础人数正在复核。请在当地订阅页分别查看含在月费内的账号数和额外成员费用。",
    en: "Family capacity is under review. Check the accounts included in the local monthly price and any extra member fees.",
  },
  downloads: {
    zh: "下载资格与点数上限尚待复核。需要交付文件时，请先在账户内检查音频、视频及分轨导出。",
    en: "Downloads and credit limits are under review. Confirm audio, video and stem export in your account before committing to delivery.",
  },
  renewal: {
    zh: "旧订户的续费条件待复核。更改或取消订阅可能无法恢复原有权益，请先核对原账户的说明。",
    en: "Renewal terms are under review. Check the original account before switching or canceling as you may lose access.",
  },
  legacy: {
    zh: "Kimi 的 Moderato、Allegretto、Allegro 和 Vivace 仍待复核。请用旧名称核对历史账单，避免根据旧报价推断新购资格或新方案的用量和权益。",
    en: "Kimi’s Moderato, Allegretto, Allegro and Vivace terms are under review. Use old names to check historical bills. Confirm new offers separately.",
  },
  addon: {
    zh: "加购条件待复核。请先确认账户是否符合条件，再核算基础套餐和附加项的总成本。",
    en: "Add-on terms are under review. Verify base-plan eligibility and the combined cost before ordering.",
  },
  cycle: {
    zh: "订阅周期待复核。请从原购买平台核对实际扣款间隔、续订金额和广告条件。",
    en: "The billing period is under review. Check the renewal interval, amount and ad terms on the purchase platform.",
  },
};

export function entitlementText(id: string, locale: "zh" | "en", now = new Date()) {
  const fact = entitlement(id);
  const localTime = new Date(now.getTime() + 8 * 3600_000);
  const day = Number.isFinite(localTime.getTime()) ? localTime.toISOString().slice(0, 10) : "";
  if (day >= fact.reviewedAt && day <= fact.reviewDueAt &&
      (!fact.effectiveFrom || fact.effectiveFrom <= day) &&
      (!fact.effectiveUntil || day < fact.effectiveUntil)) {
    return fact[locale];
  }
  return pending[fact.field]?.[locale] ?? (locale === "zh"
    ? "此项权益正在复核。付款前请核对官方说明中的套餐名称、适用地区与账户条件。"
    : "This benefit is under review. Confirm the plan, region and account conditions with the provider before paying.");
}
