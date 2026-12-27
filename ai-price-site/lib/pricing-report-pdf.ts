import "server-only";

import { getTaxTreatment } from "./pricing-detail-tax.ts";
import { getBillingCycleLabel } from "./billing-cycle-label.ts";
import type { ProductPlan, RegionPrice } from "./public-pricing-model";
import { readFileSync } from "node:fs";
import { incompleteConversion, layoutCopy, reportMetadata } from "./pricing-report-layout-copy.ts";
import { getApprovedLocalBrandAsset } from "./product-brand-assets.ts";
import path from "node:path";
import { getPricingReportFontFiles } from "./pricing-report-fonts.ts";
import { createReportText } from "./pricing-report-text.ts";
import { formatPublicPrice } from "./public-price-format.ts";
import PDFKitDocument from "pdfkit";
import type { PricingReportDataset, PricingReportRow } from "./pricing-report";
import type { SiteLocale } from "./site-locale";

const MARGIN = 40;

const platformNames: Record<string, string> = {
  ios: "App Store", web: "Web", android: "Google Play", steam: "Steam", gift_card: "Gift Card",
};

const dateLabels: Record<SiteLocale, {
  price: string; range: string; missing: string; stale: (days: number) => string; usd: string;
}> = {
  zh: { price: "价格日期", range: "价格日期范围", missing: "日期暂无", stale: n => `超过 ${n} 天未核验`, usd: "美元标价 · 无需折算" },
  "zh-tw": { price: "價格日期", range: "價格日期範圍", missing: "日期暫無", stale: n => `超過 ${n} 天未核驗`, usd: "美元標價 · 無需換算" },
  en: { price: "Price date", range: "Price date range", missing: "Missing dates", stale: n => `Older than ${n} days`, usd: "USD · no conversion" },
  ja: { price: "価格確認日", range: "価格確認日の範囲", missing: "日付なし", stale: n => `確認から${n}日超`, usd: "米ドル建て・換算不要" },
  ko: { price: "가격 확인일", range: "가격 확인 기간", missing: "날짜 없음", stale: n => `확인 후 ${n}일 초과`, usd: "미국 달러 · 환산 불필요" },
  es: { price: "Fecha precio", range: "Fechas de precios", missing: "Sin fecha", stale: n => `Más de ${n} días`, usd: "USD · sin conversión" },
  tr: { price: "Fiyat tarihi", range: "Fiyat tarihleri", missing: "Tarih yok", stale: n => `${n} günden eski`, usd: "USD · dönüşüm yok" },
  ar: { price: "تاريخ السعر", range: "نطاق تواريخ الأسعار", missing: "بلا تاريخ", stale: n => `أقدم من ${n} يومًا`, usd: "بالدولار دون تحويل" },
  fr: { price: "Date du prix", range: "Dates des prix", missing: "Sans date", stale: n => `Plus de ${n} jours`, usd: "USD · sans conversion" },
  it: { price: "Data prezzo", range: "Date dei prezzi", missing: "Senza data", stale: n => `Oltre ${n} giorni`, usd: "USD · senza conversione" },
  de: { price: "Preisdatum", range: "Preiszeitraum", missing: "Ohne Datum", stale: n => `Älter als ${n} Tage`, usd: "USD · ohne Umrechnung" },
  pt: { price: "Data preço", range: "Datas dos preços", missing: "Sem data", stale: n => `Mais de ${n} dias`, usd: "USD · sem conversão" },
};

const reportCopy: Record<SiteLocale, {
  subtitle: string; product: string; plans: string; rows: string; lastVerified: string;
  fxDate: string; generated: string; datasetVersion: string; snapshotId: string;
  howToRead: string; explanation: string; canonicalUrls: string; productPage: string;
  reportUrl: string; billing: (billing: string, count: number) => string; region: string;
  localPrice: string; usd: string; versusUs: string; taxNote: string; source: string;
  continued: string; provenance: string; pricingSources: string; exchangeRates: string;
  fxPending: string; noFx: string; taxTreatment: string; taxExplanation: string; citation: string;
  verification: string; schema: string; page: string; unavailable: string;
  noUsBase: string; baseline: string; sameAsUs: string; urlNotLinked: string; rateDate: string;
  sourceStatus: Record<string, string>;
}> = {
  zh: { subtitle: "当前地区价格、数据来源与引用信息", product: "产品", plans: "已发布套餐", rows: "地区价格记录", lastVerified: "价格最后核验", fxDate: "最新汇率基准日", generated: "生成时间（UTC）", datasetVersion: "数据版本", snapshotId: "快照 ID", howToRead: "如何阅读本报告", explanation: "本报告的每一行均来自产品页面使用的同一份 GeoSub 标准价格数据。来源表示底层价格证据，引用信息说明如何引用本次 GeoSub 数据快照；缺少来源链接时会明确标注。", canonicalUrls: "固定网址", productPage: "产品页面", reportUrl: "报告网址", billing: (billing, count) => `${billing} · ${count} 个地区`, region: "地区", localPrice: "当地价格", usd: "美元", versusUs: "对比美国", taxNote: "税费 / 说明", source: "来源", continued: "续表", provenance: "数据来源与血缘", pricingSources: "价格来源", exchangeRates: "汇率来源", fxPending: "无法折算", noFx: "本次快照未使用汇率。缺少有效汇率时，仅显示当地标价。", taxTreatment: "税费处理", taxExplanation: "税费字段复现 GeoSub 标准数据中各地区的税费口径与说明，仅描述已知的页面展示价格处理方式，不构成税务建议。", citation: "建议引用格式", verification: "核验元数据", schema: "结构版本", page: "第 {page} 页", unavailable: "暂无", noUsBase: "无美国基准", baseline: "基准", sameAsUs: "同价", urlNotLinked: "未提供链接", rateDate: "汇率日期", sourceStatus: { official: "官方", linked: "有链接", named: "已注明", unlinked: "未链接" } },
  "zh-tw": { subtitle: "目前地區價格、資料來源與引用資訊", product: "產品", plans: "已發布方案", rows: "地區價格記錄", lastVerified: "價格最後核驗", fxDate: "最新匯率基準日", generated: "產生時間（UTC）", datasetVersion: "資料版本", snapshotId: "快照 ID", howToRead: "如何閱讀本報告", explanation: "本報告每一列均來自產品頁面使用的同一份 GeoSub 標準價格資料。來源表示底層價格證據，引用資訊說明如何引用本次 GeoSub 資料快照；缺少來源連結時會明確標示。", canonicalUrls: "固定網址", productPage: "產品頁面", reportUrl: "報告網址", billing: (billing, count) => `${billing} · ${count} 個地區`, region: "地區", localPrice: "當地價格", usd: "美元", versusUs: "對比美國", taxNote: "稅費 / 說明", source: "來源", continued: "續表", provenance: "資料來源與血緣", pricingSources: "價格來源", exchangeRates: "匯率來源", fxPending: "無法換算", noFx: "本次快照未使用匯率。缺少有效匯率時，僅顯示當地標價。", taxTreatment: "稅費處理", taxExplanation: "稅費欄位重現 GeoSub 標準資料中各地區的稅費口徑與說明，僅描述已知的頁面顯示價格處理方式，不構成稅務建議。", citation: "建議引用格式", verification: "核驗中繼資料", schema: "結構版本", page: "第 {page} 頁", unavailable: "暫無", noUsBase: "無美國基準", baseline: "基準", sameAsUs: "同價", urlNotLinked: "未提供連結", rateDate: "匯率日期", sourceStatus: { official: "官方", linked: "有連結", named: "已註明", unlinked: "未連結" } },
  en: { subtitle: "Current regional prices, provenance and citation metadata", product: "Product", plans: "Published plans", rows: "Regional price rows", lastVerified: "Last price verification", fxDate: "Latest exchange-rate date", generated: "Generated at (UTC)", datasetVersion: "Dataset version", snapshotId: "Snapshot ID", howToRead: "How to read this report", explanation: "Every row is generated from the same canonical GeoSub pricing dataset used by the product page. Source identifies the underlying price evidence. Citation explains how to reference this GeoSub snapshot. Missing source links remain explicitly unlinked.", canonicalUrls: "Canonical URLs", productPage: "Product page", reportUrl: "Report URL", billing: (billing, count) => `${billing} - ${count} regions`, region: "Region", localPrice: "Local price", usd: "USD", versusUs: "vs US", taxNote: "Tax / note", source: "Source", continued: "continued", provenance: "Data provenance", pricingSources: "Pricing sources", exchangeRates: "Exchange rates", fxPending: "No FX", noFx: "This snapshot uses no exchange rates. Without a valid rate, only the local price is shown.", taxTreatment: "Tax treatment", taxExplanation: "Tax fields reproduce the canonical GeoSub tax treatment and note for each published regional price. They describe displayed-price treatment where known and are not tax advice.", citation: "Suggested citation", verification: "Verification metadata", schema: "Schema", page: "Page {page}", unavailable: "Not available", noUsBase: "No US base", baseline: "Baseline", sameAsUs: "Same as US", urlNotLinked: "URL not linked", rateDate: "rate date", sourceStatus: { official: "official", linked: "linked", named: "named", unlinked: "unlinked" } },
  ja: {} as never, ko: {} as never, es: {} as never, tr: {} as never, ar: {} as never, fr: {} as never, it: {} as never, de: {} as never, pt: {} as never,
};

for (const locale of ["ja", "ko", "es", "tr", "ar", "fr", "it", "de", "pt"] as const) {
  reportCopy[locale] = { ...reportCopy.en, sourceStatus: { ...reportCopy.en.sourceStatus } };
}

Object.assign(reportCopy.ja, { subtitle: "現在の地域別価格、データ出典、引用情報", product: "製品", plans: "公開プラン", rows: "地域別価格件数", lastVerified: "価格の最終確認日", fxDate: "最新の為替レート日", generated: "生成日時（UTC）", datasetVersion: "データセット版", snapshotId: "スナップショット ID", howToRead: "このレポートの読み方", canonicalUrls: "固定 URL", productPage: "製品ページ", reportUrl: "レポート URL", billing: (billing: string, count: number) => `${billing} · ${count}地域`, region: "地域", localPrice: "現地価格", versusUs: "米国比", taxNote: "税 / 注記", source: "出典", continued: "続き", provenance: "データの出典", pricingSources: "価格情報源", exchangeRates: "為替レート", taxTreatment: "税の扱い", citation: "推奨引用形式", verification: "検証メタデータ", page: "{page} ページ", unavailable: "利用不可", noUsBase: "米国基準なし", baseline: "基準", sameAsUs: "同額", urlNotLinked: "URL 未登録", rateDate: "レート日", sourceStatus: { official: "公式", linked: "リンクあり", named: "名称あり", unlinked: "未リンク" } });
Object.assign(reportCopy.ko, { subtitle: "현재 지역별 가격, 데이터 출처 및 인용 정보", product: "제품", plans: "공개 요금제", rows: "지역 가격 항목", lastVerified: "가격 최종 확인", fxDate: "최신 환율 날짜", generated: "생성 시각(UTC)", datasetVersion: "데이터 버전", snapshotId: "스냅샷 ID", howToRead: "보고서 읽는 방법", canonicalUrls: "고정 URL", productPage: "제품 페이지", reportUrl: "보고서 URL", billing: (billing: string, count: number) => `${billing} · ${count}개 지역`, region: "지역", localPrice: "현지 가격", versusUs: "미국 대비", taxNote: "세금 / 설명", source: "출처", continued: "계속", provenance: "데이터 출처", pricingSources: "가격 출처", exchangeRates: "환율 출처", taxTreatment: "세금 처리", citation: "권장 인용 형식", verification: "검증 메타데이터", page: "{page}페이지", unavailable: "없음", noUsBase: "미국 기준 없음", baseline: "기준", sameAsUs: "동일 가격", urlNotLinked: "URL 없음", rateDate: "환율 날짜", sourceStatus: { official: "공식", linked: "링크됨", named: "명시됨", unlinked: "미연결" } });
Object.assign(reportCopy.es, { subtitle: "Precios regionales actuales, procedencia y datos de citación", product: "Producto", plans: "Planes publicados", rows: "Registros regionales", lastVerified: "Última verificación", fxDate: "Fecha de cambio más reciente", generated: "Generado (UTC)", datasetVersion: "Versión de datos", snapshotId: "ID de captura", howToRead: "Cómo leer este informe", canonicalUrls: "URL permanentes", productPage: "Página del producto", reportUrl: "URL del informe", billing: (billing: string, count: number) => `${billing} · ${count} regiones`, region: "Región", localPrice: "Precio local", versusUs: "vs. EE. UU.", taxNote: "Impuestos / nota", source: "Fuente", continued: "continuación", provenance: "Procedencia de los datos", pricingSources: "Fuentes de precios", exchangeRates: "Tipos de cambio", taxTreatment: "Tratamiento fiscal", citation: "Cita sugerida", verification: "Metadatos de verificación", page: "Página {page}", unavailable: "No disponible", noUsBase: "Sin base de EE. UU.", baseline: "Base", sameAsUs: "Igual", urlNotLinked: "URL no enlazada", rateDate: "fecha del tipo", sourceStatus: { official: "oficial", linked: "enlazada", named: "identificada", unlinked: "sin enlace" } });
Object.assign(reportCopy.tr, { subtitle: "Güncel bölgesel fiyatlar, veri kaynakları ve atıf bilgileri", product: "Ürün", plans: "Yayımlanan planlar", rows: "Bölgesel fiyat satırları", lastVerified: "Son fiyat doğrulaması", fxDate: "Son kur tarihi", generated: "Oluşturulma (UTC)", datasetVersion: "Veri sürümü", snapshotId: "Anlık görüntü kimliği", howToRead: "Bu rapor nasıl okunur", canonicalUrls: "Kalıcı URL'ler", productPage: "Ürün sayfası", reportUrl: "Rapor URL'si", billing: (billing: string, count: number) => `${billing} · ${count} bölge`, region: "Bölge", localPrice: "Yerel fiyat", versusUs: "ABD'ye göre", taxNote: "Vergi / not", source: "Kaynak", continued: "devam", provenance: "Veri kaynağı", pricingSources: "Fiyat kaynakları", exchangeRates: "Döviz kurları", taxTreatment: "Vergi uygulaması", citation: "Önerilen atıf", verification: "Doğrulama bilgileri", page: "Sayfa {page}", unavailable: "Mevcut değil", noUsBase: "ABD tabanı yok", baseline: "Temel", sameAsUs: "Aynı fiyat", urlNotLinked: "URL bağlı değil", rateDate: "kur tarihi", sourceStatus: { official: "resmî", linked: "bağlantılı", named: "belirtilmiş", unlinked: "bağlantısız" } });
Object.assign(reportCopy.ar, { subtitle: "الأسعار الإقليمية الحالية ومصادر البيانات ومعلومات الاقتباس", product: "المنتج", plans: "الخطط المنشورة", rows: "سجلات الأسعار الإقليمية", lastVerified: "آخر تحقق من السعر", fxDate: "أحدث تاريخ لسعر الصرف", generated: "وقت الإنشاء (UTC)", datasetVersion: "إصدار البيانات", snapshotId: "معرف اللقطة", howToRead: "كيفية قراءة التقرير", canonicalUrls: "الروابط الثابتة", productPage: "صفحة المنتج", reportUrl: "رابط التقرير", billing: (billing: string, count: number) => `${billing} · ${count} منطقة`, region: "المنطقة", localPrice: "السعر المحلي", versusUs: "مقابل أمريكا", taxNote: "الضريبة / ملاحظة", source: "المصدر", continued: "تابع", provenance: "مصادر البيانات", pricingSources: "مصادر الأسعار", exchangeRates: "أسعار الصرف", taxTreatment: "المعالجة الضريبية", citation: "صيغة الاقتباس المقترحة", verification: "بيانات التحقق", page: "الصفحة {page}", unavailable: "غير متاح", noUsBase: "لا يوجد أساس أمريكي", baseline: "الأساس", sameAsUs: "مطابق", urlNotLinked: "الرابط غير متوفر", rateDate: "تاريخ الصرف", sourceStatus: { official: "رسمي", linked: "مرتبط", named: "مذكور", unlinked: "غير مرتبط" } });
Object.assign(reportCopy.fr, { subtitle: "Prix régionaux actuels, provenance et informations de citation", product: "Produit", plans: "Offres publiées", rows: "Lignes de prix régionales", lastVerified: "Dernière vérification", fxDate: "Dernière date de change", generated: "Généré (UTC)", datasetVersion: "Version des données", snapshotId: "ID de capture", howToRead: "Comment lire ce rapport", canonicalUrls: "URL permanentes", productPage: "Page produit", reportUrl: "URL du rapport", billing: (billing: string, count: number) => `${billing} · ${count} régions`, region: "Région", localPrice: "Prix local", versusUs: "vs États-Unis", taxNote: "Taxe / note", source: "Source", continued: "suite", provenance: "Provenance des données", pricingSources: "Sources tarifaires", exchangeRates: "Taux de change", taxTreatment: "Traitement fiscal", citation: "Citation suggérée", verification: "Métadonnées de vérification", page: "Page {page}", unavailable: "Indisponible", noUsBase: "Sans base US", baseline: "Référence", sameAsUs: "Même prix", urlNotLinked: "URL non liée", rateDate: "date du taux", sourceStatus: { official: "officielle", linked: "liée", named: "nommée", unlinked: "non liée" } });
Object.assign(reportCopy.it, { subtitle: "Prezzi regionali attuali, provenienza e dati di citazione", product: "Prodotto", plans: "Piani pubblicati", rows: "Righe di prezzo regionali", lastVerified: "Ultima verifica", fxDate: "Data cambio più recente", generated: "Generato (UTC)", datasetVersion: "Versione dati", snapshotId: "ID snapshot", howToRead: "Come leggere il rapporto", canonicalUrls: "URL permanenti", productPage: "Pagina prodotto", reportUrl: "URL rapporto", billing: (billing: string, count: number) => `${billing} · ${count} regioni`, region: "Regione", localPrice: "Prezzo locale", versusUs: "vs USA", taxNote: "Imposte / nota", source: "Fonte", continued: "continua", provenance: "Provenienza dei dati", pricingSources: "Fonti dei prezzi", exchangeRates: "Tassi di cambio", taxTreatment: "Trattamento fiscale", citation: "Citazione suggerita", verification: "Metadati di verifica", page: "Pagina {page}", unavailable: "Non disponibile", noUsBase: "Nessuna base USA", baseline: "Base", sameAsUs: "Pari", urlNotLinked: "URL non collegato", rateDate: "data del tasso", sourceStatus: { official: "ufficiale", linked: "collegata", named: "indicata", unlinked: "non collegata" } });
Object.assign(reportCopy.de, { subtitle: "Aktuelle regionale Preise, Datenherkunft und Zitierangaben", product: "Produkt", plans: "Veröffentlichte Tarife", rows: "Regionale Preiszeilen", lastVerified: "Letzte Preisprüfung", fxDate: "Letztes Wechselkursdatum", generated: "Erstellt (UTC)", datasetVersion: "Datenversion", snapshotId: "Snapshot-ID", howToRead: "So lesen Sie den Bericht", canonicalUrls: "Permanente URLs", productPage: "Produktseite", reportUrl: "Berichts-URL", billing: (billing: string, count: number) => `${billing} · ${count} Regionen`, region: "Region", localPrice: "Lokaler Preis", versusUs: "ggü. USA", taxNote: "Steuer / Hinweis", source: "Quelle", continued: "Fortsetzung", provenance: "Datenherkunft", pricingSources: "Preisquellen", exchangeRates: "Wechselkurse", taxTreatment: "Steuerbehandlung", citation: "Empfohlene Quellenangabe", verification: "Prüfmetadaten", page: "Seite {page}", unavailable: "Nicht verfügbar", noUsBase: "Keine US-Basis", baseline: "Basis", sameAsUs: "Preisgleich", urlNotLinked: "URL nicht verknüpft", rateDate: "Kursdatum", sourceStatus: { official: "offiziell", linked: "verknüpft", named: "benannt", unlinked: "nicht verknüpft" } });
Object.assign(reportCopy.pt, { subtitle: "Preços regionais atuais, proveniência e dados de citação", product: "Produto", plans: "Planos publicados", rows: "Linhas de preços regionais", lastVerified: "Última verificação", fxDate: "Data de câmbio mais recente", generated: "Gerado (UTC)", datasetVersion: "Versão dos dados", snapshotId: "ID do snapshot", howToRead: "Como ler este relatório", canonicalUrls: "URLs permanentes", productPage: "Página do produto", reportUrl: "URL do relatório", billing: (billing: string, count: number) => `${billing} · ${count} regiões`, region: "Região", localPrice: "Preço local", versusUs: "vs EUA", taxNote: "Imposto / nota", source: "Fonte", continued: "continuação", provenance: "Proveniência dos dados", pricingSources: "Fontes de preços", exchangeRates: "Taxas de câmbio", taxTreatment: "Tratamento fiscal", citation: "Citação sugerida", verification: "Metadados de verificação", page: "Página {page}", unavailable: "Indisponível", noUsBase: "Sem base dos EUA", baseline: "Base", sameAsUs: "Igual", urlNotLinked: "URL não vinculada", rateDate: "data da taxa", sourceStatus: { official: "oficial", linked: "vinculada", named: "identificada", unlinked: "sem vínculo" } });

Object.assign(reportCopy.ja, { explanation: "各行は製品ページと同じ GeoSub 標準価格データから生成されています。出典は価格の根拠を示し、引用情報はこのデータスナップショットの参照方法を示します。出典 URL がない場合は明記されます。", fxPending: "換算不可", noFx: "このスナップショットでは為替レートを使用していません。有効なレートがない場合は現地価格のみを表示します。", taxExplanation: "税項目は各地域価格の GeoSub 標準税区分と注記を再掲しています。既知の表示価格の扱いを示すもので、税務上の助言ではありません。" });
Object.assign(reportCopy.ko, { explanation: "각 행은 제품 페이지와 동일한 GeoSub 표준 가격 데이터에서 생성됩니다. 출처는 가격 근거를, 인용 정보는 이 데이터 스냅샷을 참조하는 방법을 설명합니다. 출처 URL이 없으면 명확히 표시합니다.", fxPending: "환산 불가", noFx: "이 스냅샷에는 환율이 적용되지 않았습니다. 유효한 환율이 없으면 현지 가격만 표시합니다.", taxExplanation: "세금 항목은 각 지역 가격의 GeoSub 표준 세금 처리와 설명을 재현합니다. 알려진 표시 가격 처리 방식만 설명하며 세무 조언이 아닙니다." });
Object.assign(reportCopy.es, { explanation: "Cada fila procede del mismo conjunto de datos canónico de GeoSub que utiliza la página del producto. La fuente identifica la evidencia del precio y la cita explica cómo referenciar esta captura. Las URL ausentes se indican expresamente.", fxPending: "Sin tipo", noFx: "No se aplicaron tipos de cambio en esta captura. Sin un tipo válido solo se muestra el precio local.", taxExplanation: "Los campos fiscales reproducen el tratamiento y la nota canónicos de GeoSub para cada precio regional. Describen el precio mostrado cuando se conoce y no constituyen asesoramiento fiscal." });
Object.assign(reportCopy.tr, { explanation: "Her satır, ürün sayfasında kullanılan aynı GeoSub standart fiyat veri kümesinden üretilir. Kaynak fiyat kanıtını, atıf bilgisi ise bu veri anlık görüntüsünün nasıl referans verileceğini açıklar. Eksik kaynak URL'leri açıkça belirtilir.", fxPending: "Kur yok", noFx: "Bu anlık görüntüde döviz kuru kullanılmadı. Geçerli kur yoksa yalnızca yerel fiyat gösterilir.", taxExplanation: "Vergi alanları her bölgesel fiyat için GeoSub standart vergi uygulamasını ve notunu yeniden üretir. Bilinen görüntülenen fiyat uygulamasını açıklar ve vergi danışmanlığı değildir." });
Object.assign(reportCopy.ar, { explanation: "يتم إنشاء كل صف من مجموعة بيانات الأسعار القياسية نفسها في GeoSub والمستخدمة في صفحة المنتج. يحدد المصدر دليل السعر، وتوضح معلومات الاقتباس كيفية الإشارة إلى لقطة البيانات هذه. ويشار بوضوح إلى روابط المصادر المفقودة.", fxPending: "لا يوجد صرف", noFx: "لم تُستخدم أسعار صرف في هذه اللقطة. عند عدم توفر سعر صرف صالح، يُعرض السعر المحلي فقط.", taxExplanation: "تعرض حقول الضرائب معالجة GeoSub القياسية وملاحظتها لكل سعر إقليمي. وهي تصف معالجة السعر المعروض عند معرفتها ولا تمثل مشورة ضريبية." });
Object.assign(reportCopy.fr, { explanation: "Chaque ligne provient du même jeu de données tarifaires canonique GeoSub que la page produit. La source identifie la preuve du prix et la citation indique comment référencer cette capture. Les URL manquantes sont signalées explicitement.", fxPending: "Taux absent", noFx: "Aucun taux de change utilisé dans cette capture. Sans taux valide, seul le prix local est affiché.", taxExplanation: "Les champs fiscaux reproduisent le traitement et la note canoniques GeoSub pour chaque prix régional. Ils décrivent le prix affiché lorsqu'il est connu et ne constituent pas un conseil fiscal." });
Object.assign(reportCopy.it, { explanation: "Ogni riga proviene dallo stesso set di dati canonico GeoSub usato dalla pagina del prodotto. La fonte identifica la prova del prezzo e la citazione spiega come fare riferimento a questo snapshot. Le URL mancanti sono indicate esplicitamente.", fxPending: "Cambio n.d.", noFx: "Questa istantanea non usa tassi di cambio. Se manca un tasso valido, viene mostrato solo il prezzo locale.", taxExplanation: "I campi fiscali riproducono il trattamento e la nota canonici GeoSub per ogni prezzo regionale. Descrivono il prezzo visualizzato quando noto e non costituiscono consulenza fiscale." });
Object.assign(reportCopy.de, { explanation: "Jede Zeile stammt aus demselben kanonischen GeoSub-Preissatz wie die Produktseite. Die Quelle bezeichnet den Preisnachweis, die Zitierangabe erklärt die Referenz auf diesen Snapshot. Fehlende Quell-URLs werden ausdrücklich markiert.", fxPending: "Kein Kurs", noFx: "Für diese Momentaufnahme wurde kein Wechselkurs verwendet. Ohne gültigen Kurs wird nur der lokale Preis angezeigt.", taxExplanation: "Die Steuerfelder geben die kanonische GeoSub-Steuerbehandlung und den Hinweis für jeden regionalen Preis wieder. Sie beschreiben bekannte Anzeigepreise und sind keine Steuerberatung." });
Object.assign(reportCopy.pt, { explanation: "Cada linha vem do mesmo conjunto de dados canónico de preços GeoSub utilizado na página do produto. A fonte identifica a evidência do preço e a citação explica como referenciar este snapshot. URLs ausentes são indicadas explicitamente.", fxPending: "Sem câmbio", noFx: "Esta captura não usa taxas de câmbio. Sem uma taxa válida, só se mostra o preço local.", taxExplanation: "Os campos fiscais reproduzem o tratamento e a nota canónicos da GeoSub para cada preço regional. Descrevem o preço apresentado quando conhecido e não constituem aconselhamento fiscal." });

type Treatment = NonNullable<RegionPrice["taxTreatment"]> | "tax_included" | "tax_excluded";
const taxTreatmentCopy: Record<SiteLocale, Record<Treatment, string>> = {
  zh: { included_likely: "通常含税 · 未确认", varies_by_region: "因地区而异", checkout_may_add: "结账时可能加税", unknown: "税费未知", tax_included: "已含税", tax_excluded: "未含税" },
  "zh-tw": { included_likely: "通常含稅 · 未確認", varies_by_region: "因地區而異", checkout_may_add: "結帳時可能加稅", unknown: "稅費未知", tax_included: "已含稅", tax_excluded: "未含稅" },
  en: { included_likely: "Usually included · unconfirmed", varies_by_region: "Depends on region", checkout_may_add: "Tax may be added at checkout", unknown: "Tax unknown", tax_included: "Tax included", tax_excluded: "Tax excluded" },
  ja: { included_likely: "通常は税込・未確認", varies_by_region: "地域により異なる", checkout_may_add: "決済時に課税の可能性あり", unknown: "税区分不明", tax_included: "税込", tax_excluded: "税別" },
  ko: { included_likely: "일반적으로 세금 포함 · 미확인", varies_by_region: "지역별로 다름", checkout_may_add: "결제 시 과세 가능", unknown: "세금 여부 미상", tax_included: "세금 포함", tax_excluded: "세금 별도" },
  es: { included_likely: "Suele incluir impuestos · sin confirmar", varies_by_region: "Depende de la región", checkout_may_add: "Posibles impuestos al pagar", unknown: "Impuestos no confirmados", tax_included: "Impuestos incluidos", tax_excluded: "Impuestos no incluidos" },
  tr: { included_likely: "Genelde vergi dahil · teyitsiz", varies_by_region: "Bölgeye göre değişir", checkout_may_add: "Ödemede vergi eklenebilir", unknown: "Vergi durumu bilinmiyor", tax_included: "Vergi dahil", tax_excluded: "Vergi hariç" },
  ar: { included_likely: "شامل الضريبة عادةً · غير مؤكد", varies_by_region: "يختلف حسب المنطقة", checkout_may_add: "قد تُضاف ضريبة عند الدفع", unknown: "الضريبة غير مؤكدة", tax_included: "شامل الضريبة", tax_excluded: "غير شامل الضريبة" },
  fr: { included_likely: "Taxes généralement incluses · non confirmé", varies_by_region: "Selon la région", checkout_may_add: "Taxes possibles au paiement", unknown: "Fiscalité non confirmée", tax_included: "Taxes incluses", tax_excluded: "Taxes non incluses" },
  it: { included_likely: "Imposte di solito incluse · non confermato", varies_by_region: "Dipende dalla regione", checkout_may_add: "Possibili imposte al pagamento", unknown: "Imposte non confermate", tax_included: "Imposte incluse", tax_excluded: "Imposte escluse" },
  de: { included_likely: "Meist inkl. Steuer · unbestätigt", varies_by_region: "Regional unterschiedlich", checkout_may_add: "Steuer beim Bezahlen möglich", unknown: "Steuerstatus unbekannt", tax_included: "Steuer enthalten", tax_excluded: "Steuer nicht enthalten" },
  pt: { included_likely: "Impostos geralmente incluídos · por confirmar", varies_by_region: "Depende da região", checkout_may_add: "Possíveis impostos no pagamento", unknown: "Impostos não confirmados", tax_included: "Impostos incluídos", tax_excluded: "Impostos não incluídos" },
};

export function formatTaxNote(value: string, note: string, locale: SiteLocale) {
  const separator = ["zh", "zh-tw", "ja"].includes(locale) ? "；"
    : locale === "ko" ? "; " : locale === "ar" ? "، " : ". ";
  const label = formatTaxTreatment(value, locale);
  return note.trim() ? label + separator + note.trim() : label;
}

function formatTaxTreatment(value: string, locale: SiteLocale) {
  const key = value === "tax_included" || value === "tax_excluded" ? value : getTaxTreatment(value);
  return taxTreatmentCopy[locale][key ?? "unknown"];
}


// Supplement only the cycles whose shared web labels fall back to English.
const reportCycles: Record<SiteLocale, Record<Exclude<ProductPlan["billing"], "monthly" | "yearly" | "weekly" | "one_time">, string>> = {
  zh: { quarterly: "季付", lifetime: "终身", unknown: "周期待核" },
  "zh-tw": { quarterly: "季付", lifetime: "終身", unknown: "週期待核" },
  en: { quarterly: "Per quarter", lifetime: "For life", unknown: "Billing varies" },
  ja: { quarterly: "四半期払い", lifetime: "買い切り（無期限）", unknown: "請求周期未確認" },
  ko: { quarterly: "분기별", lifetime: "평생 이용", unknown: "주기 미확인" },
  es: { quarterly: "Trimestral", lifetime: "De por vida", unknown: "Periodo sin confirmar" },
  tr: { quarterly: "Üç aylık", lifetime: "Ömür boyu", unknown: "Dönem belirsiz" },
  ar: { quarterly: "ربع سنوي", lifetime: "مدى الحياة", unknown: "الدورة غير مؤكدة" },
  fr: { quarterly: "Trimestriel", lifetime: "À vie", unknown: "Période non confirmée" },
  it: { quarterly: "Trimestrale", lifetime: "A vita", unknown: "Periodo non confermato" },
  de: { quarterly: "Vierteljährlich", lifetime: "Lebenslang", unknown: "Zeitraum unbestätigt" },
  pt: { quarterly: "Trimestral", lifetime: "Vitalício", unknown: "Período por confirmar" },
};

export function reportBilling(value: string, locale: SiteLocale) {
  if (value === "quarterly" || value === "lifetime") return reportCycles[locale][value];
  if (value !== "monthly" && value !== "yearly" && value !== "weekly" && value !== "one_time") {
    return reportCycles[locale].unknown;
  }
  if (locale === "en" && value !== "one_time") return { monthly: "Per month", weekly: "Per week", yearly: "Per year" }[value];
  return getBillingCycleLabel(value, locale);
}

function formatLocal(row: PricingReportRow, locale: SiteLocale) {
  if (row.localPrice === null || !row.localCurrency) return reportCopy[locale].unavailable;
  return `${row.localCurrency} ${row.localPrice.toLocaleString(locale, { maximumFractionDigits: 2 })}`;
}

function formatDifference(row: PricingReportRow, copy: typeof reportCopy.en) {
  const value = row.differenceVsUsPercent;
  if (value === null) return copy.noUsBase;
  if (row.regionCode === "US") return copy.baseline;
  if (value === 0) return copy.sameAsUs;
  if (Math.abs(value) < 0.05) return "~0%";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function reportLink(value: string | null) {
  if (!value || /\s/.test(value)) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function renderPricingReportPdf(dataset: PricingReportDataset) {
  const copy = reportCopy[dataset.locale];
  const files = getPricingReportFontFiles(dataset.locale);
  const resolveFont = (fontPath: string) => fontPath.startsWith("assets/")
    ? path.join(/* turbopackIgnore: true */ process.cwd(), ...fontPath.split("/"))
    : path.join(/* turbopackIgnore: true */ process.cwd(), "node_modules", ...fontPath.split("/"));
  const regularFont = resolveFont(files.regular);
  const boldFont = resolveFont(files.bold);
  const doc = new PDFKitDocument({ size: "A4", margins: { top: 65, bottom: 64, left: MARGIN, right: MARGIN }, bufferPages: true, font: regularFont, info: {
    Title: dataset.reportTitle,
    Author: "GeoSub",
    Subject: copy.subtitle,
    Keywords: `GeoSub, ${dataset.productName}, global pricing`,
    Creator: "GeoSub Global Pricing Report Export",
  } });
  const fallbacks = [
    "assets/fonts/GeoSubReportSC-Regular.ttf",
    "assets/fonts/GeoSubReportKR-Regular.ttf",
    "assets/fonts/GeoSubReportArabic-Regular.ttf",
  ].map(resolveFont);
  const names = createReportText(doc, [regularFont, ...fallbacks]);
  const strong = createReportText(doc, [boldFont, ...fallbacks.map(f => f.replace("-Regular.ttf", "-Bold.ttf"))]);
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const output = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });
  const {locale, rows, freshness: f} = dataset;
  const t = layoutCopy[locale], dates = dateLabels[locale], rtl = locale === "ar";
  const ink = "#15171A", sub = "#3D4450", muted = "#5B616B", border = "#E4E4DF";
  const green = "#3F6212", orange = "#9A3412", lime = "#F7FEE7", peach = "#FCEBE2", gray = "#F0F0EC";
  const W = doc.page.width - 2 * MARGIN;
  const left = (x: number, w: number) => MARGIN + (rtl ? W - x - w : x);
  const box = (x: number, y: number, w: number, h: number, fill: string, r = 0) => {
    doc.roundedRect(left(x,w),y,w,h,r);
    if (r > 5) doc.lineWidth(.65).fillAndStroke(fill,fill === lime ? "#84CC16" : border);
    else doc.fill(fill);
  };
  const rule = (y: number, x = 0, w = W) => {
    doc.moveTo(left(x,w),y).lineTo(left(x,w)+w,y).lineWidth(.55).stroke(border);
  };
  const wrap = (s: string, w: number, size = 8.3) =>
    names.layout(s,w,size).lines.map(l => l.runs.map(r => r.text).join(""));
  // Draw each script with its own face and baseline. Keep prices, codes and
  // ISO dates in LTR runs when the surrounding table is mirrored.
  function text(s: string, x: number, y: number, w: number, size = 8.3, bold = false, color = ink, end = false) {
    if (!s) return;
    const chunks = rtl && !/[\p{Script=Han}\p{Script=Hangul}]/u.test(s) && /\p{Script=Arabic}/u.test(s)
      ? s.split(/(https?:\/\/[^ ]+|[A-Za-z0-9$()+~%./,:_–-]+(?: [A-Za-z0-9$()+~%./,:_–-]+)*)/).reverse() : [s];
    const runs = chunks.flatMap(part => (bold ? strong : names).lineFor(part,size).runs);
    const width = runs.reduce((sum,r) => sum+r.width,0);
    const scale = Math.min(1,w/(width || 1));
    const start = left(x,w) + (end !== rtl ? w-width*scale : 0);
    doc.save().translate(start,y+size*.82).scale(scale,1).fillColor(color);
    let dx = 0;
    for (const run of runs) {
      doc.font(run.font).fontSize(size).text(run.text,dx,0,{width:Math.max(w,run.width+.1),lineBreak:false,baseline:"alphabetic",features:["tnum"]});
      dx += run.width;
    }
    doc.restore();
  }
  const asset = getApprovedLocalBrandAsset(dataset.productSlug);
  const local = (file: string) => path.join(/* turbopackIgnore: true */ process.cwd(),"public",file);
  const logo = readFileSync(local("brand/geosub-lockup-light.svg"),"utf8");
  const imagePath = asset?.path && local(asset.path);
  // PDFKit accepts JPEG/PNG. Convert only registered WebP artwork, once per report.
  const artwork = imagePath?.endsWith(".webp")
    ? await (await import("sharp")).default(imagePath).png().toBuffer() : imagePath;
  function icon(x: number,y: number,h: number) {
    if (!asset?.path || !artwork) return;
    const px = left(x,h);
    doc.save().roundedRect(px,y,h,h,h*.22).clip()
      .image(artwork,px,y,{[asset.displayMode === "app-icon" ? "cover" : "fit"]:[h,h],align:"center",valign:"center"}).restore();
  }
  const section = (s: string,y: number) => text(s,0,y,W,11.5,true);
  const groups = new Map<string,PricingReportRow[]>();
  for (const r of rows) {
    if (!groups.has(r.planSlug)) groups.set(r.planSlug,[]);
    groups.get(r.planSlug)!.push(r);
  }
  const plans = [...groups.values()].map(list => {
    // The dataset already sorts on unrounded quotes, with missing quotes last.
    const first = list[0], us = list.find(r=>r.regionCode==="US");
    // Like the plan page, compare the entire scope or show no extrema at all.
    const pending = list.filter(r => r.usdEquivalent === null).length;
    const lo = pending ? undefined : first;
    const hi = pending ? undefined : list.at(-1);
    const ratio = lo?.usdEquivalent && hi?.usdEquivalent ? (hi.usdEquivalent/lo.usdEquivalent).toFixed(2)+"×" : "—";
    const platform = platformNames[first.billingPlatform] ?? first.billingPlatform;
    const cycle = reportBilling(first.billingCycle,locale);
    const unit = first.billingCycle==="monthly" ? (rtl ? " " : "/")+t.month : "";
    const name = first.planName.replace(dataset.productName+" ","");
    return {list,first,lo,hi,us,ratio,platform,cycle,unit,name,pending};
  });
  type Row = PricingReportRow;
  const usd = (r?: Row) => !r ? "—" : r.usdEquivalent===null ? copy.fxPending : formatPublicPrice(r.usdEquivalent,"USD",locale);
  const diff = (r: Row) => r.usdEquivalent===null ? "—" : formatDifference(r,copy);
  const tone = (r: Row) => (r.differenceVsUsPercent??0)<0 ? green : (r.differenceVsUsPercent??0)>0 ? orange : ink;
  const tag = (r: Row) => r.taxTreatment==="included_likely" ? t.likely
    : r.taxTreatment==="varies_by_region" ? t.varies : formatTaxTreatment(r.taxTreatment,locale);
  const meta = reportMetadata[locale];
  const rep = plans.find(p=>p.first.planSlug===dataset.defaultPlan) ?? plans[0];
  const cohort = plans.filter(p => p.platform === rep.platform && p.first.billingCycle === rep.first.billingCycle);
  const pending = cohort.reduce((sum, p) => sum + p.pending, 0);
  const best = pending ? undefined : cohort.sort((a,b) => a.first.usdEquivalent! - b.first.usdEquivalent!)[0];
  const second = best === rep ? plans[plans.indexOf(rep)+1] : rep;
  const unavailable = incompleteConversion[locale];
  const range = f.earliest ? f.earliest+" – "+f.latest : copy.unavailable;
  const rates = f.rates.map(r=>[r.name,r.date+" · "+r.count]);
  for (const r of f.unrecorded) rates.push([meta.unknownFx,r.date+" · "+r.count]);
  if (f.usd) rates.push([dates.usd,String(f.usd)]);
  if (f.noRate) rates.push([copy.fxPending,String(f.noRate)]);
  const ratioLabel = t.high+" / "+t.low;
  const platform = [...new Set(plans.map(p=>p.platform))].join(" / ");
  const regions = new Map(rows.map(r=>[r.regionCode,r]));
  const title = dataset.reportTitle;
  const inset = artwork ? 48 : 0;
  icon(0,69,39);
  text(title,inset,71,W-inset,21,true);
  text([dataset.brand,"geosub.org"].filter(Boolean).join(" · "),inset,99,W-inset,9,false,sub);
  const summary = locale==="zh"
    ? [platform,plans.length+" 个套餐",regions.size+" 个地区",rows.length+" 条价格记录","美元折算对比美国同套餐"].join(" · ")
    : [platform,copy.plans+" "+plans.length,copy.region+" "+regions.size,copy.rows+" "+rows.length].join(" · ");
  text(summary,0,117,W,10,false,sub);
  function card(x:number,w:number,label:string,value:string,a:string,b:string,primary=false) {
    box(x,140,w,76,primary?lime:"#FFFFFF",7.5);
    text(label,x+9,149,w-18,8.3,true,sub);
    text(value,x+9,162,w-18,primary?17:14,true);
    text(a,x+9,185,w-18,8.3);
    text(b,x+9,197,w-18,8.3,true,primary?green:sub);
  }
  if (rep && !best) {
    card(0,358,[copy.usd,rep.cycle,rep.platform].join(" · "),unavailable,
      copy.fxPending+" · "+pending+" / "+cohort.reduce((sum,p)=>sum+p.list.length,0),
      "");
  }
  if (best) {
    const low = best.first;
    const comparison = (r: Row, us?: Row) => us?.usdEquivalent
      ? copy.versusUs+" "+diff(r)+" ("+usd(us)+")" : meta.noUs;
    const other = second?.lo ? second : undefined;
    card(0,other ? 202 : 358,[t.low,best.cycle,rep.platform].join(" · "),usd(low)+best.unit,
      [low.region,best.name,formatLocal(low,locale)].join(" · "),comparison(low,best.us),true);
    if (other) card(208,150,other.name+" · "+t.low,other.first.region,
      usd(other.first)+" · "+formatLocal(other.first,locale),comparison(other.first,other.us));
  }
  if (rep) {
    const shortRange = f.earliest && f.latest && f.earliest.slice(0,4)===f.latest.slice(0,4)
      ? f.earliest.slice(5)+" – "+f.latest.slice(5) : range;
    card(364,W-364,dates.range,shortRange,copy.exchangeRates+" · "+new Set(f.rates.map(r=>r.name)).size,
      f.stale ? dates.stale(f.maxDays)+" · "+f.stale : copy.generated+" "+dataset.generatedAt.slice(0,10));
  }
  function grid(y:number,widths:number[],labels:string[],multiline=false) {
    const cells = labels.map((label,i) => !multiline ? [label] : strong.layout(label,widths[i]-8,8).lines
      .map(line => line.runs.map(run => run.text).join("")));
    const height = 8+10*Math.max(...cells.map(cell=>cell.length));
    box(0,y,W,height,gray);
    let x=0;
    cells.forEach((cell,i)=>{
      const top = y+(height-10*cell.length)/2+1;
      cell.forEach((line,j)=>text(line,x+4,top+j*10,widths[i]-8,8,true,sub));
      x+=widths[i];
    });
    return height;
  }
  // Paginate exceptional catalogues in blocks; the five-plan reference fits one cover.
  const common = ["US","JP","GB","DE","KR","SG","TR","IN","BR","PH"].filter(c=>regions.has(c));
  for (let offset=0;offset<Math.max(plans.length,1);offset+=5) {
    if (offset) doc.addPage();
    const batch = plans.slice(offset,offset+5);
    let y = offset ? 70 : 229;
    section(t.overview,y);
    y+=18;
    const hasRange = batch.some(p=>!p.pending);
    const usHeader = locale === "es" ? meta.us.replace("EE. UU.", "EE.\u00a0UU.") : meta.us;
    y+=grid(y,[92,62,116,116,77,52],[locale==="zh"?"套餐":copy.plans,usHeader,
      ...(hasRange ? [t.low,t.high,ratioLabel] : [copy.usd,"",""]),copy.region],true);
    for (const p of batch) {
      text(p.name,4,y+4,84,9,true);
      text(p.cycle+" · "+p.platform,4,y+16,84,8,false,muted);
      text(usd(p.us),96,y+10,54,8.5);
      if (p.pending) {
        text(unavailable,158,y+10,301,8.6,false,sub);
      } else {
        [p.lo,p.hi].forEach((r,i)=>{
          const x=158+i*116;
          text(usd(r)+" "+(r?.region??""),x,y+4,108,8.6,true,i?orange:green);
          if(r) text(formatLocal(r,locale)+" · "+diff(r),x,y+16,108,8,false,sub);
        });
        text(p.ratio,390,y+10,69,9,true);
      }
      text(String(p.list.length),467,y+10,44,9);
      rule(y+=29);
    }
    y+=9;
    const details = [dates.range+" "+range,dates.stale(f.maxDays)+" · "+f.stale,dates.missing+" · "+f.missing,
      ...rates.map(a=>a.join(" · "))];
    const guide = t.guide
      .flatMap(sentence=>wrap("• "+sentence,226));
    const h = 32+Math.max(13*guide.length,11*Math.max(6,Math.min(details.length,8)));
    box(0,y,254,h,"#FFFFFF",7);
    box(260,y,W-260,h,peach,7);
    text(copy.howToRead,9,y+9,235,9,true);
    text(t.fresh,269,y+9,235,9,true);
    guide.forEach((l,i)=>text(l,9,y+25+i*13,235));
    const lines = details.length>8 ? [...details.slice(0,7),copy.exchangeRates+" → "+copy.provenance] : details;
    lines.forEach((l,i)=>{
      const warning = (i===1 && f.stale>0) || (i===2 && f.missing>0);
      text(l,269,y+25+i*11,235,8.3,warning,warning?orange:ink);
    });
    y+=h+9;
    const tags = [...new Map(rows.map(r=>[tag(r),r])).values()];
    text(t.tax,0,y+3,54,8,true);
    const tw = (W-56)/tags.length;
    tags.forEach((r,i)=>{
      const x=56+i*tw;
      const label = tag(r);
      const width = Math.min(tw-5,doc.font(regularFont).fontSize(8).widthOfString(label)+12);
      box(x,y,width,14,r.taxTreatment==="varies_by_region"?peach:gray,5);
      text(label,x+5,y+3,width-10,8);
      if (tw-width>44) {
        const full = formatTaxTreatment(r.taxTreatment,locale);
        const note = locale==="zh" ? ({included_likely:"通常已含税，尚未逐项核实",varies_by_region:"依州、省或账单地址而定",unknown:"以结算页为准"} as Record<string,string>)[r.taxTreatment] : undefined;
        text(note??(label===full?copy.taxTreatment:full),x+width+5,y+3,tw-width-10,8,false,sub);
      }
    });
    y+=25;
    section(t.common+" · USD",y);
    y+=18;
    const cw = (W-92)/(batch.length||1);
    grid(y,[92,...batch.map(()=>cw)],[copy.region,...batch.map(p=>p.name)]);
    y+=18;
    for(const code of common){
      if(code==="US") box(0,y,W,16,gray);
      text(regions.get(code)!.region+" "+code,4,y+4,84,8,code==="US");
      batch.forEach((p,i)=>{
        const r=p.list.find(row=>row.regionCode===code);
        const x=96+i*cw;
        const extra=r && code!=="US" && r.differenceVsUsPercent!==null;
        text(usd(r),x,y+4,extra?cw*.5:cw-8,8,code==="US");
        if(extra) text("("+diff(r)+")",x+cw*.5,y+4,cw*.5-7,8,false,tone(r));
      });
      rule(y+=16);
    }
  }
  // Measure with the same column widths, fonts and wrapping used for drawing.
  // A long plan gets its own sequence of pages; only intact neighbours share.
  const tableTop = 67, tableBottom = 796, gapBetweenPlans = 48;
  const pageSpace = tableBottom - tableTop;
  const gridHeight = 18, statsHeight = 40, legendHeight = 15;
  const tables = plans.map(p => {
    const hasUs = (p.us?.usdEquivalent ?? 0) > 0;
    const regionWidth = hasUs ? 100 : 124;
    const localWidth = hasUs ? 71 : 83;
    const dollarWidth = hasUs ? 78 : 94;
    const titleHeight = hasUs ? 29 : 45;
    const lines = p.list.map(r => {
      const name = r.region+" ("+r.regionCode+")";
      const country = names.layout(name,regionWidth+2,8).lines.length === 1
        ? [name] : wrap(name,regionWidth-8,8);
      return { r, country, height: Math.max(15.2,country.length*10+4) };
    });
    const height = titleHeight + statsHeight + gridHeight + legendHeight
      + lines.reduce((sum,line)=>sum+line.height,0);
    return { p, hasUs, regionWidth, localWidth, dollarWidth, titleHeight, lines, height };
  });
  const sheets: {tables: typeof tables; used: number}[] = [];
  for (const table of tables) {
    const last = sheets.at(-1);
    if (last && last.used + gapBetweenPlans + table.height <= pageSpace) {
      last.tables.push(table);
      last.used += gapBetweenPlans + table.height;
    } else {
      sheets.push({tables:[table],used:table.height});
    }
  }
  function drawPlan(table: typeof tables[number], start: number, padding: number) {
    const { p, hasUs, regionWidth, localWidth, dollarWidth, titleHeight, lines } = table;
    const widths=[19,regionWidth,localWidth,dollarWidth,...(hasUs?[52]:[]),87,54,54];
    const headings=["#",copy.region,copy.localPrice,copy.usd+p.unit,...(hasUs?[copy.versusUs]:[]),t.tax,copy.rateDate,dates.price];
    const localX=19+regionWidth, dollarX=localX+localWidth;
    const barWidth=dollarWidth-47;
    const size=padding>=10 ? 9.3 : 8;
    const lowStat={label:t.low,value:usd(p.lo),region:p.lo?.region,color:green,fill:lime};
    const highStat={label:t.high,value:usd(p.hi),region:p.hi?.region,color:orange,fill:"#FFFFFF"};
    const stats=[
      ...(hasUs?[{label:meta.us,value:usd(p.us),region:undefined,color:ink,fill:"#FFFFFF"}]:[]),
      ...(p.pending ? [{
        label:unavailable,value:copy.fxPending+" · "+p.pending+" / "+p.list.length,
        region:undefined,color:ink,fill:"#FFFFFF",
      }] : [lowStat,highStat,{label:ratioLabel,value:p.ratio,region:undefined,color:ink,fill:"#FFFFFF"}]),
    ];
    let y=start;
    function tableStart(continued:boolean) {
      if (continued) {
        doc.addPage();
        y=tableTop;
      }
      icon(0,y,22.5);
      const inset=artwork?29:0;
      const description=[p.platform,copy.billing(p.cycle,p.list.length)];
      if (continued) description.push(copy.continued);
      else if (!p.pending) description.push(t.order);
      text(p.first.planName,inset,y+3,(hasUs?219:W)-inset,17,true);
      if (hasUs) {
        text(description.join(" · "),223,y+8,W-223,9,false,sub);
      } else {
        description.push(locale==="zh"?"暂无美国同套餐价格":meta.noUs);
        text(description.join(" · "),0,y+28,W,9,false,sub);
      }
      y+=titleHeight;
      if (!continued) {
        const step=(W+5)/stats.length;
        stats.forEach(({label,value,region,color,fill},i)=>{
          box(step*i,y,step-5,34,fill,6);
          text(label+(region?" · "+region:""),step*i+7,y+5,step-19,8,true,sub);
          text(value,step*i+7,y+16,step-19,12,true,color);
        });
        y+=statsHeight;
      }
      grid(y,widths,headings);
      y+=gridHeight;
    }
    // Keep a short tail off a separate page when uniform rows can be balanced.
    const pageRows = Math.ceil(lines.length / Math.ceil(lines.length / 41));
    let pageStart = 0;
    tableStart(false);
    lines.forEach(({r,country,height},i)=>{
      const h=height+padding;
      if(y+h>tableBottom-legendHeight+.001 || i-pageStart>=pageRows) {
        tableStart(true);
        pageStart=i;
      }
      const us=hasUs && r===p.us, low=r===p.lo, high=r===p.hi;
      if(us||low||high) box(0,y,W,h,us?gray:low?lime:peach);
      const top=y+(h-size)/2;
      text(r.usdEquivalent===null ? "—" : String(i+1),3,top,15,size,false,sub);
      country.forEach((l,n)=>text(l,22,top+(n-(country.length-1)/2)*10,regionWidth-6,size,us));
      const target = reportLink(r.sourceUrl);
      if (target) doc.link(left(22,regionWidth-6),y+1,regionWidth-6,h-2,target);
      text(formatLocal(r,locale),localX+3,top,localWidth-6,size,us,ink,true);
      if(r.usdEquivalent && p.hi?.usdEquivalent) {
        const bar=barWidth*r.usdEquivalent/p.hi.usdEquivalent;
        box(dollarX+4,top+2.3,bar,3.5,us?sub:high?orange:"#84CC16",Math.min(bar/2,1.75));
      }
      if (r.usdEquivalent===null) text(copy.fxPending,dollarX+4,top,dollarWidth-8,size,false,muted);
      else text(usd(r),dollarX+barWidth+7,top,37,size,true);
      if (hasUs) text(diff(r),270,top,46,size,us,tone(r),true);
      const label=tag(r), pill=Math.min(83,doc.font(regularFont).fontSize(8).widthOfString(label)+9);
      box(322,top-2,pill,12,r.taxTreatment==="varies_by_region"?peach:gray,5);
      text(label,326,top,pill-8,8,false,r.taxTreatment==="varies_by_region"?orange:sub);
      text(r.localCurrency==="USD"?"USD":r.exchangeRateDate??"—",410,top,48,size,false,sub);
      text(r.lastVerified??copy.unavailable,464,top,48,size,false,sub);
      rule(y+=h);
    });
    const legend: [string,string][] = [];
    if (p.lo) legend.push([t.low,lime]);
    if (hasUs) legend.push([meta.us,gray]);
    if (p.hi) legend.push([t.high,peach]);
    legend.forEach(([label,fill],i)=>{
      box(i*112,y+6,8,8,fill);
      text(label,i*112+12,y+6,98,7.5,false,sub);
    });
    return y+legendHeight;
  }
  for (const sheet of sheets) {
    doc.addPage();
    let position=tableTop;
    const count=sheet.tables.reduce((n,table)=>n+table.lines.length,0);
    const padding=count<30 ? Math.max(0,Math.min(16,(pageSpace-sheet.used)/count)) : 0;
    sheet.tables.forEach((table,i)=>{
      if (i) {
        rule(position+gapBetweenPlans/2);
        position+=gapBetweenPlans;
      }
      position=drawPlan(table,position,padding);
    });
  }
  doc.addPage();
  let y=70;
  const ensure = (h:number) => {
    if (y+h>785) {
      doc.addPage();
      text(copy.provenance+" · "+copy.continued,0,69,W,12,true);
      y=92;
    }
  };
  function heading(label:string) {
    ensure(42);
    section(label,y);
    y+=18;
  }
  function detail(label:string,value:string,url?:string) {
    const lines=wrap(value,354);
    const key=wrap(label,142);
    const count=Math.max(key.length,lines.length);
    if(count<60) ensure(count*11+6);
    // Keep each column contiguous in the PDF text stream for copying and search.
    for (let offset=0;offset<count;) {
      ensure(17);
      const length=Math.min(count-offset,Math.floor((785-y-5)/11));
      key.slice(offset,offset+length).forEach((line,i)=>text(line,4,y+3+i*11,142,8.3,false,sub));
      lines.slice(offset,offset+length).forEach((line,i)=>{
        text(line,155,y+3+i*11,354);
        if(url) doc.link(left(155,354),y+1+i*11,354,11,url);
      });
      offset+=length;
      y+=length*11;
    }
    rule(y+=5);
  }
  text(locale==="zh"?"附录：来源、汇率与引用":copy.provenance+" · "+copy.exchangeRates+" · "+copy.citation,0,y,W,16,true);
  y+=29;
  heading(copy.pricingSources);
  // Compress only exact regional URL patterns. Every code retains its original
  // link annotation. Unrecognised paths stay visible and wrap across pages.
  const sources = new Map<string,Set<string>>();
  for(const source of dataset.pricingSources) {
    const url=reportLink(source.url);
    const label=source.name+" · "+copy.sourceStatus[source.status];
    const code=rows.find(r=>r.sourceUrl===url)?.regionCode;
    const part=code && url?.split("/")[3];
    // Some Web storefronts use a region-language path (pk-en) or a
    // vendor-specific identifier (uk). Print the actual path token.
    const storefront = part && /^[a-z]{2}(-[a-z]{2})?$/i.test(part)
      && (part.slice(0,2).toUpperCase()===code || (part==="uk" && code==="GB"));
    if (!url || !code || !part || !url.includes("/"+part+"/") || !storefront) {
      detail(label,url??copy.urlNotLinked,url);
      continue;
    }
    const apple = new URL(url).hostname==="apps.apple.com";
    // Keep the entire URL in one writing direction; localize the key outside it.
    const token = rtl ? "CC" : !apple && locale==="zh" ? "地区路径" : meta.code;
    const template=url.replace("/"+part+"/","/{"+token+"}/");
    const pattern = apple ? template.replace(/\?uo=4$/,"") : template;
    const k=JSON.stringify([label,pattern]);
    if(!sources.has(k)) sources.set(k,new Set());
    sources.get(k)!.add(code);
  }
  for(const [k,codes] of sources) {
    const [label,pattern]=JSON.parse(k);
    detail(copy.source,label);
    const count=locale==="zh" ? "（共 "+codes.size+" 个地区）" : " ("+copy.region+" · "+codes.size+")";
    if (rtl) detail(meta.rule,pattern+"\nCC = "+meta.code+" · "+copy.region+" "+codes.size);
    else detail(meta.rule,pattern+count);
  }
  if (dataset.pricingSources.length) detail(meta.method,meta.collection);
  y+=8;
  heading(copy.exchangeRates);
  for(const [provider,count] of rates) detail(provider,count+" · "+copy.rows);
  if(!rates.length) detail(copy.exchangeRates,copy.noFx);
  y+=9;
  heading(copy.taxTreatment);
  const notes = new Map<string,Map<string,string[]>>();
  for(const r of rows) {
    const note=formatTaxNote(r.taxTreatment,r.taxNote==="No tax note available"?"":r.taxNote,locale);
    if(!notes.has(r.regionCode)) notes.set(r.regionCode,new Map());
    const group=notes.get(r.regionCode)!;
    group.set(note,[...(group.get(note)??[]),r.planName]);
  }
  const entries=[...notes].sort(([a],[b])=>a.localeCompare(b)).map(([code,set])=>{
    const key=wrap(regions.get(code)!.region+" "+code,74,8);
    const lines=[...set].flatMap(([note,plans])=>wrap(set.size>1 ? plans.join(", ")+" · "+note : note,168,8));
    return {key,lines,h:Math.max(key.length,lines.length)*10+4};
  });
  let index=0;
  while(index<entries.length){
    ensure(Math.min(690,entries[index].h));
    const start=y;
    const remaining = entries.slice(index).reduce((sum,r)=>sum+r.h,0);
    // Leave a balanced continuation when the citation would otherwise be orphaned.
    const capacity = 785-start;
    const split = remaining/2 < capacity && remaining/2 > capacity-142 && remaining>450;
    const target = start + (split ? remaining/3 : Math.min(capacity,remaining/2));
    let bottom=start;
    for(const x of [0,263]){
      y=start;
      while(index<entries.length){
        const {key,lines,h}=entries[index];
        if(y+h>785 && h<=690) break;
        for(let i=0;i<Math.max(key.length,lines.length);i++){
          if(y+12>785){ensure(20);bottom=y;}
          if(key[i]) text(key[i],x+2,y+2,74,8);
          if(lines[i]) text(lines[i],x+81,y+2,168,8);
          y+=10;
        }
        rule(y+=4,x,252);
        index++;
        if(y>=target && (x===0 || split)) break;
      }
      bottom=Math.max(bottom,y);
    }
    y=bottom;
    if (index<entries.length) {
      doc.addPage();
      section(copy.taxTreatment+" · "+copy.continued,70);
      y=92;
    }
  }
  y+=11;
  heading(copy.citation+" · "+copy.verification);
  detail(copy.citation,dataset.citation,reportLink(dataset.canonicalReportUrl));
  detail(copy.snapshotId,dataset.snapshotId);
  detail(copy.datasetVersion+" · "+copy.generated,dataset.datasetVersion+" · "+copy.schema+" "+dataset.schemaVersion+" · "+dataset.generatedAt);
  if(asset?.sourceClass==="official-app-store-artwork") detail(meta.icon,t.rights);
  detail(copy.productPage,dataset.canonicalPageUrl,reportLink(dataset.canonicalPageUrl));
  detail(copy.reportUrl,dataset.canonicalReportUrl,reportLink(dataset.canonicalReportUrl));
  const {count}=doc.bufferedPageRange();
  for(let i=0;i<count;i++){
    doc.switchToPage(i);
    doc.save().translate(MARGIN,41).scale(15/64);
    const segments=logo.split("</g>");
    segments.forEach((part,n)=>{
      doc.save().translate(n===0?2:0,0);
      for(const [,d,fill] of part.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)) doc.path(d).fill(fill);
      doc.restore();
    });
    doc.restore();
    const gap=artwork?14:0;
    const width=Math.min(315,doc.font(regularFont).fontSize(8).widthOfString(title)+gap+2);
    icon((W-width)/2,43,10.5);
    text(title,(W-width)/2+gap,44,width-gap,8,false,sub);
    rule(59);
    text("GeoSub · "+title,0,815,W-105,7.5,false,sub);
    text(copy.page.replace("{page}",(i+1)+" / "+count),W-100,815,100,7.5,false,sub,true);
  }
  doc.end();
  return output;
}
