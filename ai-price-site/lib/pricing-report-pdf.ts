import "server-only";

import { getTaxTreatment } from "./pricing-detail-tax.ts";
import { getBillingCycleLabel } from "./billing-cycle-label.ts";
import type { ProductPlan, RegionPrice } from "./public-pricing-model";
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
Object.assign(reportCopy.ar, { subtitle: "الأسعار الإقليمية الحالية ومصادر البيانات ومعلومات الاقتباس", product: "المنتج", plans: "الخطط المنشورة", rows: "سجلات الأسعار الإقليمية", lastVerified: "آخر تحقق من السعر", fxDate: "أحدث تاريخ لسعر الصرف", generated: "وقت الإنشاء (UTC)", datasetVersion: "إصدار البيانات", snapshotId: "معرف اللقطة", howToRead: "كيفية قراءة التقرير", canonicalUrls: "الروابط الثابتة", productPage: "صفحة المنتج", reportUrl: "رابط التقرير", billing: (billing: string, count: number) => `${billing} · ${count} منطقة`, region: "المنطقة", localPrice: "السعر المحلي", versusUs: "مقابل أمريكا", taxNote: "الضريبة / ملاحظة", source: "المصدر", continued: "تابع", provenance: "مصادر البيانات", pricingSources: "مصادر الأسعار", exchangeRates: "أسعار الصرف", taxTreatment: "المعالجة الضريبية", citation: "صيغة الاقتباس المقترحة", verification: "بيانات التحقق", page: "الصفحة {page}", unavailable: "غير متاح", noUsBase: "لا يوجد أساس أمريكي", baseline: "الأساس", sameAsUs: "مطابق", urlNotLinked: "الرابط غير متوفر", rateDate: "تاريخ السعر", sourceStatus: { official: "رسمي", linked: "مرتبط", named: "مذكور", unlinked: "غير مرتبط" } });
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

function reportBilling(value: string, locale: SiteLocale) {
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
  const regularFont = dataset.locale === "ko"
    ? path.join(/* turbopackIgnore: true */ process.cwd(), "assets", "fonts", "NotoSansKR-VF.ttf")
    : dataset.locale === "zh" || dataset.locale === "zh-tw" || dataset.locale === "ja"
      ? path.join(/* turbopackIgnore: true */ process.cwd(), "assets", "fonts", "NotoSansSC-VF.ttf")
      : resolveFont(files.regular);
  const boldFont = ["zh", "zh-tw", "ja", "ko", "ar"].includes(dataset.locale)
    ? regularFont
    : resolveFont(files.bold);
  const doc = new PDFKitDocument({ size: "A4", margins: { top: 65, bottom: 64, left: MARGIN, right: MARGIN }, bufferPages: true, font: regularFont, info: {
    Title: dataset.reportTitle,
    Author: "GeoSub",
    Subject: copy.subtitle,
    Keywords: `GeoSub, ${dataset.productName}, global pricing`,
    Creator: "GeoSub Global Pricing Report Export",
  } });
  const names = createReportText(doc, [regularFont, ...[
    "assets/fonts/NotoSansSC-VF.ttf",
    "assets/fonts/NotoSansKR-VF.ttf",
    "assets/fonts/NotoSansArabic-VF.ttf",
  ].map(resolveFont)]);
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const output = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });
  const ink = "#14191f";
  const muted = "#626872";
  const line = "#e0e3e6";
  const soft = "#f6f7f8";
  const accent = "#7ac700";
  const pageWidth = 595.28;
  const contentWidth = pageWidth - MARGIN * 2;
  const font = (bold = false) => doc.font(bold ? boldFont : regularFont);
  const addHeader = () => {
    font(true).fontSize(10).fillColor(ink).text("GeoSub", MARGIN, 25, { lineBreak: false });
    doc.circle(MARGIN + 42, 29, 2.6).fill(accent);
    font(false).fontSize(7.5).fillColor(muted).text(dataset.reportTitle, 300, 26, { width: pageWidth - MARGIN - 300, align: "right", lineBreak: false });
    doc.moveTo(MARGIN, 40).lineTo(pageWidth - MARGIN, 40).lineWidth(0.6).stroke(line);
  };
  // Headers and footers are drawn once, after content pagination is complete.
  const addPage = () => { doc.addPage(); };
  let y = 78;
  font(true).fontSize(25).fillColor(ink).text(dataset.reportTitle, MARGIN, y, { width: contentWidth });
  y = doc.y + 8;
  font(false).fontSize(10).fillColor(muted).text(copy.subtitle, MARGIN, y, { width: contentWidth });
  y = doc.y + 27;
  const dates = dateLabels[dataset.locale];
  const f = dataset.freshness;
  const priceRange = f.earliest ? `${f.earliest} – ${f.latest}` : copy.unavailable;
  const summary = [
    [copy.product, dataset.productName], [copy.plans, String(new Set(dataset.rows.map((row) => row.planSlug)).size)],
    [copy.rows, String(dataset.rows.length)], [dates.range, priceRange],
    ...(f.missing ? [[dates.missing, String(f.missing)]] : []),
    ...(f.stale ? [[dates.stale(f.maxDays), String(f.stale)]] : []),
    ...f.rates.map(rate => [copy.exchangeRates, `${rate.name} · ${rate.date} · ${copy.rows}: ${rate.count}`]),
    ...(f.usd ? [[dates.usd, String(f.usd)]] : []),
    ...(f.noRate ? [[copy.fxPending, String(f.noRate)]] : []),
    [copy.generated, dataset.generatedAt],
    [copy.datasetVersion, dataset.datasetVersion], [copy.snapshotId, dataset.snapshotId],
  ];
  summary.forEach(([label, value], index) => {
    if (y + 32 > 775) { addPage(); y = 68; }
    if (index % 2) doc.rect(MARGIN, y - 5, contentWidth, 27).fill(soft);
    font(true).fontSize(8).fillColor(muted).text(label, MARGIN + 10, y + 4, { width: 135, lineBreak: false });
    font(false).fontSize(8.2).fillColor(ink).text(value, MARGIN + 155, y + 4, { width: contentWidth - 165, lineBreak: false });
    y += 30;
  });
  if (y + 220 > 775) { addPage(); y = 68; }
  y += 12;
  font(true).fontSize(12).fillColor(ink).text(copy.howToRead, MARGIN, y);
  y = doc.y + 7;
  font(false).fontSize(8.5).fillColor(muted).text(copy.explanation, MARGIN, y, { width: contentWidth, lineGap: 2 });
  y = doc.y + 20;
  font(true).fontSize(12).fillColor(ink).text(copy.canonicalUrls, MARGIN, y);
  y = doc.y + 7;
  font(false).fontSize(8).fillColor(muted).text(`${copy.productPage}: ${dataset.canonicalPageUrl}`, MARGIN, y, { width: contentWidth, link: reportLink(dataset.canonicalPageUrl) });
  y = doc.y + 7;
  doc.text(`${copy.reportUrl}: ${dataset.canonicalReportUrl}`, MARGIN, y, { width: contentWidth, link: reportLink(dataset.canonicalReportUrl) });

  const sourceKeys = new Map(dataset.pricingSources.map((source, index) => [`${source.name}|${source.url || ""}`, `S${index + 1}`]));
  for (const planSlug of new Set(dataset.rows.map(row => row.planSlug))) {
    const planRows = dataset.rows.filter(row => row.planSlug === planSlug);
    const hasUs = planRows.some(row => row.regionCode === "US");
    const { planName, billingCycle, billingPlatform } = planRows[0];
    const platform = platformNames[billingPlatform] ?? billingPlatform;
    addPage();
    y = 65;
    font(true).fontSize(17).fillColor(ink).text(planName, MARGIN, y);
    y = doc.y + 4;
    font(false).fontSize(8).fillColor(muted).text(`${platform} - ${copy.billing(reportBilling(billingCycle, dataset.locale), planRows.length)}`, MARGIN, y);
    y = doc.y + 19;
    const columns = [
      { label: copy.region, x: MARGIN, width: 70 }, { label: copy.localPrice, x: MARGIN + 70, width: 69 },
      { label: copy.usd, x: MARGIN + 139, width: 49 }, { label: copy.versusUs, x: MARGIN + 188, width: 50 },
      { label: copy.taxNote, x: MARGIN + 289, width: 164 }, { label: copy.source, x: MARGIN + 457, width: 58 },
    ];
    const dateColumn = { label: dates.price, x: MARGIN + 238, width: 51 };
    const tableHeader = () => {
      doc.rect(MARGIN, y, contentWidth, 24).fill(soft);
      for (const column of [...columns, dateColumn]) {
        font(true).fontSize(7).fillColor(muted);
        const size = Math.min(7, 7 * (column.width - 6) / doc.widthOfString(column.label));
        doc.fontSize(size).text(column.label, column.x + 3, y + 8, { lineBreak: false });
      }
      y += 25;
    };
    tableHeader();
    for (const row of planRows) {
      const sourceKey = sourceKeys.get(`${row.sourceName}|${row.sourceUrl || ""}`) || "-";
      const sourceLabel = `${sourceKey} ${copy.sourceStatus[row.sourceStatus]}`;
      const priceDate = row.lastVerified && Number.isFinite(Date.parse(row.lastVerified)) ? row.lastVerified : copy.unavailable;
      const taxText = formatTaxNote(row.taxTreatment, row.taxNote, dataset.locale);
      const regionName = names.layout(`${row.region} (${row.regionCode})`, columns[0].width - 8, 7.1);
      const local = formatLocal(row, dataset.locale);
      const localHeight = font(false).fontSize(7.1).heightOfString(local, {width: columns[1].width - 8});
      font(false).fontSize(6.3);
      const rowHeight = Math.max(29, localHeight + 10, regionName.height + 14, doc.heightOfString(taxText, { width: columns[4].width - 8, lineGap: 0 }) + 10);
      if (y + rowHeight > 780) {
        addPage(); y = 66;
        font(true).fontSize(12).fillColor(ink).text(`${planName} - ${platform} - ${copy.continued}`, MARGIN, y);
        y = doc.y + 14; tableHeader();
      }
      doc.moveTo(MARGIN, y).lineTo(pageWidth - MARGIN, y).lineWidth(0.45).stroke(line);
      doc.fillColor(ink); names.draw(regionName, columns[0].x + 4, y + 9);
      font(false).fontSize(7.1).text(local, columns[1].x + 4, y + 9, { width: columns[1].width - 8, height: rowHeight - 8 });
      const usd = row.usdEquivalent === null ? copy.fxPending : formatPublicPrice(row.usdEquivalent, "USD", dataset.locale);
      font(true).fontSize(7.1);
      doc.fontSize(Math.min(7.1, 7.1 * (columns[2].width - 6) / doc.widthOfString(usd)))
        .text(usd, columns[2].x + 3, y + 9, { lineBreak: false });
      if (row.exchangeRateDate) {
        font(false).fontSize(5.5).fillColor(muted).text(`FX ${row.exchangeRateDate}`, columns[2].x + 4, y + 19, { lineBreak: false });
      }
      const difference = hasUs && row.differenceVsUsPercent === null ? "—" : formatDifference(row, copy);
      font(false).fontSize(7).fillColor(ink);
      const differenceWidth = columns[3].width - 6;
      doc.fontSize(Math.min(7, 7 * differenceWidth / doc.widthOfString(difference)))
        .text(difference, columns[3].x + 3, y + 9, { width: differenceWidth, lineBreak: false });
      font(false).fontSize(7);
      doc.fontSize(Math.min(7, 7 * (dateColumn.width - 6) / doc.widthOfString(priceDate)))
        .text(priceDate, dateColumn.x + 3, y + 9, { lineBreak: false });
      font(false).fontSize(6.3).fillColor(muted).text(taxText, columns[4].x + 4, y + 7, { width: columns[4].width - 8, height: rowHeight - 6, lineGap: 0 });
      doc.fillColor(row.sourceStatus === "official" ? "#337a14" : muted).text(sourceLabel, columns[5].x + 4, y + 9, { width: columns[5].width - 8, height: rowHeight - 8 });
      y += rowHeight;
    }
  }

  addPage(); y = 65;
  font(true).fontSize(17).fillColor(ink).text(copy.provenance, MARGIN, y);
  y = doc.y + 16;
  font(true).fontSize(11).text(copy.pricingSources, MARGIN, y); y = doc.y + 8;
  dataset.pricingSources.forEach((source, index) => {
    const text = `S${index + 1}  [${copy.sourceStatus[source.status]}]  ${source.name}${source.url ? ` - ${source.url}` : ` - ${copy.urlNotLinked}`}`;
    const sourceText = names.layout(text, contentWidth, 7.5);
    const destination = reportLink(source.url);
    doc.fillColor(muted);
    for (const line of sourceText.lines) {
      if (y + line.height > 780) { addPage(); y = 65; }
      names.drawLine(line, sourceText.size, MARGIN, y);
      // Explicit annotations work in readers that do not auto-detect URLs.
      // Every wrapped line targets the unchanged canonical source address.
      if (destination && line.width > 0) doc.link(MARGIN, y, line.width, line.height, destination);
      y += line.height;
    }
    y += 5;
  });
  // A taller multilingual source list must not push the final fixed citation
  // box or verification block through the footer.
  const ensureSpace = (height: number) => { if (y + height > 780) { addPage(); y = 65; } };
  ensureSpace(70);
  y += 7; font(true).fontSize(11).fillColor(ink).text(copy.exchangeRates, MARGIN, y); y = doc.y + 8;
  if (!dataset.exchangeRateSources.length && !f.usd) {
    font(false).fontSize(7.5).fillColor(muted).text(copy.noFx, MARGIN, y, { width: contentWidth }); y = doc.y + 15;
  } else if (f.usd === dataset.rows.length) {
    font(false).fontSize(7.5).fillColor(muted).text(dates.usd, MARGIN, y); y = doc.y + 15;
  } else dataset.exchangeRateSources.forEach((source) => {
    ensureSpace(28);
    font(false).fontSize(7.5).fillColor(muted).text(`${source.name} - ${copy.rateDate} ${source.date || copy.unavailable}`, MARGIN, y); y = doc.y + 5;
  });
  font(true).fontSize(11).fillColor(ink).text(copy.taxTreatment, MARGIN, y); y = doc.y + 8;
  font(false).fontSize(7.5).fillColor(muted).text(copy.taxExplanation, MARGIN, y, { width: contentWidth }); y = doc.y + 18;
  ensureSpace(110);
  font(true).fontSize(11).fillColor(ink).text(copy.citation, MARGIN, y); y = doc.y + 8;
  doc.rect(MARGIN, y, contentWidth, 62).fill(soft);
  font(false).fontSize(8).fillColor(ink).text(dataset.citation, MARGIN + 10, y + 10, { width: contentWidth - 20, height: 44 }); y += 79;
  ensureSpace(65);
  font(true).fontSize(11).text(copy.verification, MARGIN, y); y = doc.y + 8;
  font(false).fontSize(7.5).fillColor(muted).text(`${copy.snapshotId}: ${dataset.snapshotId}`, MARGIN, y); y = doc.y + 7;
  doc.text(`${copy.generated}: ${dataset.generatedAt} | ${copy.schema}: ${dataset.schemaVersion}`, MARGIN, y);

  const range = doc.bufferedPageRange();
  for (let index = 0; index < range.count; index += 1) {
    doc.switchToPage(index);
    addHeader();
    doc.moveTo(MARGIN, 786).lineTo(pageWidth - MARGIN, 786).lineWidth(0.5).stroke(line);
    font(false).fontSize(6.5).fillColor(muted).text(dataset.datasetVersion, MARGIN, 794, { lineBreak: false });
    const pageLabel = copy.page.replace("{page}", String(index + 1));
    // PDFKit still enables its line wrapper when width is supplied, even with
    // lineBreak:false. Font line heights can then push the footer onto a new
    // page. Position this single line explicitly, outside the content flow.
    doc.text(pageLabel, pageWidth - MARGIN - doc.widthOfString(pageLabel), 794, { lineBreak: false });
  }
  doc.end();
  return output;
}
