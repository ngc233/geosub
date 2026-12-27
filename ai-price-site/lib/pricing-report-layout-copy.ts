import type { SiteLocale } from "./site-locale";

function labels(low: string, high: string, overview: string, common: string, fresh: string, tax: string,
  likely: string, varies: string, month: string, order: string, guide: readonly string[], rights: string) {
  return {low, high, overview, common, fresh, tax, likely, varies, month, order, guide, rights};
}

export const layoutCopy = {
  zh: labels("最低价","最高价","各套餐价格概览","常用地区横向对比","数据新鲜度","税费","通常含税 · 未确认","因地区而异","月","按美元从低到高",
    ["按平台公开标价和所示汇率比较，不含促销。", "美国为同套餐基准。", "低价不代表可以跨区购买，付款限制与税费以结算页为准。"],
    "产品图标来自厂商在 Apple App Store 发布的官方图标，仅用于识别产品，不代表合作或认可。"),
  "zh-tw": labels("最低價","最高價","各方案價格概覽","常用地區比較","資料新鮮度","稅費","通常含稅 · 未確認","因地區而異","月","依美元由低至高",
    ["依平台公開標價和所示匯率比較，不含促銷。", "美國為同方案基準。", "低價不代表可跨區購買，付款限制與稅費以結帳頁為準。"],
    "產品圖示來自廠商在 Apple App Store 發布的官方圖示，僅供識別，不代表合作或認可。"),
  en: labels("Lowest","Highest","Plan overview","Common regions","Data freshness","Tax","Likely incl. · unverified","Varies by region","mo","Lowest USD first",
    ["List prices exclude promotions.", "USD uses the rates shown.", "Compare with the same US plan.", "Regional eligibility, payment and tax depend on checkout."],
    "Official icons published by vendors on the Apple App Store identify products only and imply no partnership or endorsement."),
  ja: labels("最安値","最高値","プラン別価格","主な地域の比較","データの鮮度","税","通常は税込・未確認","地域により異なる","月","米ドルの昇順",
    ["表示の為替で通常価格を比較します。", "米国の同一プランが基準です。", "購入地域、決済条件、税は会計時にご確認ください。"],
    "製品アイコンは提供元が Apple App Store で公開した公式画像です。識別のみに使用し、提携や推奨を意味しません。"),
  ko: labels("최저가","최고가","요금제별 가격","주요 지역 비교","데이터 최신성","세금","보통 포함 · 미확인","지역별로 다름","월","달러 오름차순",
    ["할인 전 가격에 표시된 환율을 적용합니다.", "미국의 같은 요금제를 기준으로 비교합니다.", "지역 제한과 세금은 결제 시 확인하세요."],
    "제품 아이콘은 공급자가 Apple App Store에 게시한 공식 이미지로 식별 목적으로만 쓰이며 제휴나 보증을 뜻하지 않습니다."),
  de: labels("Tiefstpreis","Höchstpreis","Tarifübersicht","Regionen im Vergleich","Datenstand","Steuer","Meist inkl. · ungeprüft","Je nach Region","Monat","USD aufsteigend",
    ["Listenpreise ohne Aktionen zum angegebenen Kurs, verglichen mit demselben US-Tarif.", "Regionale Verfügbarkeit, Zahlung und Steuern beim Kauf prüfen."],
    "Offizielle Symbole der Anbieter im Apple App Store dienen nur zur Identifikation und bedeuten weder Partnerschaft noch Empfehlung."),
  es: labels("Mínimo","Máximo","Precios por plan","Regiones frecuentes","Vigencia","Impuestos","Suele incluir · sin verificar","Según región","mes","USD ascendente",
    ["Precios sin ofertas al cambio indicado frente al mismo plan de EE. UU.", "Comprueba disponibilidad regional, pago e impuestos al finalizar."],
    "Los iconos oficiales de los proveedores en Apple App Store solo identifican productos y no implican colaboración ni respaldo."),
  fr: labels("Minimum","Maximum","Aperçu des offres","Régions courantes","Actualité des données","Taxes","Souvent incluses · à vérifier","Selon la région","mois","USD croissant",
    ["Tarifs hors promotion au taux indiqué, comparés à la même offre aux États-Unis.", "Vérifiez les restrictions régionales et les taxes au paiement."],
    "Les icônes officielles des éditeurs sur l’Apple App Store servent à identifier les produits sans impliquer de partenariat ni de soutien."),
  pt: labels("Mínimo","Máximo","Preços por plano","Regiões frequentes","Atualidade dos dados","Impostos","Em geral incl. · a confirmar","Por região","mês","USD crescente",
    ["Preços sem promoções ao câmbio indicado face ao mesmo plano nos EUA.", "Confirme disponibilidade regional e impostos no pagamento."],
    "Os ícones oficiais dos fornecedores na Apple App Store apenas identificam produtos e não implicam parceria nem aprovação."),
  it: labels("Minimo","Massimo","Panoramica dei piani","Regioni principali","Aggiornamento dati","Imposte","Di solito incl. · da verificare","Per regione","mese","USD crescente",
    ["Prezzi senza promozioni al cambio indicato rispetto allo stesso piano USA.", "Verificare disponibilità regionale e imposte al pagamento."],
    "Le icone ufficiali dei fornitori su Apple App Store identificano i prodotti e non indicano collaborazione o approvazione."),
  tr: labels("En düşük","En yüksek","Planlara göre fiyatlar","Yaygın bölgeler","Veri güncelliği","Vergi","Genelde dahil · teyitsiz","Bölgeye göre","ay","Artan USD",
    ["İndirimsiz fiyatlar belirtilen kurla aynı ABD planıyla karşılaştırılır.", "Bölge kısıtlarını ve vergileri ödeme sırasında kontrol edin."],
    "Sağlayıcıların Apple App Store’daki resmî simgeleri yalnızca tanımlama içindir ve ortaklık veya onay anlamına gelmez."),
  ar: labels("الأدنى","الأعلى","أسعار الخطط","مقارنة المناطق","حداثة البيانات","الضريبة","شاملة عادةً · غير مؤكد","حسب المنطقة","شهريًا","تصاعديًا بالدولار",
    ["نقارن الأسعار دون العروض بسعر الصرف الموضح مع الخطة الأمريكية نفسها.", "تحقق من قيود المنطقة والضرائب عند الدفع."],
    "الأيقونات الرسمية التي نشرها المورّدون في Apple App Store للتعريف بالمنتجات فقط ولا تعني شراكة أو تأييدًا."),
} satisfies Record<SiteLocale, ReturnType<typeof labels>>;

function metadata(us: string, noUs: string, unknownFx: string, icon: string, rule: string,
  code: string, method: string, collection: string) {
  return { us, noUs, unknownFx, icon, rule, code, method, collection };
}

export const reportMetadata = {
  zh: metadata("美国基准","无美国同套餐基准","汇率来源未记录","产品图标","链接规则","国家代码","采集方式","按地区采集平台公开标价，经复核后发布。点击套餐表中的地区名可查看原始来源。"),
  "zh-tw": metadata("美國基準","無美國同方案基準","匯率來源未記錄","產品圖示","連結規則","國家代碼","收集方式","依地區收集平台公開標價，經審核後發布。點選方案表中的地區名稱可查看來源。"),
  en: metadata("US baseline","No US price for this plan","FX source not recorded","Product icon","Link pattern","country code","Collection","Public regional list prices are reviewed before publication. Select a region in the plan table to view its source."),
  ja: metadata("米国基準","米国に同一プランの基準なし","為替の出典未記録","製品アイコン","リンク形式","国コード","収集方法","地域別の公開価格を収集し、確認後に掲載します。プラン表の地域名から出典を確認できます。"),
  ko: metadata("미국 기준","미국 동일 요금제 기준 없음","환율 출처 미기록","제품 아이콘","링크 형식","국가 코드","수집 방법","지역별 공개 가격을 수집하고 검토한 후 게시합니다. 요금제 표에서 지역을 선택하면 출처가 열립니다."),
  es: metadata("Base de EE. UU.","Sin precio en EE. UU. para este plan","Fuente de cambio sin registrar","Icono del producto","Formato del enlace","código de país","Recopilación","Se revisan los precios públicos regionales antes de publicarlos. Selecciona la región del plan para ver la fuente."),
  de: metadata("US-Referenz","Kein US-Preis für diesen Tarif","Kursquelle nicht erfasst","Produktsymbol","Linkmuster","Ländercode","Erhebung","Öffentliche regionale Listenpreise werden vor Veröffentlichung geprüft. Der Regionsname in der Tariftabelle führt zur Quelle."),
  fr: metadata("Référence américaine","Pas de prix américain pour cette offre","Source du taux non renseignée","Icône du produit","Format du lien","code pays","Collecte","Les tarifs publics régionaux sont vérifiés avant publication. Sélectionnez la région de l’offre pour consulter la source."),
  it: metadata("Riferimento USA","Nessun prezzo USA per questo piano","Fonte del cambio non registrata","Icona del prodotto","Schema del link","codice paese","Raccolta","I listini regionali pubblici vengono verificati prima della pubblicazione. Seleziona la regione nel piano per la fonte."),
  pt: metadata("Referência dos EUA","Sem preço nos EUA para este plano","Fonte de câmbio não registada","Ícone do produto","Formato do link","código do país","Recolha","Os preços públicos regionais são verificados antes da publicação. Selecione a região do plano para ver a fonte."),
  tr: metadata("ABD referansı","Bu planın ABD fiyatı yok","Kur kaynağı kaydedilmemiş","Ürün simgesi","Bağlantı biçimi","ülke kodu","Veri toplama","Bölgesel liste fiyatları yayımlanmadan önce incelenir. Kaynak için plan tablosundaki bölgeyi seçin."),
  ar: metadata("المرجع الأمريكي","لا يوجد سعر أمريكي للخطة نفسها","مصدر الصرف غير مسجل","أيقونة المنتج","نمط الرابط","رمز البلد","طريقة الجمع","نجمع الأسعار العامة حسب المنطقة ونراجعها قبل النشر. اختر المنطقة في جدول الخطة لعرض المصدر."),
} satisfies Record<SiteLocale, ReturnType<typeof metadata>>;

// These captions describe incomplete conversion coverage, never an estimated price.
export const incompleteConversion = {
  zh: "折算不全，暂不比较高低价",
  "zh-tw": "換算不全，暫不比較高低價",
  en: "Incomplete conversion · range unavailable",
  ja: "未換算の価格があるため価格帯は非表示",
  ko: "환산되지 않은 가격이 있어 가격 범위 미표시",
  es: "Conversión incompleta · sin rango",
  fr: "Conversion incomplète · plage indisponible",
  pt: "Conversão incompleta · intervalo indisponível",
  it: "Conversione incompleta · intervallo non disponibile",
  de: "Umrechnung unvollständig · keine Preisspanne",
  tr: "Dönüşüm eksik · fiyat aralığı gösterilemiyor",
  ar: "تعذر تحديد نطاق الأسعار لعدم اكتمال التحويل",
} satisfies Record<SiteLocale, string>;
