import type { PreparedSiteLocale, SiteLocale } from "./site-locale";

export type PublicSearchResultKind = "product" | "plan" | "article" | "tool";

export type PublicSearchResult = {
  id: string;
  kind: PublicSearchResultKind;
  title: string;
  subtitle: string;
  href: string;
  score: number;
  productId?: string;
  planId?: string;
  articleId?: string;
  logoSlug?: string;
  officialUrl?: string;
  category?: "ai" | "streaming" | "software";
};

type SearchResource = {
  id: string;
  kind: "article" | "tool";
  title: string;
  subtitle: string;
  path: string;
  terms: string[];
};

const productAliases: Record<string, string[]> = {
  chatgpt: ["chat gpt", "gpt", "open ai", "openai", "聊天机器人"],
  claude: ["anthropic", "克劳德"],
  gemini: ["google ai", "谷歌 ai", "bard"],
  grok: ["xai", "x ai"],
  manus: ["monica manus"],
  perplexity: ["秘塔搜索", "答案引擎"],
  suno: ["ai music", "音乐生成"],
  dreamina: ["即梦", "即梦ai", "即梦 ai", "jimeng", "jimeng ai", "dreamina ai", "字节即梦"],
  elevenlabs: ["eleven labs", "11labs", "11 labs", "elevenreader", "ai 配音", "ai 语音"],
  udio: ["udio ai", "udio music", "ai 音乐"],
  "github-copilot": ["gh copilot", "github ai", "copilot pro", "ai 编程", "代码补全"],
  gamma: ["gamma ai", "gamma app", "gamma ppt", "ai ppt", "演示文稿"],
  pika: ["pika ai", "pika art", "pika labs", "pika video"],
  "luma-dream-machine": ["luma", "luma ai", "dream machine", "luma labs"],
  ideogram: ["ideogram ai", "ai 海报", "ai 生图"],
  opusclip: ["opus clip", "opus pro", "opus.pro", "ai 切片"],
  "otter-ai": ["otter", "otter ai", "otter.ai", "ai 会议纪要", "语音转文字"],
  "adobe-firefly": ["firefly", "firefly ai", "adobe ai", "adobe 生图"],
  "wispr-flow": ["wispr", "wispr ai", "flow dictation", "ai 语音输入", "语音听写"],
  lovable: ["lovable ai", "lovable dev", "lovable.dev", "vibe coding", "ai 建站"],
  quillbot: ["quill bot", "quillbot ai", "ai 润色", "ai 改写", "论文润色"],
  monica: ["monica ai", "monica im", "monica.im", "monica 助手"],
  "you-com": ["you.com", "you ai", "youpro", "you pro", "you search"],
  plaud: ["plaud ai", "plaud note", "plaud notepin", "ai 录音笔", "录音转写"],
  speechify: ["speechify ai", "speechify tts", "ai 朗读", "文本转语音"],
  viggle: ["viggle ai", "viggle video", "ai 跳舞", "动作控制视频"],
  recraft: ["recraft ai", "recraft v3", "ai 矢量图", "矢量插画"],
  netflix: ["奈飞", "网飞"],
  disney: ["disney plus", "迪士尼", "迪士尼+"],
  "hbo-max": ["hbo", "hbo max", "hbomax", "max", "华纳流媒体"],
  copilot: ["microsoft copilot", "ms copilot", "bing chat"],
  "microsoft-copilot": ["copilot", "microsoft copilot", "ms copilot", "bing chat"],
  poe: ["quora poe"],
  "character-ai": ["character ai", "characterai", "c ai", "c.ai"],
  midjourney: ["mid journey"],
  runway: ["runway ml", "runwayml"],
  kling: ["kling ai", "可灵"],
  sora: ["openai sora", "open ai sora"],
  "youtube-premium": ["youtube premium", "yt premium", "油管会员"],
  spotify: ["spotify premium"],
  "apple-music": ["apple music", "苹果音乐"],
  "microsoft-365": [
    "office",
    "office 365",
    "office365",
    "ms office",
    "ms 365",
    "microsoft office",
    "word",
    "excel",
    "powerpoint",
    "微软 365",
    "微软办公",
  ],
  canva: ["canva pro", "canva 可画", "可画"],
  notion: ["notion app", "notion labs", "notion 笔记"],
  capcut: ["cap cut", "capcut pro", "剪映国际版", "国际版剪映"],
  "1password": ["1 password", "onepassword", "one password", "1password 密码管理"],
  goodnotes: ["good notes", "goodnotes 6", "goodnotes 笔记"],
  notability: ["notability plus", "notability 笔记"],
  todoist: ["todo ist", "todoist pro", "todoist 待办"],
  grammarly: ["grammarly premium", "grammarly pro", "grammarly 语法"],
  "adobe-lightroom": ["lightroom", "adobe lr", "lightroom mobile", "lightroom 手机版"],
  strava: ["strava subscription", "strava 会员", "strava 运动记录"],
  duolingo: ["duolingo plus", "super duolingo", "多邻国", "超级多邻国"],
  dropbox: ["drop box", "dropbox plus", "dropbox 网盘"],
  vsco: ["vsco photography", "vsco 会员", "vsco 滤镜"],
};

const resourceCopy: Record<PreparedSiteLocale, SearchResource[]> = {
  zh: [
    { id: "guides", kind: "article", title: "订阅指南", subtitle: "价格、支付、账号与跨区订阅指南", path: "/guides", terms: ["指南", "教程", "订阅"] },
    { id: "price-guide", kind: "article", title: "全球价格指南", subtitle: "了解汇率、税费和地区价格差异", path: "/guides/price-guide", terms: ["价格", "税费", "地区", "便宜"] },
    { id: "payment-account", kind: "article", title: "支付与账号", subtitle: "支付方式、账号地区和订阅注意事项", path: "/guides/payment-account", terms: ["支付", "账号", "付款", "跨区"] },
    { id: "currency-converter", kind: "tool", title: "汇率转换器", subtitle: "使用 GeoSub 最新汇率换算常用货币", path: "/tools/currency-converter", terms: ["汇率", "货币", "换算", "人民币", "美元"] },
  ],
  "zh-tw": [
    { id: "guides", kind: "article", title: "訂閱指南", subtitle: "價格、付款、帳號與跨區訂閱指南", path: "/guides", terms: ["指南", "教學", "訂閱"] },
    { id: "price-guide", kind: "article", title: "全球價格指南", subtitle: "瞭解匯率、稅費與地區價格差異", path: "/guides/price-guide", terms: ["價格", "稅費", "地區", "便宜"] },
    { id: "payment-account", kind: "article", title: "付款與帳號", subtitle: "付款方式、帳號地區與訂閱注意事項", path: "/guides/payment-account", terms: ["付款", "帳號", "支付", "跨區"] },
    { id: "currency-converter", kind: "tool", title: "匯率換算器", subtitle: "使用 GeoSub 最新匯率換算常用貨幣", path: "/tools/currency-converter", terms: ["匯率", "貨幣", "換算", "台幣", "美元"] },
  ],
  en: [
    { id: "guides", kind: "article", title: "Subscription guides", subtitle: "Pricing, payment, account and regional subscription guides", path: "/guides", terms: ["guide", "how to", "subscription"] },
    { id: "price-guide", kind: "article", title: "Global pricing guide", subtitle: "Understand exchange rates, taxes and regional pricing", path: "/guides/price-guide", terms: ["price", "tax", "region", "cheap"] },
    { id: "payment-account", kind: "article", title: "Payment and account", subtitle: "Payment methods, account regions and subscription notes", path: "/guides/payment-account", terms: ["payment", "account", "billing", "region"] },
    { id: "currency-converter", kind: "tool", title: "Currency converter", subtitle: "Convert common currencies with GeoSub's latest rates", path: "/tools/currency-converter", terms: ["exchange rate", "currency", "convert", "usd"] },
  ],
  ja: [
    { id: "guides", kind: "article", title: "サブスクリプションガイド", subtitle: "料金、支払い、アカウント、地域設定のガイド", path: "/guides", terms: ["ガイド", "方法", "サブスク"] },
    { id: "price-guide", kind: "article", title: "世界の料金ガイド", subtitle: "為替、税金、地域別料金の違いを解説", path: "/guides/price-guide", terms: ["料金", "税金", "地域", "安い"] },
    { id: "payment-account", kind: "article", title: "支払いとアカウント", subtitle: "支払い方法とアカウント地域の注意点", path: "/guides/payment-account", terms: ["支払い", "アカウント", "決済"] },
    { id: "currency-converter", kind: "tool", title: "通貨換算", subtitle: "GeoSub の最新レートで通貨を換算", path: "/tools/currency-converter", terms: ["為替", "通貨", "換算", "円"] },
  ],
  ko: [
    { id: "guides", kind: "article", title: "구독 가이드", subtitle: "가격, 결제, 계정 및 지역별 구독 안내", path: "/guides", terms: ["가이드", "방법", "구독"] },
    { id: "price-guide", kind: "article", title: "글로벌 가격 가이드", subtitle: "환율, 세금 및 지역별 가격 차이 안내", path: "/guides/price-guide", terms: ["가격", "세금", "지역", "저렴"] },
    { id: "payment-account", kind: "article", title: "결제 및 계정", subtitle: "결제 수단과 계정 지역 관련 안내", path: "/guides/payment-account", terms: ["결제", "계정", "지불"] },
    { id: "currency-converter", kind: "tool", title: "환율 계산기", subtitle: "GeoSub 최신 환율로 통화 변환", path: "/tools/currency-converter", terms: ["환율", "통화", "변환", "원"] },
  ],
  es: [
    { id: "guides", kind: "article", title: "Guías de suscripciones", subtitle: "Precios, pagos, cuentas y suscripciones regionales", path: "/guides", terms: ["guía", "cómo", "suscripción"] },
    { id: "price-guide", kind: "article", title: "Guía de precios globales", subtitle: "Tipos de cambio, impuestos y precios regionales", path: "/guides/price-guide", terms: ["precio", "impuesto", "región", "barato"] },
    { id: "payment-account", kind: "article", title: "Pagos y cuentas", subtitle: "Métodos de pago, región de la cuenta y suscripciones", path: "/guides/payment-account", terms: ["pago", "cuenta", "facturación"] },
    { id: "currency-converter", kind: "tool", title: "Conversor de divisas", subtitle: "Convierte divisas con los últimos tipos de GeoSub", path: "/tools/currency-converter", terms: ["tipo de cambio", "divisa", "convertir", "euro"] },
  ],
  tr: [
    { id: "guides", kind: "article", title: "Abonelik rehberleri", subtitle: "Fiyat, ödeme, hesap ve bölgesel abonelik rehberleri", path: "/guides", terms: ["rehber", "nasıl", "abonelik"] },
    { id: "price-guide", kind: "article", title: "Küresel fiyat rehberi", subtitle: "Döviz kurları, vergiler ve bölgesel fiyatlar", path: "/guides/price-guide", terms: ["fiyat", "vergi", "bölge", "ucuz"] },
    { id: "payment-account", kind: "article", title: "Ödeme ve hesap", subtitle: "Ödeme yöntemleri ve hesap bölgesi bilgileri", path: "/guides/payment-account", terms: ["ödeme", "hesap", "faturalandırma"] },
    { id: "currency-converter", kind: "tool", title: "Döviz çevirici", subtitle: "GeoSub'ın güncel kurlarıyla para birimi çevirin", path: "/tools/currency-converter", terms: ["döviz", "kur", "çevir", "lira"] },
  ],
  ar: [
    { id: "guides", kind: "article", title: "أدلة الاشتراكات", subtitle: "أدلة الأسعار والدفع والحساب والاشتراك حسب المنطقة", path: "/guides", terms: ["دليل", "كيفية", "اشتراك"] },
    { id: "price-guide", kind: "article", title: "دليل الأسعار العالمية", subtitle: "أسعار الصرف والضرائب وفروق الأسعار الإقليمية", path: "/guides/price-guide", terms: ["سعر", "ضريبة", "منطقة", "أرخص"] },
    { id: "payment-account", kind: "article", title: "الدفع والحساب", subtitle: "طرق الدفع ومنطقة الحساب وملاحظات الاشتراك", path: "/guides/payment-account", terms: ["دفع", "حساب", "فاتورة"] },
    { id: "currency-converter", kind: "tool", title: "محول العملات", subtitle: "حوّل العملات باستخدام أحدث أسعار GeoSub", path: "/tools/currency-converter", terms: ["صرف", "عملة", "تحويل", "ريال"] },
  ],
  fr: [
    { id: "guides", kind: "article", title: "Guides d'abonnement", subtitle: "Prix, paiement, compte et abonnements régionaux", path: "/guides", terms: ["guide", "comment", "abonnement"] },
    { id: "price-guide", kind: "article", title: "Guide des prix mondiaux", subtitle: "Taux de change, taxes et différences régionales", path: "/guides/price-guide", terms: ["prix", "taxe", "région", "moins cher"] },
    { id: "payment-account", kind: "article", title: "Paiement et compte", subtitle: "Moyens de paiement et région du compte", path: "/guides/payment-account", terms: ["paiement", "compte", "facturation"] },
    { id: "currency-converter", kind: "tool", title: "Convertisseur de devises", subtitle: "Convertissez avec les derniers taux de GeoSub", path: "/tools/currency-converter", terms: ["taux de change", "devise", "convertir", "euro"] },
  ],
  it: [
    { id: "guides", kind: "article", title: "Guide agli abbonamenti", subtitle: "Prezzi, pagamenti, account e abbonamenti regionali", path: "/guides", terms: ["guida", "come", "abbonamento"] },
    { id: "price-guide", kind: "article", title: "Guida ai prezzi globali", subtitle: "Tassi di cambio, imposte e differenze regionali", path: "/guides/price-guide", terms: ["prezzo", "imposta", "regione", "economico"] },
    { id: "payment-account", kind: "article", title: "Pagamento e account", subtitle: "Metodi di pagamento e regione dell'account", path: "/guides/payment-account", terms: ["pagamento", "account", "fatturazione"] },
    { id: "currency-converter", kind: "tool", title: "Convertitore di valuta", subtitle: "Converti con gli ultimi tassi di GeoSub", path: "/tools/currency-converter", terms: ["cambio", "valuta", "convertire", "euro"] },
  ],
  de: [
    { id: "guides", kind: "article", title: "Abonnement-Ratgeber", subtitle: "Preise, Zahlung, Konto und regionale Abonnements", path: "/guides", terms: ["ratgeber", "anleitung", "abonnement"] },
    { id: "price-guide", kind: "article", title: "Globaler Preisratgeber", subtitle: "Wechselkurse, Steuern und regionale Preise", path: "/guides/price-guide", terms: ["preis", "steuer", "region", "günstig"] },
    { id: "payment-account", kind: "article", title: "Zahlung und Konto", subtitle: "Zahlungsarten und Kontoregionen", path: "/guides/payment-account", terms: ["zahlung", "konto", "abrechnung"] },
    { id: "currency-converter", kind: "tool", title: "Währungsrechner", subtitle: "Mit den aktuellen GeoSub-Kursen umrechnen", path: "/tools/currency-converter", terms: ["wechselkurs", "währung", "umrechnen", "euro"] },
  ],
  pt: [
    { id: "guides", kind: "article", title: "Guias de assinaturas", subtitle: "Preços, pagamentos, contas e assinaturas regionais", path: "/guides", terms: ["guia", "como", "assinatura"] },
    { id: "price-guide", kind: "article", title: "Guia de preços globais", subtitle: "Câmbio, impostos e diferenças regionais", path: "/guides/price-guide", terms: ["preço", "imposto", "região", "barato"] },
    { id: "payment-account", kind: "article", title: "Pagamento e conta", subtitle: "Métodos de pagamento e região da conta", path: "/guides/payment-account", terms: ["pagamento", "conta", "faturação"] },
    { id: "currency-converter", kind: "tool", title: "Conversor de moedas", subtitle: "Converta moedas com as taxas mais recentes da GeoSub", path: "/tools/currency-converter", terms: ["câmbio", "moeda", "converter", "euro"] },
  ],
};

export function normalizeSearchText(value: string) {
  return value
    .normalize("NFKD")
    .toLocaleLowerCase()
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "");
}

function boundedDamerauLevenshtein(
  left: string,
  right: string,
  maxDistance: number
) {
  if (Math.abs(left.length - right.length) > maxDistance) {
    return maxDistance + 1;
  }

  const rows = left.length + 1;
  const columns = right.length + 1;
  const matrix = Array.from(
    { length: rows },
    () => Array<number>(columns).fill(0)
  );

  for (let row = 0; row < rows; row += 1) matrix[row][0] = row;
  for (let column = 0; column < columns; column += 1) {
    matrix[0][column] = column;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost
      );

      if (
        row > 1
        && column > 1
        && left[row - 1] === right[column - 2]
        && left[row - 2] === right[column - 1]
      ) {
        matrix[row][column] = Math.min(
          matrix[row][column],
          matrix[row - 2][column - 2] + 1
        );
      }
    }
  }

  return matrix[left.length][right.length];
}

function fuzzySearchScore(query: string, candidate: string) {
  if (query.length < 4 || candidate.length < 4) return 0;
  const maxDistance = query.length >= 8 ? 2 : 1;
  const distance = boundedDamerauLevenshtein(
    query,
    candidate,
    maxDistance
  );
  if (distance > maxDistance) return 0;
  return distance === 1 ? 68 : 60;
}

export function scoreSearchText(query: string, values: Array<string | null | undefined>, minLength = 2) {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length < minLength) return 0;

  const tokens = query.trim()
    .split(/\s+|(?<=\p{Script=Latin})(?=\p{Script=Han})|(?<=\p{Script=Han})(?=\p{Script=Latin})/u)
    .map(normalizeSearchText).filter(Boolean);
  const candidates = values.map((value) => normalizeSearchText(value || "")).filter(Boolean);
  if (tokens.length > 1 && !tokens.every((token) => candidates.some((value) => value.includes(token)))) return 0;

  let best = tokens.length > 1 ? 55 : 0;
  for (const normalizedValue of candidates) {
    if (normalizedValue === normalizedQuery) best = Math.max(best, 120);
    else if (normalizedValue.startsWith(normalizedQuery)) best = Math.max(best, 95);
    else if (normalizedValue.includes(normalizedQuery)) best = Math.max(best, 75);
    else if (normalizedQuery.includes(normalizedValue)) best = Math.max(best, 55);
    else if (normalizedQuery.length >= 2) best = Math.max(
      best,
      fuzzySearchScore(normalizedQuery, normalizedValue)
    );
  }
  return best;
}

export function getSearchPricingLocale(
  locale: SiteLocale,
  category: NonNullable<PublicSearchResult["category"]>,
): SiteLocale {
  // Software pricing currently has Chinese and English public routes.
  return category === "software" && locale !== "zh" && locale !== "en" ? "en" : locale;
}

export function getProductSearchAliases(slug: string) {
  return productAliases[slug] || [];
}

export function getSearchResources(locale: PreparedSiteLocale, query: string) {
  return resourceCopy[locale]
    .map((resource) => ({
      ...resource,
      score: scoreSearchText(query, [resource.title, resource.subtitle, ...resource.terms]),
    }))
    .filter((resource) => resource.score > 0);
}
