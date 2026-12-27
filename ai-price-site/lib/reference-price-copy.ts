import type { ReferenceReason } from "./current-price-eligibility.ts";
import type { ProductPlan } from "./public-pricing-model.ts";
import type { SiteLocale } from "./site-locale.ts";

// Ordered columns: heading, neutral availability note and reason labels.
type Labels = readonly [heading: string, note: string, renewal: string, unavailable: string, addon: string,
  cycle: string, promo: string, capacity: string, expired: string];
const labels: Record<SiteLocale, Labels> = {
  zh: ["参考标价", "以下标价仅供查阅，不计入新购价格排名。", "旧档或续费", "该地区商店链接失效", "需另购符合条件的基础套餐", "计费周期待确认", "优惠资格待确认", "套餐规格不同或待核实", "超过核价期限"],
  "zh-tw": ["參考標價", "以下標價僅供查閱，不計入新購價格排名。", "舊方案或續訂", "該地區商店連結失效", "需另購符合條件的基本方案", "計費週期待確認", "優惠資格待確認", "方案規格不同或待核實", "超過核價期限"],
  en: ["Reference prices", "These listings are excluded from new-purchase rankings.", "Legacy or renewal", "Store link unavailable", "Requires an eligible paid plan", "Billing period unconfirmed", "Promotion terms unconfirmed", "Different or unconfirmed plan size", "Verification expired"],
  ja: ["参考価格", "次の表示価格は新規購入のランキング対象外です。", "旧プラン・更新", "ストアのリンクが無効", "対象の有料プランが必要", "請求周期の確認中", "割引条件の確認中", "プランの仕様が異なるか確認中", "確認期限切れ"],
  ko: ["참고 가격", "다음 가격은 신규 구매 순위에서 제외됩니다.", "기존 요금제 또는 갱신", "스토어 링크 이용 불가", "대상 유료 요금제 필요", "결제 주기 확인 중", "할인 조건 확인 중", "요금제 사양이 다르거나 확인 중", "확인 기한 만료"],
  es: ["Precios de referencia", "Estos precios no se incluyen en la clasificación de nuevas compras.", "Plan anterior o renovación", "Enlace de la tienda no disponible", "Requiere un plan de pago válido", "Periodo sin confirmar", "Promoción sin confirmar", "Capacidad diferente o sin confirmar", "Verificación caducada"],
  tr: ["Referans fiyatlar", "Bu fiyatlar yeni satın alma sıralamasına dahil değildir.", "Eski plan veya yenileme", "Mağaza bağlantısı kullanılamıyor", "Uygun bir ücretli plan gerekli", "Dönem doğrulanmadı", "Kampanya koşulları doğrulanmadı", "Kapasite farklı veya doğrulanmadı", "Doğrulama süresi doldu"],
  ar: ["أسعار مرجعية", "لا تدخل هذه الأسعار في ترتيب المشتريات الجديدة.", "خطة سابقة أو تجديد", "رابط المتجر غير متاح", "تتطلب خطة مدفوعة مؤهلة", "دورة الفوترة غير مؤكدة", "شروط العرض غير مؤكدة", "سعة مختلفة أو غير مؤكدة", "انتهت صلاحية التحقق"],
  fr: ["Prix de référence", "Ces prix sont exclus du classement des nouveaux achats.", "Ancienne offre ou renouvellement", "Lien de la boutique indisponible", "Offre payante éligible requise", "Périodicité à confirmer", "Promotion à confirmer", "Capacité différente ou à confirmer", "Vérification expirée"],
  it: ["Prezzi di riferimento", "Questi prezzi sono esclusi dalla classifica dei nuovi acquisti.", "Vecchio piano o rinnovo", "Link allo store non disponibile", "Richiede un piano a pagamento idoneo", "Periodo da confermare", "Promozione da confermare", "Capacità diversa o da confermare", "Verifica scaduta"],
  de: ["Referenzpreise", "Diese Preise zählen nicht zur Rangliste für Neukäufe.", "Alttarif oder Verlängerung", "Store-Link nicht verfügbar", "Geeigneter kostenpflichtiger Tarif erforderlich", "Zeitraum unbestätigt", "Aktionsbedingungen unbestätigt", "Tarifumfang abweichend oder unbestätigt", "Prüffrist abgelaufen"],
  pt: ["Preços de referência", "Estes preços ficam fora da classificação de novas compras.", "Plano anterior ou renovação", "Link da loja indisponível", "Requer plano pago elegível", "Período por confirmar", "Promoção por confirmar", "Capacidade diferente ou por confirmar", "Verificação expirada"],
};

export function referencePriceCopy(locale: SiteLocale, plans: readonly ProductPlan[]) {
  const [heading, note, renewal, unavailable, addon, cycle, promo, capacity, expired] = labels[locale];
  const reasons: Record<ReferenceReason, string> = { renewal, unavailable, addon, cycle, promo, capacity, expired };
  const distinct = new Set(plans.flatMap(plan => plan.referencePrices?.map(price => reasons[price.reason]) ?? []));
  return { heading, note, reasons, summary: [note, ...distinct].join(" · ") };
}
