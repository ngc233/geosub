import type { ReferenceReason } from "./current-price-eligibility.ts";
import { entitlement, entitlementText } from "./entitlement-facts.ts";
import type { ProductPlan } from "./public-pricing-model.ts";
import type { SiteLocale } from "./site-locale.ts";

// Ordered columns: heading, neutral availability note and reason labels.
type Labels = readonly [heading: string, note: string, renewal: string, unavailable: string, addon: string,
  cycle: string, promo: string, capacity: string, expired: string, eligibility: string];
const labels: Record<SiteLocale, Labels> = {
  zh: ["参考标价", "以下标价仅供查阅，不计入新购价格排名。", "旧档或续费", "原商店链接已失效", "需另购符合条件的基础套餐", "计费周期待确认", "优惠资格待确认", "套餐规格不同或待核实", "超过核价期限", "当地新购资格待确认"],
  "zh-tw": ["參考標價", "以下標價僅供查閱，不計入新購價格排名。", "舊方案或續訂", "原商店連結已失效", "需另購符合條件的基本方案", "計費週期待確認", "優惠資格待確認", "方案規格不同或待核實", "超過核價期限", "當地新購資格待確認"],
  en: ["Reference prices", "These listings are excluded from new-purchase rankings.", "Legacy or renewal", "Original store link unavailable", "Requires an eligible paid plan", "Billing period unconfirmed", "Promotion terms unconfirmed", "Different or unconfirmed plan size", "Verification expired", "New subscription eligibility unconfirmed in this market"],
  ja: ["参考価格", "次の表示価格は新規購入のランキング対象外です。", "旧プラン・更新", "ストアのリンクが無効", "対象の有料プランが必要", "請求周期の確認中", "割引条件の確認中", "プランの仕様が異なるか確認中", "確認期限切れ", "この地域での新規契約の可否は未確認です"],
  ko: ["참고 가격", "다음 가격은 신규 구매 순위에서 제외됩니다.", "기존 요금제 또는 갱신", "스토어 링크 이용 불가", "대상 유료 요금제 필요", "결제 주기 확인 중", "할인 조건 확인 중", "요금제 사양이 다르거나 확인 중", "확인 기한 만료", "이 지역의 신규 구독 가능 여부 미확인"],
  es: ["Precios de referencia", "Estos precios no se incluyen en la clasificación de nuevas compras.", "Plan anterior o renovación", "Enlace de la tienda no disponible", "Requiere un plan de pago válido", "Periodo sin confirmar", "Promoción sin confirmar", "Capacidad diferente o sin confirmar", "Verificación caducada", "Suscripción nueva sin confirmar en esta región"],
  tr: ["Referans fiyatlar", "Bu fiyatlar yeni satın alma sıralamasına dahil değildir.", "Eski plan veya yenileme", "Mağaza bağlantısı kullanılamıyor", "Uygun bir ücretli plan gerekli", "Dönem doğrulanmadı", "Kampanya koşulları doğrulanmadı", "Kapasite farklı veya doğrulanmadı", "Doğrulama süresi doldu", "Bu bölgede yeni abonelik uygunluğu doğrulanmadı"],
  ar: ["أسعار مرجعية", "لا تدخل هذه الأسعار في ترتيب المشتريات الجديدة.", "خطة سابقة أو تجديد", "رابط المتجر غير متاح", "تتطلب خطة مدفوعة مؤهلة", "دورة الفوترة غير مؤكدة", "شروط العرض غير مؤكدة", "سعة مختلفة أو غير مؤكدة", "انتهت صلاحية التحقق", "أهلية الاشتراك الجديد في هذه المنطقة غير مؤكدة"],
  fr: ["Prix de référence", "Ces prix sont exclus du classement des nouveaux achats.", "Ancienne offre ou renouvellement", "Lien de la boutique indisponible", "Offre payante éligible requise", "Périodicité à confirmer", "Promotion à confirmer", "Capacité différente ou à confirmer", "Vérification expirée", "Éligibilité locale à un nouvel abonnement à confirmer"],
  it: ["Prezzi di riferimento", "Questi prezzi sono esclusi dalla classifica dei nuovi acquisti.", "Vecchio piano o rinnovo", "Link allo store non disponibile", "Richiede un piano a pagamento idoneo", "Periodo da confermare", "Promozione da confermare", "Capacità diversa o da confermare", "Verifica scaduta", "Nuovi abbonamenti da verificare in questa area"],
  de: ["Referenzpreise", "Diese Preise zählen nicht zur Rangliste für Neukäufe.", "Alttarif oder Verlängerung", "Store-Link nicht verfügbar", "Geeigneter kostenpflichtiger Tarif erforderlich", "Zeitraum unbestätigt", "Aktionsbedingungen unbestätigt", "Tarifumfang abweichend oder unbestätigt", "Prüffrist abgelaufen", "Neuabschluss in dieser Region unbestätigt"],
  pt: ["Preços de referência", "Estes preços ficam fora da classificação de novas compras.", "Plano anterior ou renovação", "Link da loja indisponível", "Requer plano pago elegível", "Período por confirmar", "Promoção por confirmar", "Capacidade diferente ou por confirmar", "Verificação expirada", "Novas assinaturas não confirmadas nesta região"],
};

export function referencePriceCopy(locale: SiteLocale, plans: readonly ProductPlan[]) {
  const [heading, note, renewal, unavailable, addon, cycle, promo, capacity, expired, eligibility] = labels[locale];
  const reasons: Record<ReferenceReason, string> = { renewal, unavailable, addon, cycle, promo, capacity, expired, eligibility };
  const distinct = new Set(plans.flatMap(plan => plan.referencePrices?.map(price => reasons[price.reason]) ?? []));
  return { heading, note, reasons, summary: [note, ...distinct].join(" · ") };
}

// Only explain the old iOS listings here. Current prices, metadata and new
// plan routes must not inherit a reference listing's renewal guidance.
export function isKimiLegacyReference(productSlug: string, plans: readonly ProductPlan[]) {
  if (productSlug !== "kimi" || !plans.length) return false;
  const fact = entitlement("kimi-legacy");
  // A price may leave the published dataset while its original plan still exists.
  return plans.every(plan => !plan.regions.length && fact.planSlugs.includes(plan.slug) &&
    plan.billing === "monthly" && (plan.referencePrices ?? []).every(row => row.platform === fact.platform));
}

export function referencePlanGuidance(locale: SiteLocale, productSlug: string, plans: readonly ProductPlan[]) {
  if ((locale !== "zh" && locale !== "en") || !isKimiLegacyReference(productSlug, plans)) return null;
  return entitlementText("kimi-legacy", locale);
}

export function referenceOnlySummary(locale: SiteLocale, productSlug: string, plans: readonly ProductPlan[]) {
  if (plans.some(plan => plan.regions.length)) return null;
  if (plans.some(plan => plan.referencePrices?.length)) return referencePriceCopy(locale, plans).summary;
  if (!isKimiLegacyReference(productSlug, plans)) return null;
  if (locale === "zh") return "旧订阅暂无可供查阅的 App Store 地区标价。请在原账户核对账单。";
  if (locale === "en") return "No regional App Store prices are available for these legacy subscriptions. Check your original account for billing details.";
  return referencePriceCopy(locale, plans).reasons.renewal;
}

const kimiSites = {
  zh: ["Kimi 国际官网", "Kimi 中国大陆官网"],
  en: ["Kimi international site", "Kimi mainland China site"],
};

export function overviewOfficialLinks(locale: SiteLocale, slug: string, officialUrl: string | undefined, label: string) {
  if (slug === "kimi" && (locale === "zh" || locale === "en")) {
    const [international, mainland] = kimiSites[locale];
    return [
      { href: "https://www.kimi.ai/", label: international },
      { href: "https://www.kimi.com/", label: mainland },
    ];
  }
  return officialUrl ? [{ href: officialUrl, label }] : [];
}
