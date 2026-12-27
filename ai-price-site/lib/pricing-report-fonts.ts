import type { SiteLocale } from "./site-locale";

// latin-ext WOFF files are Unicode subsets, not supersets of Latin. The existing
// full Noto Sans Arabic font also includes Latin letters, accents and Turkish
// glyphs; reuse it to keep prices and multilingual labels in one complete font.
const localeFontFiles: Record<SiteLocale, { regular: string; bold: string }> = {
  zh: { regular: "assets/fonts/GeoSubReportSC-Regular.ttf", bold: "assets/fonts/GeoSubReportSC-Bold.ttf" },
  "zh-tw": { regular: "assets/fonts/GeoSubReportSC-Regular.ttf", bold: "assets/fonts/GeoSubReportSC-Bold.ttf" },
  ja: { regular: "assets/fonts/GeoSubReportSC-Regular.ttf", bold: "assets/fonts/GeoSubReportSC-Bold.ttf" },
  ko: { regular: "assets/fonts/GeoSubReportKR-Regular.ttf", bold: "assets/fonts/GeoSubReportKR-Bold.ttf" },
  ar: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
  en: { regular: "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff", bold: "@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff" },
  es: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
  tr: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
  fr: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
  it: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
  de: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
  pt: { regular: "assets/fonts/GeoSubReportArabic-Regular.ttf", bold: "assets/fonts/GeoSubReportArabic-Bold.ttf" },
};


export function getPricingReportFontFiles(locale: SiteLocale) {
  return localeFontFiles[locale];
}
