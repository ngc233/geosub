import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const componentsDir = dirname(fileURLToPath(import.meta.url));

function readComponent(fileName: string) {
  return readFileSync(resolve(componentsDir, fileName), "utf8");
}

function readSharePriceModalSource() {
  return [
    "SharePriceModal.tsx",
    "SharePriceCopy.ts",
    "share-price-card.ts",
    "draw-price-card.ts",
  ]
    .map(readComponent)
    .join("\n");
}

test("language and currency dropdowns close on outside interaction and Escape", () => {
  const header = readComponent("Header.tsx");
  const pricingPlatform = readComponent("PricingPlatformView.tsx");

  assert.match(header, /document\.addEventListener\("pointerdown"/);
  assert.match(header, /document\.addEventListener\("focusin"/);
  assert.match(header, /event\.key === "Escape"/);
  assert.match(header, /setLanguageMenuOpen\(false\)/);
  assert.match(header, /setMobileOpen\(false\)/);
  assert.match(pricingPlatform, /document\.addEventListener\("pointerdown"/);
  assert.match(pricingPlatform, /event\.key === "Escape"/);
  assert.match(pricingPlatform, /setOpen\(false\)/);
});

test("currency selector avoids repeating symbol, name and code", () => {
  const pricingPlatformView = readComponent("PricingPlatformView.tsx");
  const currencySelectSource = pricingPlatformView.slice(
    pricingPlatformView.indexOf("function CurrencySelect"),
    pricingPlatformView.indexOf("function PricingLead"),
  );

  assert.doesNotMatch(currencySelectSource, /getCurrencySymbol\(/);
  assert.match(currencySelectSource, /getCurrencyName\(activeItem, locale\)/);
  assert.match(currencySelectSource, /\{activeItem\}/);
});

test("currency selector stays viewport-bound on mobile and anchored on desktop", () => {
  const pricingPlatformView = readComponent("PricingPlatformView.tsx");
  const currencySelectSource = pricingPlatformView.slice(
    pricingPlatformView.indexOf("function CurrencySelect"),
    pricingPlatformView.indexOf("function PricingLead"),
  );

  assert.match(currencySelectSource, /fixed inset-x-4 bottom-4/);
  assert.match(currencySelectSource, /max-h-\[min\(65dvh,32rem\)\]/);
  assert.match(currencySelectSource, /overflow-y-auto overscroll-contain/);
  assert.match(currencySelectSource, /createPortal\(/);
  assert.match(currencySelectSource, /document\.body/);
  assert.match(currencySelectSource, /sm:hidden/);
  assert.match(currencySelectSource, /absolute start-0 top-11/);
  assert.match(currencySelectSource, /max-h-\[360px\] w-\[500px\]/);
  assert.match(currencySelectSource, /sm:block/);
});

test("mobile product switcher closes outside and uses current dropdown radius", () => {
  const source = readComponent("MobileProductSwitcher.tsx");

  assert.match(source, /useRef/);
  assert.match(source, /document\.addEventListener\("pointerdown"/);
  assert.match(source, /document\.addEventListener\("focusin"/);
  assert.match(source, /event\.key === "Escape"/);
  assert.match(source, /role="menu"/);
  assert.match(source, /role="menuitem"/);
  assert.match(source, /max-h-\[min\(65dvh,32rem\)\]/);
  assert.match(source, /overflow-y-auto/);
  assert.match(source, /overscroll-contain/);
  assert.match(source, /\{open \? <div/);
  assert.doesNotMatch(source, /rounded-3xl/);
  assert.doesNotMatch(source, /rounded-2xl/);
  assert.doesNotMatch(source, /rounded-xl/);
  assert.match(source, /rounded-lg border border-zinc-200 bg-white/);
});

test("a product with no published prices never borrows the first product's identity", () => {
  const source = readComponent("MobileProductSwitcher.tsx");
  assert.match(source, /products\.find\(\(product\) => product\.slug === selectedSlug\)/);
  assert.doesNotMatch(source, /products\[0\]/);
  assert.match(source, /currentProduct\?\.name \?\? copy\.products/);
});

test("plan tabs use compact labels at every viewport width", () => {
  const planTabs = readComponent("PlanTabs.tsx");
  const segmentedControl = readComponent("ui/SegmentedControl.tsx");

  assert.doesNotMatch(planTabs, /shortLabel:/);
  assert.match(planTabs, /getPlanTabLabel/);
  assert.match(planTabs, /productName/);
  assert.doesNotMatch(planTabs, /ChatGPT\|Claude\|Gemini/);
  assert.match(planTabs, /size="sm"/);
  assert.match(planTabs, /overflow-x-auto/);
  assert.match(planTabs, /className="min-w-max"/);
  assert.match(segmentedControl, /sm:hidden/);
  assert.match(segmentedControl, /hidden truncate sm:inline/);
  assert.match(segmentedControl, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(segmentedControl, /relative inline-grid rounded-lg/);
  assert.match(segmentedControl, /const thumbRadius = "rounded-md"/);
  assert.doesNotMatch(segmentedControl, /rounded-xl/);
});

test("expandable region rows keep crawlable content behind a native disclosure", () => {
  const source = readComponent("AppleStyleExpandableRows.tsx");
  const regionTable = readComponent("ExpandableRegionPriceTable.tsx");
  const affordability = readComponent("AffordabilityComparison.tsx");

  assert.doesNotMatch(source, /"use client"/);
  assert.doesNotMatch(source, /useState/);
  assert.match(source, /<details className="group"(?:\s|>)/);
  assert.match(source, /<summary/);
  assert.doesNotMatch(source, /\{open \?/);
  assert.match(source, /renderChildren\(\)/);
  assert.match(source, /group-open:hidden/);
  assert.match(source, /显示更多/);
  assert.match(regionTable, /function renderRegionSummaryRow|const renderRegionSummaryRow/);
  assert.match(regionTable, /renderChildren=\{\(\) => hiddenRegions\.map[\s\S]*renderRegionSummaryRow/);
  assert.match(affordability, /function AffordabilitySummaryRow/);
  assert.match(affordability, /renderChildren=\{\(\) => hiddenRows\.map[\s\S]*<AffordabilitySummaryRow/);
});

test("region table subscription conditions and tax hints use site styled tooltips", () => {
  const source = readComponent("ExpandableRegionPriceTable.tsx");

  assert.match(source, /function TaxTooltip/);
  assert.match(source, /function SubscriptionConditions/);
  assert.match(source, /assessment\.facts\.map/);
  assert.match(source, /role="tooltip"/);
  assert.match(source, /shadow-\[0_18px_50px_rgba\(15,23,42,0\.14\)\]/);
  assert.doesNotMatch(source, /title=\{region\.code\}/);
  assert.doesNotMatch(source, /title=\{countryCode\}/);
  assert.doesNotMatch(source, /title=\{\s*riskNote/);
  assert.doesNotMatch(source, /rounded-full px-1\.5 text-\[11px\] font-medium ring-1 ring-inset xl:inline-flex/);
});

test("price world map filters Antarctica from the rendered geometry", () => {
  const source = readComponent("PriceWorldMap.tsx");

  assert.match(source, /function isAntarcticaFeature/);
  assert.match(source, /id === 10/);
  assert.match(source, /name === "antarctica"/);
  assert.match(source, /features = countries\.features\.filter/);
  assert.match(source, /!isAntarcticaFeature\(featureItem\)/);
});

test("share modal keeps the generated card as the primary preview", () => {
  const source = readSharePriceModalSource();

  assert.match(source, /role="dialog"/);
  assert.match(source, /aria-modal="true"/);
  assert.match(source, /closeButtonRef\.current\?\.focus\(\)/);
  assert.match(source, /event\.key !== 'Tab'/);
  assert.match(source, /previouslyFocusedElement\.focus\(\)/);
  assert.match(source, /link\.href = png/);
  assert.match(source, /canvas\.toDataURL\("image\/png"\)/);
  assert.doesNotMatch(source, /marginBottom/);
  assert.doesNotMatch(source, /transform:\s*['"`]scale/);
  assert.doesNotMatch(source, /142\.86/);
  assert.doesNotMatch(source, /分享 \{product\.name\} 价格/);
  assert.doesNotMatch(source, />分享到</);
  assert.doesNotMatch(source, /min-w-\[86px\] rounded-xl/);
  assert.match(source, /grid grid-cols-2 gap-2/);
  assert.match(source, /data-gs-ui="icon-button"/);
  assert.match(source, /data-share-price-card/);
});

test("site chrome derives language from the client route", () => {
  const header = readComponent("Header.tsx");
  const footer = readComponent("Footer.tsx");
  const headerShell = readComponent("HeaderShell.tsx");
  const footerShell = readComponent("FooterShell.tsx");
  const documentLocaleSync = readComponent("DocumentLocaleSync.tsx");
  const localeRegistry = readFileSync(
    resolve(componentsDir, "..", "lib", "site-locale.ts"),
    "utf8",
  );

  assert.match(localeRegistry, /export const siteLocaleDefinitions/);
  assert.match(localeRegistry, /export const supportedSiteLocales/);
  assert.match(header, /usePathname\(\)/);
  assert.match(header, /initialNavItemsByLocale\[currentLocaleCode\]/);
  assert.match(header, /const headerCopy: Record</);
  assert.match(header, /currentSectionLabel: "Current section:"/);
  assert.match(header, /aria-label=\{copy\.primaryNavigationLabel\}/);
  assert.match(footer, /"use client"/);
  assert.match(footer, /usePathname\(\)/);
  assert.match(footer, /navItemsByLocale\[currentLocale\]/);
  assert.match(
    footer,
    /GeoSub compares public AI and streaming subscription prices/,
  );
  assert.match(headerShell, /getSiteNavigationByLocale\("HEADER"\)/);
  assert.match(footerShell, /getSiteNavigationByLocale\("FOOTER"\)/);
  assert.match(
    documentLocaleSync,
    /document\.documentElement\.lang = definition\.htmlLang/,
  );
  assert.match(
    documentLocaleSync,
    /document\.documentElement\.dir = definition\.direction/,
  );
});
