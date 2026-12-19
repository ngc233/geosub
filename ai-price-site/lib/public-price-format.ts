import { getBillingCycleLabel } from "./billing-cycle-label.ts";

/** Shared display-price policy for the rebuilt public pages. Currency selection
 * still shows ISO codes; this formatter changes presentation, never conversion. */
const symbols: Readonly<Record<string, string>> = {
  CNY: "¥", USD: "$", JPY: "JP¥", HKD: "HK$", TWD: "NT$", EUR: "€", GBP: "£", KRW: "₩",
};
// Prices in a matrix share the same locale/precision. Reuse the formatter
// across cells and animation frames; bound memory for nonstandard callers.
const numberFormats = new Map<string, Intl.NumberFormat>();
export function formatPublicPrice(value: number, currency: string, locale = "zh-CN", fractionDigits = 2) {
  if (!Number.isFinite(value)) return "";
  const code = currency.trim().toUpperCase();
  const key = JSON.stringify([locale, fractionDigits]);
  let number = numberFormats.get(key);
  if (!number) {
    number = new Intl.NumberFormat(locale, {
      minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits,
    });
    if (numberFormats.size >= 32) numberFormats.delete(numberFormats.keys().next().value!);
    numberFormats.set(key, number);
  }
  const amount = number.format(value);
  return code in symbols ? `${symbols[code]}${amount}` : `${code} ${amount}`;
}
const billingByIntlLocale: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "zh-CN": { monthly: "月", yearly: "年", weekly: "周", one_time: getBillingCycleLabel("one_time", "zh") },
  "zh-TW": { monthly: "月", yearly: "年", weekly: "週", one_time: getBillingCycleLabel("one_time", "zh-tw") },
  "en-US": { monthly: "mo", yearly: "yr", weekly: "wk", one_time: getBillingCycleLabel("one_time", "en") },
  "ja-JP": { monthly: "月", yearly: "年", weekly: "週", one_time: getBillingCycleLabel("one_time", "ja") },
  "ko-KR": { monthly: "월", yearly: "년", weekly: "주", one_time: getBillingCycleLabel("one_time", "ko") },
  "es-ES": { monthly: "mes", yearly: "año", weekly: "sem", one_time: getBillingCycleLabel("one_time", "es") },
};
// A purchase is identified in the header. It has no recurring price denominator.
export function publicBillingLabel(cycle: string, locale = "zh-CN", usage: "label" | "price" | "metadata" = "label") {
  const normalized = cycle.toLowerCase();
  const labels = billingByIntlLocale[locale] ?? billingByIntlLocale["zh-CN"];
  if (normalized === "one_time") return usage === "price" ? "" : labels.one_time;
  const unit = labels[normalized] ?? cycle;
  return usage === "metadata" ? (locale.startsWith("zh") ? "每" : "/") + unit : unit;
}
