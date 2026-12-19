import type { SiteLocale } from "./site-locale.ts";

type PurchaseCopy = {
  heading: string;
  compare: (name: string, channel: string) => string;
  pending: string;
};

// Do not inherit subscription or monthly purchasing-power claims on a paid download.
const copy = {
  zh: {
    heading: "一次性购买价",
    compare: (name, channel) => `对比 ${name} 在各地区 ${channel} 的一次性购买价。查看当地标价和汇率折算结果，最终金额以结账页为准。`,
    pending: "暂时没有可比较的地区价格。价格通过核验后，我们会在这里显示当地标价。",
  },
  "zh-tw": {
    heading: "一次性購買價格",
    compare: (name, channel) => `比較 ${name} 在各地區 ${channel} 的一次性購買價格，實際金額以結帳頁面為準。`,
    pending: "目前沒有可比較的地區價格，通過查核後才會顯示當地標價。",
  },
  en: {
    heading: "One-time purchase prices",
    compare: (name, channel) => `Compare one-time ${channel} prices for ${name} by region. Check the local price at checkout.`,
    pending: "There are no comparable regional prices yet. Local prices will appear after verification.",
  },
  ja: {
    heading: "買い切り価格",
    compare: (name, channel) => `${name} の ${channel} での買い切り価格を地域別に比較できます。`,
    pending: "現在、比較できる地域別の価格はありません。確認が完了すると表示されます。",
  },
  ko: {
    heading: "일회성 구매 가격",
    compare: (name, channel) => `${channel}에서 ${name}의 일회성 구매 가격을 지역별로 비교하세요.`,
    pending: "현재 비교할 수 있는 지역별 가격이 없습니다. 확인이 끝나면 가격이 표시됩니다.",
  },
  es: {
    heading: "Precios de compra única",
    compare: (name, channel) => `Compara los precios de compra única de ${name} en ${channel} por región.`,
    pending: "Aún no hay precios regionales comparables. Se mostrarán tras su verificación.",
  },
  tr: {
    heading: "Tek seferlik satın alma fiyatları",
    compare: (name, channel) => `${name} için ${channel} üzerindeki tek seferlik satın alma fiyatlarını bölgelere göre karşılaştırın.`,
    pending: "Henüz karşılaştırılabilir bölgesel fiyat yok. Fiyatlar doğrulandıktan sonra gösterilecek.",
  },
  ar: {
    heading: "أسعار الشراء لمرة واحدة",
    compare: (name, channel) => `قارن أسعار شراء ${name} لمرة واحدة عبر ${channel} حسب المنطقة.`,
    pending: "لا تتوفر حاليًا أسعار إقليمية قابلة للمقارنة. ستظهر الأسعار بعد التحقق منها.",
  },
  fr: {
    heading: "Prix d’achat unique",
    compare: (name, channel) => `Comparez les prix d’achat unique de ${name} sur ${channel} par région.`,
    pending: "Aucun prix régional comparable pour le moment. Les prix seront affichés après vérification.",
  },
  it: {
    heading: "Prezzi di acquisto una tantum",
    compare: (name, channel) => `Confronta i prezzi di acquisto una tantum di ${name} su ${channel} per regione.`,
    pending: "Non sono ancora disponibili prezzi regionali confrontabili. Verranno mostrati dopo la verifica.",
  },
  de: {
    heading: "Einmaliger Kaufpreis",
    compare: (name, channel) => `Vergleichen Sie die einmaligen Kaufpreise für ${name} über ${channel} nach Region.`,
    pending: "Derzeit sind keine vergleichbaren regionalen Preise verfügbar. Die Preise erscheinen nach der Prüfung.",
  },
  pt: {
    heading: "Preços de compra única",
    compare: (name, channel) => `Compare os preços de compra única de ${name} por região em ${channel}.`,
    pending: "Ainda não há preços regionais comparáveis. Os preços serão apresentados após a verificação.",
  },
} satisfies Record<SiteLocale, PurchaseCopy>;

export function getOneTimePurchaseCopy(locale: SiteLocale, name: string, channel: string) {
  const { heading, compare, pending } = copy[locale];
  return {
    heading,
    title: locale === "zh" ? `${name} ${heading}` : `${name} · ${heading}`,
    description: channel === "available sources" ? pending : compare(name, channel),
    pending,
  };
}
