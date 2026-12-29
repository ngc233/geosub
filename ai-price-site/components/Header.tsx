"use client";

import Link from "next/link";
import { GuideTranslationContext } from "./ClientSiteChrome";
import PublicHeader from "./PublicHeader";
import { resolveCanvasLocale, type CanvasLocale } from "../lib/canvas-ui-copy";
import { isUnifiedPublicLocale, usesUnifiedPublicStyle } from "../lib/public-style-rollout";
import { ChevronDown, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useContext, useEffect, useRef, useState } from "react";
import { getLanguageSwitchHref, isBilingualEvidencePath, isChineseOnlyGamePath } from "../lib/language-switch-route";
import { shouldHideFromPublicNavigation } from "../lib/public-launch-routes";
import { isSeoIndexableLocale } from "../lib/seo-indexing-policy";
import {
  getSiteLocaleFromPath,
  siteLocaleDefinitions,
  stripSiteLocale,
  supportedSiteLocales,
  withSiteLocale,
  type PreparedSiteLocale,
  type SiteLocale,
} from "../lib/site-locale";
import GlobalSearch from "./GlobalSearch";

export type NavChild = {
  name: string;
  href: string;
  external?: boolean;
  description?: string;
};

export type NavItem = {
  name: string;
  href: string;
  external?: boolean;
  match?: string[];
  children?: NavChild[];
};

const fallbackNavItemsByLocale: Record<PreparedSiteLocale, NavItem[]> =
  {
  zh: [
    { name: "首页", href: "/", match: ["/"] },
    {
      name: "数字订阅",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing", "/software-pricing"],
      children: [
        {
          name: "AI 订阅",
          href: "/ai-pricing",
          description: "比较 ChatGPT、Claude、Gemini 等 AI 服务订阅价格。",
        },
        {
          name: "流媒体",
          href: "/streaming-pricing",
          description: "比较 Netflix、YouTube Premium、Spotify 等内容订阅价格。",
        },
        {
          name: "软件价格",
          href: "/software-pricing",
          description: "比较工具与效率软件的购买价和订阅价。",
        },
      ],
    },
    {
      name: "订阅指南",
      href: "/guides",
      match: ["/guides", "/articles"],
      children: [
        {
          name: "全部指南",
          href: "/guides",
          description: "查看订阅、支付、账号和价格方法论内容。",
        },
        {
          name: "价格指南",
          href: "/guides/price-guide",
          description: "了解地区价格差异、汇率、税费和购买决策。",
        },
        {
          name: "支付与账号",
          href: "/guides/payment-account",
          description: "跨区支付、账号注册和订阅注意事项。",
        },
        {
          name: "工具测评",
          href: "/guides/tool-review",
          description: "按真实任务、能力边界与持续成本判断订阅价值。",
        },
        {
          name: "方法论",
          href: "/guides/methodology",
          description: "了解套餐匹配、样本一致性与四种日期口径。",
        },
      ],
    },
    { name: "数据来源", href: "/data-sources", match: ["/data-sources"] },
  ],
  "zh-tw": [
    { name: "首頁", href: "/", match: ["/"] },
    {
        name: "數字訂閱",
        href: "/ai-pricing",
        match: ["/ai-pricing", "/streaming-pricing"],
        children: [
            {
                name: "AI 訂閱",
                href: "/ai-pricing",
                description: "比較 ChatGPT、Claude、Gemini 等 AI 服務訂閱價格。",
            },
            {
                name: "流媒體",
                href: "/streaming-pricing",
                description: "比較 Netflix、YouTube Premium、Spotify 等內容訂閱價格。",
            },
        ],
    },
    {
        name: "訂閱指南",
        href: "/guides",
        match: ["/guides", "/articles"],
        children: [
            {
                name: "全部指南",
                href: "/guides",
                description: "檢視訂閱、支付、帳號和價格方法論內容。",
            },
            {
                name: "價格指南",
                href: "/guides/price-guide",
                description: "瞭解地區價格差異、匯率、稅費和購買決策。",
            },
            {
                name: "支付與帳號",
                href: "/guides/payment-account",
                description: "跨區支付、帳號註冊和訂閱注意事項。",
            },
        ],
    },
    { name: "資料來源", href: "/data-sources", match: ["/data-sources"] },
],
  en: [
    { name: "Home", href: "/", match: ["/"] },
    {
      name: "Digital Subscriptions",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing", "/software-pricing"],
      children: [
        {
          name: "AI Subscriptions",
          href: "/ai-pricing",
          description: "Compare ChatGPT, Claude, Gemini and other AI service prices.",
        },
        {
          name: "Streaming",
          href: "/streaming-pricing",
          description: "Compare Netflix, YouTube Premium, Spotify and other subscriptions.",
        },
        {
          name: "Software",
          href: "/software-pricing",
          description: "Compare Canva, Notion, CapCut, Adobe Lightroom and Goodnotes prices.",
        },
      ],
    },
    {
      name: "Guides",
      href: "/guides",
      match: ["/guides", "/articles"],
      children: [
        {
          name: "All Guides",
          href: "/guides",
          description: "Browse subscription, payment, account, and pricing guides.",
        },
        {
          name: "Price Guide",
          href: "/guides/price-guide",
          description: "Understand regional pricing, exchange rates, and taxes.",
        },
        {
          name: "Payment & Account",
          href: "/guides/payment-account",
          description: "Account setup, payment methods, and subscription notes.",
        },
        {
          name: "Tool Review",
          href: "/guides/tool-review",
          description: "Evaluate tools by real workflows, limits, and ongoing cost.",
        },
        {
          name: "Methodology",
          href: "/guides/methodology",
          description: "How regional prices, currencies, and dates are verified.",
        },
      ],
    },
    { name: "Data Sources", href: "/data-sources", match: ["/data-sources"] },
  ],
  ja: [
    { name: "ホーム", href: "/", match: ["/"] },
    {
      name: "デジタルサブスクリプション",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        {
          name: "AI サブスクリプション",
          href: "/ai-pricing",
          description: "ChatGPT、Claude、Gemini などの地域別料金を比較します。",
        },
        {
          name: "ストリーミング",
          href: "/streaming-pricing",
          description: "Netflix、Disney+ などの地域別料金を比較します。",
        },
      ],
    },
    { name: "ガイド", href: "/guides", match: ["/guides", "/articles"] },
    { name: "データソース", href: "/data-sources", match: ["/data-sources"] },
  ],
  ko: [
    { name: "홈", href: "/", match: ["/"] },
    {
      name: "디지털 구독",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        {
          name: "AI 구독",
          href: "/ai-pricing",
          description: "ChatGPT, Claude, Gemini 등의 국가별 구독료를 비교합니다.",
        },
        {
          name: "스트리밍",
          href: "/streaming-pricing",
          description: "Netflix, Disney+ 등의 국가별 구독료를 비교합니다.",
        },
      ],
    },
    { name: "가이드", href: "/guides", match: ["/guides", "/articles"] },
    { name: "데이터 출처", href: "/data-sources", match: ["/data-sources"] },
  ],
  es: [
    { name: "Inicio", href: "/", match: ["/"] },
    {
      name: "Suscripciones digitales",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        {
          name: "Suscripciones de IA",
          href: "/ai-pricing",
          description: "Compara los precios regionales de ChatGPT, Claude, Gemini y más.",
        },
        {
          name: "Streaming",
          href: "/streaming-pricing",
          description: "Compara los precios regionales de Netflix, Disney+ y más.",
        },
      ],
    },
    { name: "Guías", href: "/guides", match: ["/guides", "/articles"] },
    { name: "Fuentes de datos", href: "/data-sources", match: ["/data-sources"] },
  ],
  tr: [
    { name: "Ana Sayfa", href: "/", match: ["/"] },
    {
      name: "Dijital Abonelikler",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        {
          name: "Yapay Zekâ Abonelikleri",
          href: "/ai-pricing",
          description:
            "ChatGPT, Claude, Gemini ve diğer hizmetlerin ülkelere göre abonelik fiyatlarını karşılaştırın.",
        },
        {
          name: "Dijital Yayın",
          href: "/streaming-pricing",
          description:
            "Netflix, Disney+ ve diğer yayın hizmetlerinin ülkelere göre fiyatlarını karşılaştırın.",
        },
      ],
    },
    { name: "Rehberler", href: "/guides", match: ["/guides", "/articles"] },
    { name: "Veri Kaynakları", href: "/data-sources", match: ["/data-sources"] },
  ],
  ar: [
    { name: "الرئيسية", href: "/", match: ["/"] },
    {
      name: "الاشتراكات الرقمية",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        {
          name: "اشتراكات الذكاء الاصطناعي",
          href: "/ai-pricing",
          description: "قارن أسعار ChatGPT وClaude وGemini حسب البلد والمنطقة.",
        },
        {
          name: "خدمات البث",
          href: "/streaming-pricing",
          description: "قارن أسعار Netflix وDisney+ وغيرها حسب البلد والمنطقة.",
        },
      ],
    },
    { name: "الأدلة", href: "/guides", match: ["/guides", "/articles"] },
    { name: "مصادر البيانات", href: "/data-sources", match: ["/data-sources"] },
  ],
  fr: [
    { name: "Accueil", href: "/", match: ["/"] },
    {
      name: "Abonnements numériques",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        { name: "Abonnements IA", href: "/ai-pricing", description: "Comparez les prix de ChatGPT, Claude, Gemini et d’autres services selon les pays." },
        { name: "Streaming", href: "/streaming-pricing", description: "Comparez les prix de Netflix, Disney+ et d’autres services selon les pays." },
      ],
    },
    { name: "Guides", href: "/guides", match: ["/guides", "/articles"] },
    { name: "Sources des données", href: "/data-sources", match: ["/data-sources"] },
  ],
  it: [
    { name: "Home", href: "/", match: ["/"] },
    {
      name: "Abbonamenti digitali",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        { name: "Abbonamenti IA", href: "/ai-pricing", description: "Confronta i prezzi di ChatGPT, Claude, Gemini e altri servizi nei vari paesi." },
        { name: "Streaming", href: "/streaming-pricing", description: "Confronta i prezzi di Netflix, Disney+ e altri servizi nei vari paesi." },
      ],
    },
    { name: "Guide", href: "/guides", match: ["/guides", "/articles"] },
    { name: "Fonti dei dati", href: "/data-sources", match: ["/data-sources"] },
  ],
  de: [
    { name: "Startseite", href: "/", match: ["/"] },
    {
      name: "Digitale Abonnements",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        { name: "KI-Abonnements", href: "/ai-pricing", description: "Vergleichen Sie die Preise von ChatGPT, Claude, Gemini und weiteren Diensten nach Land." },
        { name: "Streaming", href: "/streaming-pricing", description: "Vergleichen Sie die Preise von Netflix, Disney+ und weiteren Diensten nach Land." },
      ],
    },
    { name: "Ratgeber", href: "/guides", match: ["/guides", "/articles"] },
    { name: "Datenquellen", href: "/data-sources", match: ["/data-sources"] },
  ],
  pt: [
    { name: "Início", href: "/", match: ["/"] },
    {
      name: "Assinaturas digitais",
      href: "/ai-pricing",
      match: ["/ai-pricing", "/streaming-pricing"],
      children: [
        { name: "Assinaturas de IA", href: "/ai-pricing", description: "Compare os preços do ChatGPT, Claude, Gemini e outros serviços por país." },
        { name: "Streaming", href: "/streaming-pricing", description: "Compare os preços da Netflix, Disney+ e outros serviços por país." },
      ],
    },
    { name: "Guias", href: "/guides", match: ["/guides", "/articles"] },
    { name: "Fontes de dados", href: "/data-sources", match: ["/data-sources"] },
  ],
  };

const languages = supportedSiteLocales
  .filter((code) => isUnifiedPublicLocale(code))
  .map((code) => ({
    code,
    short: siteLocaleDefinitions[code].shortLabel,
    name: siteLocaleDefinitions[code].label,
  }));

const headerCopy: Record<
  PreparedSiteLocale,
  {
    home: string;
    homeLinkLabel: string;
    primaryNavigationLabel: string;
    openMenuLabel: string;
    closeMenuLabel: string;
    currentSectionLabel: string;
  }
> = {
  zh: {
    home: "首页",
    homeLinkLabel: "GeoSub 首页",
    primaryNavigationLabel: "主导航",
    openMenuLabel: "打开菜单",
    closeMenuLabel: "关闭菜单",
    currentSectionLabel: "当前栏目：",
  },
  "zh-tw": {
    home: "首頁",
    homeLinkLabel: "GeoSub 首頁",
    primaryNavigationLabel: "主導航",
    openMenuLabel: "開啟選單",
    closeMenuLabel: "關閉選單",
    currentSectionLabel: "當前欄目：",
},
  en: {
    home: "Home",
    homeLinkLabel: "GeoSub home",
    primaryNavigationLabel: "Primary navigation",
    openMenuLabel: "Open menu",
    closeMenuLabel: "Close menu",
    currentSectionLabel: "Current section:",
  },
  ja: {
    home: "ホーム",
    homeLinkLabel: "GeoSub ホーム",
    primaryNavigationLabel: "メインナビゲーション",
    openMenuLabel: "メニューを開く",
    closeMenuLabel: "メニューを閉じる",
    currentSectionLabel: "現在のセクション：",
  },
  ko: {
    home: "홈",
    homeLinkLabel: "GeoSub 홈",
    primaryNavigationLabel: "주요 메뉴",
    openMenuLabel: "메뉴 열기",
    closeMenuLabel: "메뉴 닫기",
    currentSectionLabel: "현재 메뉴:",
  },
  es: {
    home: "Inicio",
    homeLinkLabel: "Inicio de GeoSub",
    primaryNavigationLabel: "Navegación principal",
    openMenuLabel: "Abrir menú",
    closeMenuLabel: "Cerrar menú",
    currentSectionLabel: "Sección actual:",
  },
  tr: {
    home: "Ana Sayfa",
    homeLinkLabel: "GeoSub ana sayfası",
    primaryNavigationLabel: "Ana menü",
    openMenuLabel: "Menüyü aç",
    closeMenuLabel: "Menüyü kapat",
    currentSectionLabel: "Geçerli bölüm:",
  },
  ar: {
    home: "الرئيسية",
    homeLinkLabel: "الصفحة الرئيسية لـ GeoSub",
    primaryNavigationLabel: "التنقل الرئيسي",
    openMenuLabel: "فتح القائمة",
    closeMenuLabel: "إغلاق القائمة",
    currentSectionLabel: "القسم الحالي:",
  },
  fr: {
    home: "Accueil",
    homeLinkLabel: "Accueil GeoSub",
    primaryNavigationLabel: "Navigation principale",
    openMenuLabel: "Ouvrir le menu",
    closeMenuLabel: "Fermer le menu",
    currentSectionLabel: "Rubrique actuelle :",
  },
  it: {
    home: "Home",
    homeLinkLabel: "Home di GeoSub",
    primaryNavigationLabel: "Navigazione principale",
    openMenuLabel: "Apri il menu",
    closeMenuLabel: "Chiudi il menu",
    currentSectionLabel: "Sezione attuale:",
  },
  de: {
    home: "Startseite",
    homeLinkLabel: "GeoSub-Startseite",
    primaryNavigationLabel: "Hauptnavigation",
    openMenuLabel: "Menü öffnen",
    closeMenuLabel: "Menü schließen",
    currentSectionLabel: "Aktueller Bereich:",
  },
  pt: {
    home: "Início",
    homeLinkLabel: "Início do GeoSub",
    primaryNavigationLabel: "Navegação principal",
    openMenuLabel: "Abrir menu",
    closeMenuLabel: "Fechar menu",
    currentSectionLabel: "Secção atual:",
  },
};

function filterNavigationItems(items: NavItem[], locale: SiteLocale) {
  const visible = (item: NavChild) => !shouldHideFromPublicNavigation(item.href, locale);
  return items.filter(visible).map((item) => ({
    ...item,
    children: item.children?.filter(visible),
  }));
}

function normalizePath(pathname: string) {
  if (!pathname) return "/";
  const withoutQuery = pathname.split("?")[0];
  const normalized =
    withoutQuery.endsWith("/") && withoutQuery !== "/"
      ? withoutQuery.slice(0, -1)
      : withoutQuery;

  return normalized || "/";
}

function isCountryPagePilotPath(pathname: string) {
  return /^\/(?:zh|en)\/(?:ai-pricing|streaming-pricing)\/[^/]+\/regions\/[^/]+$/.test(
    normalizePath(pathname),
  );
}

function isNavItemActive(item: NavItem, pathname: string) {
  if (item.external) return false;

  const currentPath = stripSiteLocale(pathname);

  if (item.href === "/") {
    return currentPath === "/";
  }

  const matchList = item.match && item.match.length > 0 ? item.match : [item.href];
  const childMatchList =
    item.children?.filter((child) => !child.external).map((child) => child.href) ?? [];

  return [...matchList, ...childMatchList].some((matchPath) => {
    const cleanMatch = normalizePath(matchPath);
    return currentPath === cleanMatch || currentPath.startsWith(`${cleanMatch}/`);
  });
}

function ChevronIcon({ open = false }: { open?: boolean }) {
  return (
    <ChevronDown
      aria-hidden="true"
      className={[
        "h-4 w-4 text-zinc-400 transition-transform duration-200 ease-out",
        open ? "rotate-180" : "",
      ].join(" ")}
      strokeWidth={1.8}
    />
  );
}

function MenuIcon({ open }: { open: boolean }) {
  const Icon = open ? X : Menu;
  return <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />;
}

export default function Header({
  initialNavItemsByLocale = {},
  showGameNavigation = false,
  initialGuideTranslation = null,
}: {
  initialNavItemsByLocale?: Partial<Record<SiteLocale, NavItem[]>>;
  showGameNavigation?: boolean;
  initialGuideTranslation?: string | null;
}) {
  const pathname = usePathname();
  const translation = useContext(GuideTranslationContext);
  const guideTranslation = translation === undefined ? initialGuideTranslation : translation;
  const navDropdownRef = useRef<HTMLDivElement | null>(null);
  const languageMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopDropdown, setDesktopDropdown] = useState<string | null>(null);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const currentLocaleCode = getSiteLocaleFromPath(pathname);
  const currentLocale =
    languages.find((item) => item.code === currentLocaleCode) || languages[0];
  const availableLanguages = isCountryPagePilotPath(pathname)
    ? languages.filter((language) => language.code === "zh" || language.code === "en")
    : (isChineseOnlyGamePath(pathname) || isBilingualEvidencePath(pathname))
      ? languages.filter((language) => isUnifiedPublicLocale(language.code))
      : languages;
  const copy = headerCopy[currentLocaleCode];
  const currentLocaleNavItems =
    initialNavItemsByLocale[currentLocaleCode] || [];
  const rawBaseNavItems = filterNavigationItems(
    currentLocaleNavItems.length > 0
      ? currentLocaleNavItems
      : fallbackNavItemsByLocale[currentLocaleCode],
    currentLocaleCode,
  );
  const unified = usesUnifiedPublicStyle(pathname);
  const unifiedCanvasLocale: CanvasLocale = resolveCanvasLocale(currentLocaleCode);
  const guideExtrasByLocale: Record<CanvasLocale, NonNullable<NavItem["children"]>> = {
    zh: [
      { name: "AI 额度重置追踪", href: "/tools/codex-reset", description: "查看 Codex 与 Antigravity 额度规则并设置倒计时。" },
      {
        name: "工具测评",
        href: "/guides/tool-review",
        description: "按真实任务、能力边界与持续成本判断订阅价值。",
      },
      {
        name: "方法论",
        href: "/guides/methodology",
        description: "了解套餐匹配、样本一致性与四种日期口径。",
      },
      {
        name: "数据来源与口径",
        href: "/data-sources",
        description: "了解价格采集来源、汇率基准与核验标准。",
      },
    ],
    "zh-tw": [
      {
        name: "工具評測",
        href: "/guides/tool-review",
        description: "依真實工作流、額度邊界與持續成本評估訂閱價值。",
      },
      {
        name: "方法論",
        href: "/guides/methodology",
        description: "了解方案對應、樣本一致性與四種日期口徑。",
      },
      {
        name: "資料來源與口徑",
        href: "/data-sources",
        description: "了解價格採集來源、匯率基準與核驗標準。",
      },
    ],
    en: [
      { name: "AI Quota Reset Tracker", href: "/tools/codex-reset", description: "Check Codex and Antigravity limits and set a timer." },
      {
        name: "Tool Review",
        href: "/guides/tool-review",
        description: "Evaluate tools by real workflows, limits, and ongoing cost.",
      },
      {
        name: "Methodology",
        href: "/guides/methodology",
        description: "How regional prices, currencies, and dates are verified.",
      },
      {
        name: "Data Sources & Methodology",
        href: "/data-sources",
        description: "How regional prices, FX rates, and verification rules work.",
      },
    ],
    ja: [
      {
        name: "ツール評価基準",
        href: "/guides/tool-review",
        description: "実際の業務フロー、上限、継続コストでサブスクを評価。",
      },
      {
        name: "調査方法",
        href: "/guides/methodology",
        description: "プラン照合、地域サンプル、4つの日付基準の仕組み。",
      },
      {
        name: "データソースと基準",
        href: "/data-sources",
        description: "価格取得元、為替レート基準、検証ルールを解説。",
      },
    ],
    ko: [
      {
        name: "도구 리뷰 기준",
        href: "/guides/tool-review",
        description: "실제 워크플로, 한도 및 지속 비용 기준으로 구독 가치 평가.",
      },
      {
        name: "조사 방법",
        href: "/guides/methodology",
        description: "요금제 매칭, 표본 일관성 및 4가지 날짜 기준 안내.",
      },
      {
        name: "데이터 출처 및 기준",
        href: "/data-sources",
        description: "가격 수집 출처, 환율 기준 및 검증 원칙 설명.",
      },
    ],
    es: [
      {
        name: "Evaluación de herramientas",
        href: "/guides/tool-review",
        description: "Evalúa suscripciones según flujo real, límites y coste continuo.",
      },
      {
        name: "Metodología",
        href: "/guides/methodology",
        description: "Cómo verificamos planes, regiones, divisas y fechas.",
      },
      {
        name: "Fuentes de datos y criterios",
        href: "/data-sources",
        description: "Fuentes oficiales, tipos de cambio y reglas de validación.",
      },
    ],
  };
  const discoveryLabelsByLocale: Record<CanvasLocale, { countries: string; history: string; games: string }> = {
    zh: { countries: "国家价格", history: "价格历史", games: "游戏比价" },
    "zh-tw": { countries: "國家價格", history: "價格歷史", games: "遊戲比價" },
    en: { countries: "Countries", history: "Price history", games: "Games" },
    ja: { countries: "国別価格", history: "価格履歴", games: "ゲーム価格" },
    ko: { countries: "국가별 가격", history: "가격 기록", games: "게임 가격" },
    es: { countries: "Países", history: "Historial", games: "Juegos" },
  };
  // Preserve the frozen Plus experiment's existing navigation; on unified public routes,
  // keep core header entries and nest data-sources under guides.
  const baseNavItems = isUnifiedPublicLocale(currentLocaleCode) && unified
    ? rawBaseNavItems
        .filter((item) => {
          const clean = stripSiteLocale(item.href).replace(/\/+$/, "") || "/";
          return clean !== "/" && clean !== "/data-sources";
        })
        .map((item) => {
          const clean = stripSiteLocale(item.href);
          if (clean !== "/guides") return item;
          const requiredGuideChildren = guideExtrasByLocale[unifiedCanvasLocale];
          const existingChildren = item.children && item.children.length > 0
            ? item.children
            : (fallbackNavItemsByLocale[currentLocaleCode].find((f) => f.href === "/guides")?.children ?? []);
          const mergedChildren = [...existingChildren];
          for (const extra of requiredGuideChildren) {
            if (!mergedChildren.some((c) => stripSiteLocale(c.href) === extra.href)) {
              mergedChildren.push(extra);
            }
          }
          return {
            ...item,
            match: [...new Set([...(item.match ?? ["/guides", "/articles"]), "/data-sources"])],
            children: mergedChildren,
          };
        })
    : rawBaseNavItems;
  const discoveryLabels = discoveryLabelsByLocale[unifiedCanvasLocale];
  const discoveryItems: NavItem[] = isUnifiedPublicLocale(currentLocaleCode) && unified ? [
      { href: "/countries", name: discoveryLabels.countries, match: ["/countries"] },
      { href: "/price-history", name: discoveryLabels.history, match: ["/price-history"] },
      ...(currentLocaleCode === "zh" || currentLocaleCode === "en"
        ? [{ href: "/ip-check", name: currentLocaleCode === "zh" ? "IP 检测" : "IP Check", match: ["/ip-check"] }]
        : []),
    ].filter(item => !baseNavItems.some(existing => stripSiteLocale(existing.href) === item.href)) : [];
  const gamePath = "/games";
  const gameEntry: NavItem[] = showGameNavigation && isUnifiedPublicLocale(currentLocaleCode) && unified
    && !baseNavItems.some(item => !item.external && normalizePath(stripSiteLocale(item.href)) === gamePath)
    ? [{ name: discoveryLabels.games, href: gamePath, match: ["/games"] }] : [];
  const guidesIndex = baseNavItems.findIndex(item => stripSiteLocale(item.href) === "/guides");
  const insertIndex = isUnifiedPublicLocale(currentLocaleCode) && unified && guidesIndex >= 0 ? guidesIndex : 2;
  const navItems = [...baseNavItems.slice(0, insertIndex), ...gameEntry, ...discoveryItems, ...baseNavItems.slice(insertIndex)];

  const activeItemName = navItems.find((item) => isNavItemActive(item, pathname))?.name || "";

  useEffect(() => {
    function handlePointerOutside(event: Event) {
      const target = event.target;

      if (
        target instanceof Node &&
        navDropdownRef.current &&
        !navDropdownRef.current.contains(target)
      ) {
        setDesktopDropdown(null);
      }

      if (
        target instanceof Node &&
        languageMenuRef.current &&
        !languageMenuRef.current.contains(target)
      ) {
        setLanguageMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDesktopDropdown(null);
        setLanguageMenuOpen(false);
        setMobileOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerOutside, true);
    document.addEventListener("click", handlePointerOutside, true);
    document.addEventListener("focusin", handlePointerOutside, true);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerOutside, true);
      document.removeEventListener("click", handlePointerOutside, true);
      document.removeEventListener("focusin", handlePointerOutside, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);

  if (unified) {
    return (
      <PublicHeader
        items={navItems}
        active={activeItemName}
        pathname={pathname}
        languages={availableLanguages}
        locale={unifiedCanvasLocale}
        guideTranslation={guideTranslation}
      />
    );
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-200/80 bg-white/85 shadow-sm shadow-zinc-950/[0.03] backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-6">
        <Link
          href={`/${currentLocaleCode}/`}
          className="group inline-flex items-center gap-2 rounded-full pr-3 text-zinc-950 transition duration-200 ease-out hover:text-lime-700 dark:text-white dark:hover:text-lime-300"
          aria-label={copy.homeLinkLabel}
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-2xl bg-zinc-950 text-sm font-black text-white shadow-sm shadow-zinc-950/20 transition duration-200 ease-out group-hover:scale-[1.03] dark:bg-white dark:text-zinc-950">
            G
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-lime-500 dark:border-zinc-950" />
          </span>
          <span className="text-xl font-black tracking-tight">GeoSub</span>
        </Link>

        <nav
          ref={navDropdownRef}
          className="hidden items-center gap-1 rounded-xl bg-zinc-100/70 p-1 text-sm font-semibold text-zinc-500 dark:bg-zinc-900/80 dark:text-zinc-400 md:flex"
          aria-label={copy.primaryNavigationLabel}
        >
          {navItems.map((item) => {
            const active = isNavItemActive(item, pathname);
            const href = item.external
              ? item.href
              : withSiteLocale(item.href, currentLocaleCode);
            const hasChildren = Boolean(item.children?.length);
            const dropdownOpen = desktopDropdown === item.name;

            return (
              <div key={item.name} className="relative">
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDesktopDropdown((value) =>
                        value === item.name ? null : item.name,
                      )
                    }
                    className={[
                      "group relative inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 transition-all duration-200 ease-out",
                      active
                        ? "bg-white text-zinc-950 shadow-sm shadow-zinc-900/5 dark:bg-zinc-800 dark:text-white"
                        : "hover:bg-lime-50 hover:text-zinc-950 dark:hover:bg-lime-500/10 dark:hover:text-white",
                    ].join(" ")}
                    aria-haspopup="menu"
                    aria-expanded={dropdownOpen}
                  >
                    <span>{item.name}</span>
                    <ChevronIcon open={dropdownOpen} />
                    <span
                      className={[
                        "absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-lime-500 transition-all duration-200 ease-out",
                        active ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0",
                      ].join(" ")}
                    />
                  </button>
                ) : (
                  <Link
                    href={href}
                    onClick={() => setDesktopDropdown(null)}
                    className={[
                      "group relative inline-flex h-9 items-center rounded-lg px-3.5 transition-all duration-200 ease-out",
                      active
                        ? "bg-white text-zinc-950 shadow-sm shadow-zinc-900/5 dark:bg-zinc-800 dark:text-white"
                        : "hover:bg-lime-50 hover:text-zinc-950 dark:hover:bg-lime-500/10 dark:hover:text-white",
                    ].join(" ")}
                  >
                    {item.name}
                    <span
                      className={[
                        "absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-lime-500 transition-all duration-200 ease-out",
                        active ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0",
                      ].join(" ")}
                    />
                  </Link>
                )}

                {hasChildren && dropdownOpen ? (
                  <div className="absolute left-1/2 top-12 w-[360px] -translate-x-1/2 overflow-hidden rounded-xl border border-zinc-200 bg-white p-2 shadow-2xl shadow-zinc-950/10 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-black/40">
                    <div className="px-3 pb-2 pt-2">
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-400">
                        {item.name}
                      </p>
                    </div>
                    <div className="space-y-1">
                      {item.children?.map((child) => (
                        <Link
                          key={child.href}
                          href={
                            child.external
                              ? child.href
                              : withSiteLocale(child.href, currentLocaleCode)
                          }
                          onClick={() => setDesktopDropdown(null)}
                          className="block rounded-lg px-3 py-3 transition duration-200 ease-out hover:bg-lime-50 dark:hover:bg-lime-500/10"
                        >
                          <p className="text-sm font-bold text-zinc-950 dark:text-white">
                            {child.name}
                          </p>
                          {child.description ? (
                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                              {child.description}
                            </p>
                          ) : null}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <GlobalSearch locale={currentLocaleCode} />

          <div ref={languageMenuRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setLanguageMenuOpen((open) => !open)}
              className={[
                "flex h-10 cursor-pointer list-none items-center gap-2 rounded-lg border px-3.5 text-sm font-bold shadow-sm transition-all duration-200 ease-out outline-none",
                "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800",
                "focus-visible:ring-4 focus-visible:ring-lime-500/15",
                languageMenuOpen
                  ? "border-lime-400 bg-white text-zinc-950 ring-4 ring-lime-500/10 dark:border-lime-500/40 dark:bg-zinc-900 dark:text-white"
                  : "",
              ].join(" ")}
              aria-haspopup="menu"
              aria-expanded={languageMenuOpen}
            >
              <span className="inline-flex h-5 min-w-7 items-center justify-center rounded-full bg-zinc-100 px-1.5 text-[10px] font-black text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {currentLocale.short}
              </span>
              <span>{currentLocale.name}</span>
              <span
                className={[
                  "transition-transform duration-200 ease-out",
                  languageMenuOpen ? "rotate-180" : "",
                ].join(" ")}
              >
                <ChevronIcon />
              </span>
            </button>

            <div
              className={[
                "absolute end-0 top-[46px] z-[70] grid w-48 overflow-hidden rounded-lg shadow-xl shadow-zinc-900/10 transition-[grid-template-rows,opacity,transform] duration-200 ease-out dark:shadow-black/30",
                languageMenuOpen
                  ? "pointer-events-auto grid-rows-[1fr] translate-y-0 opacity-100"
                  : "pointer-events-none grid-rows-[0fr] translate-y-1 opacity-0",
              ].join(" ")}
              role="menu"
            >
              <div className="min-h-0 overflow-hidden rounded-lg border border-zinc-200 bg-white p-1.5 dark:border-zinc-800 dark:bg-zinc-900">
                {availableLanguages.map((language) => {
                  const active = language.code === currentLocaleCode;

                  return (
                    <Link
                      key={language.code}
                      href={getLanguageSwitchHref(pathname, language.code, guideTranslation)}
                      rel={isSeoIndexableLocale(language.code) ? undefined : "nofollow"}
                      onClick={() => setLanguageMenuOpen(false)}
                      className={[
                              "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-start text-sm transition-colors duration-200 ease-out",
                        active
                          ? "bg-lime-50 text-lime-700 dark:bg-lime-500/10 dark:text-lime-300"
                          : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
                      ].join(" ")}
                    >
                      <span className="flex items-center gap-2">
                        <span className="inline-flex h-5 min-w-7 items-center justify-center rounded-full bg-zinc-100 px-1.5 text-[10px] font-black text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300">
                          {language.short}
                        </span>
                        <span className="font-semibold">{language.name}</span>
                      </span>
                      {active ? (
                        <span className="h-2 w-2 rounded-full bg-lime-500" />
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            className={[
              "inline-flex h-10 w-10 items-center justify-center rounded-xl border text-zinc-700 shadow-sm transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime-500/15 dark:text-zinc-300 dark:focus-visible:ring-offset-zinc-950 md:hidden",
              mobileOpen
                ? "border-lime-300 bg-lime-50 text-lime-700 ring-4 ring-lime-500/10 dark:border-lime-500/40 dark:bg-lime-500/10 dark:text-lime-300"
                : "border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 active:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white dark:active:bg-zinc-700",
            ].join(" ")}
            aria-label={mobileOpen ? copy.closeMenuLabel : copy.openMenuLabel}
            aria-expanded={mobileOpen}
          >
            <MenuIcon open={mobileOpen} />
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-zinc-200 bg-white px-5 py-4 shadow-xl shadow-zinc-950/5 dark:border-zinc-800 dark:bg-zinc-950 md:hidden">
          <div className="mb-3 text-xs font-bold text-zinc-400">
            {copy.currentSectionLabel} {activeItemName || copy.home}
          </div>

          <div className="space-y-1">
            {navItems.map((item) => {
              const active = isNavItemActive(item, pathname);

              return (
                <div key={item.name}>
                  <Link
                    href={
                      item.external
                        ? item.href
                        : withSiteLocale(item.href, currentLocaleCode)
                    }
                    onClick={() => setMobileOpen(false)}
                    className={[
                      "flex items-center justify-between rounded-lg px-4 py-3 text-sm font-bold transition-all duration-200 ease-out",
                      active
                        ? "bg-lime-50 text-lime-700 dark:bg-lime-500/10 dark:text-lime-300"
                        : "text-zinc-700 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-900",
                    ].join(" ")}
                  >
                    <span>{item.name}</span>
                    {active ? <span className="h-2 w-2 rounded-full bg-lime-500" /> : null}
                  </Link>

                  {item.children?.length && active ? (
                    <div className="ml-4 mt-1 space-y-1 border-l border-zinc-200 pl-3 dark:border-zinc-800">
                      {item.children.map((child) => (
                        <Link
                          key={child.href}
                          href={
                            child.external
                              ? child.href
                              : withSiteLocale(child.href, currentLocaleCode)
                          }
                          onClick={() => setMobileOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-semibold text-zinc-500 transition duration-200 ease-out hover:bg-lime-50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-lime-500/10 dark:hover:text-white"
                        >
                          {child.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            {availableLanguages.map((language) => {
              const active = language.code === currentLocaleCode;

              return (
                <Link
                  key={language.code}
                  href={getLanguageSwitchHref(pathname, language.code, guideTranslation)}
                  rel={isSeoIndexableLocale(language.code) ? undefined : "nofollow"}
                  className={[
                    "rounded-lg px-3 py-2 text-center text-sm font-bold transition-all duration-200 ease-out",
                    active
                      ? "bg-lime-50 text-lime-700 ring-1 ring-lime-200 dark:bg-lime-500/10 dark:text-lime-300 dark:ring-lime-500/30"
                      : "bg-zinc-50 text-zinc-500 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800",
                  ].join(" ")}
                >
                  {language.short}
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}
    </header>
  );
}
