export type IpNetworkType =
  | "datacenter"
  | "commercial_hosting"
  | "native_isp"
  | "residential"
  | "unknown";

export type IpRiskLevel = "low" | "medium" | "high" | "unknown";

export type IpVersion = "IPv4" | "IPv6" | "unknown";

export interface IpIntelligenceRecord {
  ip: string;
  ipVersion: IpVersion;
  country: string | null;
  countryCode: string | null;
  city: string | null;
  timezone: string | null;
  asn: string | null;
  org: string | null;
  isp: string | null;
  isHosting: boolean | null;
  isProxy: boolean | null;
  isMobile: boolean | null;
  source: "ip-api" | "ipwho.is" | "ipapi.co" | "headers-fallback";
  intelligenceAvailable: boolean;
  isLocalFallback?: boolean;
}

export interface ScenarioHint {
  id: "ai" | "payment" | "streaming";
  titleZh: string;
  titleEn: string;
  status: "good" | "caution" | "warning" | "unknown";
  labelZh: string;
  labelEn: string;
  detailZh: string;
  detailEn: string;
}

export interface IpRiskAssessment {
  networkType: IpNetworkType;
  networkTypeLabelZh: string;
  networkTypeLabelEn: string;
  riskLevel: IpRiskLevel;
  riskLabelZh: string;
  riskLabelEn: string;
  score: number | null;
  summaryZh: string;
  summaryEn: string;
  signalsZh: string[];
  signalsEn: string[];
  timezoneConsistent: boolean | null;
  scenarios: ScenarioHint[];
}

const KNOWN_DATACENTER_ASNS = new Set([
  "AS14061", // DigitalOcean
  "AS16509", // Amazon AWS
  "AS14618", // Amazon AWS
  "AS15169", // Google Cloud / Google LLC
  "AS396982", // Google Cloud
  "AS8075", // Microsoft Azure
  "AS20473", // Vultr / Choopa
  "AS63949", // Akamai / Linode
  "AS16276", // OVH
  "AS24940", // Hetzner
  "AS31898", // Oracle Cloud
  "AS45102", // Alibaba Cloud
  "AS132203", // Tencent Cloud
  "AS13335", // Cloudflare
  "AS9009", // M247
  "AS60068", // Datacamp / CDN77
  "AS212238", // Datacamp
  "AS51167", // Contabo
  "AS12876", // Scaleway
  "AS36352", // ColoCrossing
  "AS46562", // Performive / Total Server Solutions
  "AS25820", // IT7 Networks / BandwagonHost
  "AS40065", // CNSERVERS
  "AS398101", // GoDaddy / Hosting
  "AS62563", // GTHost
  "AS197540", // netcup
]);

const PUBLIC_CLOUD_DATACENTER_KEYWORDS = [
  "amazon",
  "aws",
  "google cloud",
  "microsoft",
  "azure",
  "digitalocean",
  "vultr",
  "choopa",
  "linode",
  "akamai connected cloud",
  "ovh",
  "hetzner",
  "oracle",
  "alibaba",
  "aliyun",
  "tencent",
  "huawei cloud",
  "cloudflare",
  "m247",
  "datacamp",
  "contabo",
  "scaleway",
  "colocrossing",
  "bandwagon",
  "it7 networks",
  "racknerd",
  "leaseweb",
  "quadranet",
  "psychz",
  "sharktech",
  "zenlayer",
  "hostinger",
  "netcup",
  "kamatera",
  "upcloud",
  "lightsail",
  "fastly",
  "cdn77",
];

const GENERIC_HOSTING_KEYWORDS = [
  "server",
  "hosting",
  "datacenter",
  "data center",
  "cloud",
  "vps",
  "colocation",
  "dedicated",
];

const COMMERCIAL_HOSTING_KEYWORDS = [
  "transit",
  "backbone",
  "network solutions",
  "communications llc",
  "internet services",
  "layer",
  "datacomm",
  "cogent",
  "hurricane electric",
  "he.net",
  "gtt",
  "zayo",
  "telia",
  "ntt",
  "pccw",
];

const RESIDENTIAL_ISP_KEYWORDS = [
  "comcast",
  "xfinity",
  "verizon",
  "at&t",
  "charter",
  "spectrum",
  "cox communications",
  "t-mobile",
  "sprint",
  "frontier",
  "centurylink",
  "lumen",
  "bell canada",
  "rogers",
  "telus",
  "british telecom",
  "bt ",
  "virgin media",
  "sky broadband",
  "deutsche telekom",
  "vodafone",
  "orange",
  "free sas",
  "ntt east",
  "ntt west",
  "kddi",
  "softbank",
  "sony network",
  "kt corporation",
  "sk broadband",
  "lg uplus",
  "singtel",
  "starhub",
  "hkt",
  "pccw-hkt",
  "chunghwa telecom",
  "chinanet",
  "china telecom",
  "china unicom",
  "china mobile",
  "telstra",
  "optus",
  "broadband",
  "fiber",
  "fibre",
  "cable",
  "wireless",
  "telecom",
  "mobile",
];

export function detectIpVersion(ip: string | null | undefined): IpVersion {
  if (!ip) return "unknown";
  if (ip.includes(":")) return "IPv6";
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return "IPv4";
  return "unknown";
}

export function normalizeAsn(rawAsn: string | null | undefined): string | null {
  if (!rawAsn) return null;
  const match = rawAsn.trim().match(/(?:AS)?(\d+)/i);
  if (!match) return null;
  return `AS${match[1]}`;
}

function matchesKeyword(haystack: string, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => haystack.includes(keyword));
}

function compareTimezones(
  ipTimezone: string | null,
  clientTimezone: string | null | undefined,
): boolean | null {
  if (!ipTimezone || !clientTimezone) return null;
  const normalizedIp = ipTimezone.trim().toLowerCase();
  const normalizedClient = clientTimezone.trim().toLowerCase();
  if (!normalizedIp || !normalizedClient) return null;
  return normalizedIp === normalizedClient;
}

export function evaluateIpRisk(
  record: IpIntelligenceRecord,
  clientTimezone?: string | null,
): IpRiskAssessment {
  const timezoneConsistent = compareTimezones(record.timezone, clientTimezone);

  if (!record.intelligenceAvailable) {
    return {
      networkType: "unknown",
      networkTypeLabelZh: "暂无法判定",
      networkTypeLabelEn: "Unavailable",
      riskLevel: "unknown",
      riskLabelZh: "情报暂不可用",
      riskLabelEn: "Intelligence Unavailable",
      score: null,
      summaryZh:
        "当前仅获取到基础出口 IP 信息，上游 ASN 与机房情报源暂时超时或限流。请稍后点击「重新检测」再次核验，系统不会编造风险等级。",
      summaryEn:
        "Only basic egress IP data is available right now because upstream ASN intelligence providers timed out or rate-limited. Click Re-check shortly—GeoSub does not fabricate risk ratings.",
      signalsZh: ["外部 ASN 情报接口暂时不可用，未进行风险估算"],
      signalsEn: ["Upstream ASN intelligence temporarily unavailable; no risk estimate fabricated"],
      timezoneConsistent,
      scenarios: [
        {
          id: "ai",
          titleZh: "ChatGPT / Claude 防降智与封号",
          titleEn: "ChatGPT / Claude Account Risk",
          status: "unknown",
          labelZh: "待复测",
          labelEn: "Pending",
          detailZh: "需获取完整 ASN 与机房属性后再参考评估。",
          detailEn: "Re-check once ASN and hosting intelligence is available.",
        },
        {
          id: "payment",
          titleZh: "跨区 App Store / 银行卡风控",
          titleEn: "Cross-Region Store & Card Risk",
          status: "unknown",
          labelZh: "待复测",
          labelEn: "Pending",
          detailZh: "需确认出口国家、时区与 ASN 归属后再参考评估。",
          detailEn: "Re-check once egress country, timezone, and ASN are available.",
        },
        {
          id: "streaming",
          titleZh: "流媒体（Netflix / HBO Max / YouTube）解锁参考",
          titleEn: "Streaming Unlock Reference",
          status: "unknown",
          labelZh: "待复测",
          labelEn: "Pending",
          detailZh: "需确认是否为机房段后再评估流媒体拦截概率。",
          detailEn: "Re-check once datacenter classification is available.",
        },
      ],
    };
  }

  const normalizedAsn = normalizeAsn(record.asn);
  const combinedOrg = `${record.org ?? ""} ${record.isp ?? ""}`.toLowerCase();

  const isKnownDatacenterAsn = normalizedAsn ? KNOWN_DATACENTER_ASNS.has(normalizedAsn) : false;
  const hasPublicCloudKeyword = matchesKeyword(combinedOrg, PUBLIC_CLOUD_DATACENTER_KEYWORDS);
  const hasGenericHostingKeyword = matchesKeyword(combinedOrg, GENERIC_HOSTING_KEYWORDS);
  const hasCommercialKeyword = matchesKeyword(combinedOrg, COMMERCIAL_HOSTING_KEYWORDS);
  const hasResidentialKeyword = matchesKeyword(combinedOrg, RESIDENTIAL_ISP_KEYWORDS);

  let networkType: IpNetworkType = "native_isp";
  if (isKnownDatacenterAsn || hasPublicCloudKeyword) {
    networkType = "datacenter";
  } else if (
    record.isHosting === true ||
    record.isProxy === true ||
    hasGenericHostingKeyword ||
    hasCommercialKeyword
  ) {
    networkType = "commercial_hosting";
  } else if (record.isMobile === true || hasResidentialKeyword) {
    networkType = "residential";
  } else if (record.org || record.isp) {
    networkType = "native_isp";
  } else {
    networkType = "unknown";
  }

  let riskScore = 20;
  const signalsZh: string[] = [];
  const signalsEn: string[] = [];

  if (networkType === "datacenter") {
    riskScore += 55;
    signalsZh.push("ASN 归属为常见公有云/高复用数据中心段，公共出口复用度通常较高");
    signalsEn.push("ASN belongs to a major public cloud or high-contention datacenter range");
  } else if (networkType === "commercial_hosting") {
    riskScore += 20;
    signalsZh.push(
      "归属非公有云大厂的商业托管/独立机房段，未命中常见高滥用公有云 ASN，实际风控表现取决于共享人数",
    );
    signalsEn.push(
      "Belongs to an independent commercial hosting range outside major public clouds; stability depends on shared user count",
    );
  } else if (networkType === "residential") {
    riskScore -= 5;
    signalsZh.push("归属运营商具备常见宽带/移动原生特征");
    signalsEn.push("Provider matches typical residential broadband or mobile carrier traits");
  } else if (networkType === "native_isp") {
    riskScore += 5;
    signalsZh.push("未命中常见公有云机房特征，偏向常规 ISP 归属");
    signalsEn.push("Does not match common public cloud ranges; appears to be a standard ISP");
  }

  if (record.isProxy === true) {
    riskScore += 30;
    signalsZh.push("上游情报标记该 IP 存在代理/公共出口转发特征");
    signalsEn.push("Upstream intelligence flags this IP as a proxy or shared relay exit");
  }

  if (timezoneConsistent === false) {
    riskScore += 25;
    signalsZh.push("浏览器本地时区与当前出口 IP 所在时区不一致，易触发风控二次校验");
    signalsEn.push("Browser timezone differs from IP geolocation timezone, which can trigger extra checks");
  } else if (timezoneConsistent === true) {
    signalsZh.push("浏览器本地时区与出口 IP 所在时区一致");
    signalsEn.push("Browser timezone matches the egress IP timezone");
  }

  const clampedScore = Math.max(5, Math.min(98, riskScore));

  let riskLevel: IpRiskLevel;
  if (clampedScore >= 70) {
    riskLevel = "high";
  } else if (clampedScore >= 40) {
    riskLevel = "medium";
  } else {
    riskLevel = "low";
  }

  const networkTypeLabels: Record<IpNetworkType, { zh: string; en: string }> = {
    datacenter: { zh: "公有云 / 共享机房 IP", en: "Public Cloud / Datacenter IP" },
    commercial_hosting: { zh: "商业托管 / 独立机房 IP", en: "Commercial Hosting / Independent DC" },
    native_isp: { zh: "ISP 原生网络", en: "Native ISP Network" },
    residential: { zh: "住宅 / 宽带特征 IP", en: "Residential / Carrier IP" },
    unknown: { zh: "未识别类型", en: "Unclassified" },
  };

  const riskMeta: Record<
    Exclude<IpRiskLevel, "unknown">,
    { labelZh: string; labelEn: string; summaryZh: string; summaryEn: string }
  > = {
    low: {
      labelZh: "低风险 · 环境较纯净",
      labelEn: "Low Risk · Clean Profile",
      summaryZh:
        "当前出口未命中高复用公有云机房特征，整体环境相对稳定。日常使用海外 AI 与流媒体时，只需保持地区固定、避免频繁跨国切换即可。",
      summaryEn:
        "This exit does not match high-contention public datacenter ranges. Keep your region consistent and avoid frequent country switching.",
    },
    medium: {
      labelZh: "中等风险 · 商业托管或时区差异",
      labelEn: "Medium Risk · Hosting or Timezone Signal",
      summaryZh:
        "当前出口属于非公有云大厂的商业托管段，或存在浏览器时区与出口地区不一致。若未检出公共代理标记，实际稳定性主要取决于同 IP 共享人数（是否少人/独享）以及时区是否对齐。",
      summaryEn:
        "Independent commercial hosting range or browser/IP timezone mismatch detected. When not flagged as a public proxy, stability mainly depends on low shared user count and aligned timezone.",
    },
    high: {
      labelZh: "高风险 · 公有云机房或代理标记",
      labelEn: "High Risk · Public Cloud or Flagged Proxy",
      summaryZh:
        "当前出口命中常见公有云高复用机房段或上游代理转发标记，较易被 Claude、ChatGPT 与支付网关识别为高风险环境，进而引发降智、强制验证、绑卡失败或账号受限。",
      summaryEn:
        "This IP matches a heavily reused public cloud range or upstream proxy flag, which frequently triggers AI quality throttling, payment blocks, or account restrictions.",
    },
  };

  const scenarios: ScenarioHint[] = [
    {
      id: "ai",
      titleZh: "ChatGPT / Claude 防降智与封号",
      titleEn: "ChatGPT / Claude Account Stability",
      status: riskLevel === "high" ? "warning" : riskLevel === "medium" ? "caution" : "good",
      labelZh:
        riskLevel === "high"
          ? "高风控概率"
          : riskLevel === "medium"
            ? "需留意验证"
            : "适配较好",
      labelEn:
        riskLevel === "high"
          ? "High Risk"
          : riskLevel === "medium"
            ? "Caution"
            : "Favorable",
      detailZh:
        riskLevel === "high"
          ? "数据中心共享 IP 容易触发 Claude 账号封禁复核及 ChatGPT 降智（高频验证码、无法联网/降级为轻量模型）。"
          : riskLevel === "medium"
            ? "可能偶发人机校验或风控提示，建议保持固定美区/日区出口并校准系统时区。"
            : "当前 ASN 特征相对温和，配合固定地区登录可降低风控误判概率。",
      detailEn:
        riskLevel === "high"
          ? "Shared datacenter ranges frequently trigger Claude risk reviews and ChatGPT throttling or repeated captchas."
          : riskLevel === "medium"
            ? "Occasional verification prompts may occur; keep a fixed region and matching system timezone."
            : "ASN profile looks mild; pairing with a fixed login region helps maintain stability.",
    },
    {
      id: "payment",
      titleZh: "跨区 App Store / 银行卡风控",
      titleEn: "Cross-Region Store & Card Risk",
      status:
        riskLevel === "high" || timezoneConsistent === false
          ? "warning"
          : riskLevel === "medium"
            ? "caution"
            : "good",
      labelZh:
        riskLevel === "high" || timezoneConsistent === false
          ? "易触发锁卡/拒付"
          : riskLevel === "medium"
            ? "建议核对地区一致"
            : "基础匹配良好",
      labelEn:
        riskLevel === "high" || timezoneConsistent === false
          ? "Elevated Decline Risk"
          : riskLevel === "medium"
            ? "Verify Region Match"
            : "Baseline Aligned",
      detailZh:
        timezoneConsistent === false
          ? "检测到时区与出口地区不符，且机房特征会提高 Stripe/Apple 支付风控拦截率，结账前建议统一出口地区与时区。"
          : riskLevel === "high"
            ? "公有云机房出口在绑定外币卡或跨区订阅结算时更容易被发卡行或支付网关拒绝。"
            : "出口特征较平稳，实际扣款仍取决于发卡行地区、账单地址及平台政策。",
      detailEn:
        timezoneConsistent === false
          ? "Timezone mismatch combined with hosting signals increases Stripe/Apple billing declines."
          : riskLevel === "high"
            ? "Datacenter exits are more likely to be declined by payment gateways during cross-region checkout."
            : "Egress profile is steady; final approval still depends on card issuer and billing address rules.",
    },
    {
      id: "streaming",
      titleZh: "流媒体（Netflix / HBO Max / YouTube）解锁参考",
      titleEn: "Streaming Unlock Reference",
      status: riskLevel === "high" ? "warning" : riskLevel === "medium" ? "caution" : "good",
      labelZh:
        riskLevel === "high"
          ? "易限自制剧/报错"
          : riskLevel === "medium"
            ? "部分库可能受限"
            : "原生解锁友好",
      labelEn:
        riskLevel === "high"
          ? "Likely Restricted"
          : riskLevel === "medium"
            ? "Partial Access"
            : "Unlock Friendly",
      detailZh:
        riskLevel === "high"
          ? "常见机房 ASN 段经常被 Netflix 仅限自制剧或被 HBO Max / YouTube 地区校验拦截。"
          : riskLevel === "medium"
            ? "商业托管段对部分版权地区库存在不确定性，实际可用性以平台实时检测为准。"
            : "非典型机房段对流媒体地区识别更友好，但仍受平台实时库规则影响。",
      detailEn:
        riskLevel === "high"
          ? "Known datacenter ASNs are often limited to Netflix Originals or blocked by HBO Max region checks."
          : riskLevel === "medium"
            ? "Commercial hosting ranges may see partial catalog restrictions depending on platform checks."
            : "Non-datacenter ISP traits are generally friendlier to regional streaming catalogs.",
    },
  ];

  const meta = riskMeta[riskLevel];

  return {
    networkType,
    networkTypeLabelZh: networkTypeLabels[networkType].zh,
    networkTypeLabelEn: networkTypeLabels[networkType].en,
    riskLevel,
    riskLabelZh: meta.labelZh,
    riskLabelEn: meta.labelEn,
    score: clampedScore,
    summaryZh: meta.summaryZh,
    summaryEn: meta.summaryEn,
    signalsZh,
    signalsEn,
    timezoneConsistent,
    scenarios,
  };
}
