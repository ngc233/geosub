import { formatUsd, getReferenceRegion, type ProductPlan } from "../lib/public-pricing-model.ts";
import { getBillingCycleLabel } from "../lib/billing-cycle-label.ts";
import type { SiteLocale } from "../lib/site-locale";
import { getSharePriceCopy } from "./SharePriceCopy.ts";

type Labels = {
  brand: string; view: (count: number) => string;
  light: string; dark: string; source: string; fx: string; checked: string; failed: string;
};

export const cardLabels = {
  zh: { brand: "全球订阅价格对比", view: n => `在 geosub.org 查看全部 ${n} 个地区价格`, light: "浅色", dark: "深色", source: "来源", fx: "汇率", checked: "校验", failed: "图片生成失败，请重试" },
  "zh-tw": { brand: "全球訂閱價格比較", view: n => `在 geosub.org 查看全部 ${n} 個地區價格`, light: "淺色", dark: "深色", source: "來源", fx: "匯率", checked: "核對", failed: "圖片產生失敗，請重試" },
  en: { brand: "Global subscription price comparison", view: n => `See prices for ${n} ${n === 1 ? "region" : "regions"} at geosub.org`, light: "Light", dark: "Dark", source: "Source", fx: "FX", checked: "Checked", failed: "Couldn’t create image. Try again." },
  ja: { brand: "世界のデジタルサブスクリプション価格", view: n => `geosub.org で全${n}地域の価格を見る`, light: "ライト", dark: "ダーク", source: "出典", fx: "為替", checked: "確認", failed: "画像の生成に失敗しました。再試行してください" },
  ko: { brand: "전 세계 디지털 구독 가격", view: n => `geosub.org에서 ${n}개 지역 가격 보기`, light: "라이트", dark: "다크", source: "출처", fx: "환율", checked: "확인", failed: "이미지를 만들지 못했습니다. 다시 시도하세요" },
  es: { brand: "Precios mundiales de suscripciones digitales", view: n => `Ver precios en geosub.org · ${n} ${n === 1 ? "región" : "regiones"}`, light: "Claro", dark: "Oscuro", source: "Fuente", fx: "Cambio", checked: "Revisión", failed: "Error al crear la imagen. Reintentar" },
  tr: { brand: "Dünya genelinde dijital abonelik fiyatları", view: n => `${n} bölgenin fiyatlarını geosub.org’da gör`, light: "Açık", dark: "Koyu", source: "Kaynak", fx: "Kur", checked: "Kontrol", failed: "Görsel oluşturulamadı. Tekrar dene" },
  ar: { brand: "أسعار الاشتراكات الرقمية حول العالم", view: n => `اطّلع على الأسعار في geosub.org · عدد المناطق ${n}`, light: "فاتح", dark: "داكن", source: "المصدر", fx: "الصرف", checked: "التحقق", failed: "تعذر إنشاء الصورة. حاول مجددًا" },
  fr: { brand: "Prix des abonnements numériques dans le monde", view: n => `Voir les prix sur geosub.org · ${n} région${n === 1 ? "" : "s"}`, light: "Clair", dark: "Sombre", source: "Source", fx: "Change", checked: "Vérifié", failed: "Échec de la création. Réessayer" },
  it: { brand: "Prezzi degli abbonamenti digitali nel mondo", view: n => `Vedi i prezzi su geosub.org · ${n} ${n === 1 ? "regione" : "regioni"}`, light: "Chiaro", dark: "Scuro", source: "Fonte", fx: "Cambio", checked: "Verifica", failed: "Immagine non creata. Riprova" },
  de: { brand: "Digitale Abonnementpreise weltweit", view: n => `Preise für ${n} ${n === 1 ? "Region" : "Regionen"} auf geosub.org ansehen`, light: "Hell", dark: "Dunkel", source: "Quelle", fx: "Kurs", checked: "Geprüft", failed: "Bilderstellung fehlgeschlagen. Erneut versuchen" },
  pt: { brand: "Preços de assinaturas digitais no mundo", view: n => `Ver preços em geosub.org · ${n} ${n === 1 ? "região" : "regiões"}`, light: "Claro", dark: "Escuro", source: "Fonte", fx: "Câmbio", checked: "Verificado", failed: "Erro ao criar imagem. Tentar novamente" },
} satisfies Record<SiteLocale, Labels>;

export function priceCard(plan: ProductPlan, name: string, locale: SiteLocale, verifiedDate: string) {
  // The caller already chose the billing platform. Never select another one here.
  const rows = plan.regions.filter(r => r.dataQuality === "verified" && Number.isFinite(r.priceUsd) && r.priceUsd >= 0)
    .sort((a, b) => a.priceUsd - b.priceUsd || a.code.localeCompare(b.code));
  if (!rows.length || new Set(rows.map(r => r.billingPlatform)).size > 1) return null;
  const low = rows[0], high = rows[rows.length - 1];
  const us = getReferenceRegion({ ...plan, regions: rows });
  const text = getSharePriceCopy(locale, plan.billing);
  const labels = cardLabels[locale];
  const tied = rows.filter(r => formatUsd(r.priceUsd) === formatUsd(low.priceUsd)).length;
  const discount = us && us.priceUsd > 0 ? -Math.round((low.priceUsd - us.priceUsd) / us.priceUsd * 100) : 0;
  const lead = tied > 1 ? text.tiedCheapestRegion(tied) : low.country;
  const chinese = locale === "zh" || locale === "zh-tw";
  const comparison = us && discount > 0 && (discount < 100 || low.priceUsd === 0) && formatUsd(low.priceUsd) !== formatUsd(us.priceUsd);
  const title = comparison && chinese && tied === 1
    ? [lead + (locale === "zh" ? "比美国" : "比美國"), "便宜 " + discount + "%"]
    : [lead, comparison ? text.diffBelow(discount) : (tied > 1 ? "" : text.cheapestRegion + " · ") + formatUsd(low.priceUsd)];
  const source = plan.freshness?.sourceLabel || low.sourceName || low.billingPlatformLabel || low.billingPlatform || "—";
  const fx = plan.freshness?.fxRateDate || low.fxRateDate || "—";
  const coverage = chinese ? rows.length + (locale === "zh" ? " 个地区" : " 個地區") : text.coverage(rows.length);
  const subtitle = `${name} ${getBillingCycleLabel(plan.billing, locale)} · ${coverage} · ${source}`;
  const footer = `${labels.source} ${source} · ${labels.fx} ${fx} · ${labels.checked} ${verifiedDate || "—"} · geosub.org`;
  // A US endpoint is both the reference and an extreme. Label it only once.
  const points = [...new Set(us ? [low, us, high] : [low, high])];
  return { rows, us, points, name, locale, title, subtitle, footer, brand: labels.brand, view: labels.view(rows.length) };
}

export type PriceCard = NonNullable<ReturnType<typeof priceCard>>;
