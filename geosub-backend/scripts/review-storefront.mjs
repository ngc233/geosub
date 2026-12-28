// Apple storefront formats observed on Kimi's replacement listing. A bare $
// only identifies a currency together with a verified storefront. AR and KE
// actually list USD, not the country's default currency.
const commaDecimal = [".", ","];
const spacedThousands = [" ", ","];
const whole = [",", ""];
const wholeDots = [".", ""];
const markets = {
  US: ["USD", "$#"], CA: ["CAD", "$#"], MX: ["MXN", "$#"], BR: ["BRL", "R$#", commaDecimal],
  AR: ["USD", "USD#"], CL: ["CLP", "$#", wholeDots], CO: ["COP", "$#", commaDecimal],
  GB: ["GBP", "£#"], DE: ["EUR", "#€", commaDecimal], FR: ["EUR", "#€", commaDecimal],
  ES: ["EUR", "#€", commaDecimal], IT: ["EUR", "#€", commaDecimal], NL: ["EUR", "€#", commaDecimal],
  SE: ["SEK", "#kr", spacedThousands], NO: ["NOK", "#kr", commaDecimal], DK: ["DKK", "#kr", commaDecimal],
  CH: ["CHF", "CHF#"], PL: ["PLN", "#zł", spacedThousands], TR: ["TRY", "₺#", commaDecimal],
  JP: ["JPY", "¥#", whole], KR: ["KRW", "₩#", whole], TW: ["TWD", "NT$#"], SG: ["SGD", "S$#"],
  MY: ["MYR", "RM#"], TH: ["THB", "฿#"], ID: ["IDR", "Rp#"], PH: ["PHP", "₱#"],
  VN: ["VND", "#đ", wholeDots], IN: ["INR", "₹#", whole], PK: ["PKR", "Rs#"],
  AU: ["AUD", "$#"], NZ: ["NZD", "$#"], AE: ["AED", "AED#"], SA: ["SAR", "SAR#"],
  IL: ["ILS", "₪#"], ZA: ["ZAR", "R#"], EG: ["EGP", "EGP#"], NG: ["NGN", "₦#"], KE: ["USD", "USD#"],
};

export function isReviewStorePrice(countryCode, itemPriceText, parsedCurrency, parsedAmount) {
  if (typeof countryCode !== "string" || !Object.hasOwn(markets, countryCode) ||
      typeof itemPriceText !== "string" || itemPriceText.length > 64 ||
      !Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > Number.MAX_SAFE_INTEGER / 100) return false;
  const [currency, pattern, [group, decimal] = [",", "."]] = markets[countryCode];
  const [prefix, suffix] = pattern.split("#");
  const text = itemPriceText.replace(/[\u00a0\u202f]/g, " ").replace("￦", "₩").trim();
  if (currency !== parsedCurrency || !text.startsWith(prefix) || !text.endsWith(suffix)) return false;
  const value = text.slice(prefix.length, text.length - suffix.length).trim();
  if (countryCode === "ID") {
    const match = /^([1-9]\d{0,2})(?:,(\d{1,3}))? ?(ribu|juta)$/.exec(value);
    if (!match) return false;
    const [, units, fraction = "", magnitude] = match;
    return Number(units + fraction.padEnd(magnitude === "ribu" ? 3 : 6, "0")) === parsedAmount;
  }

  // Round-trip the shared parser's result; stripping unknown characters
  // would turn "19 29", "19% OFF" or a different currency into a price.
  const fixed = parsedAmount.toFixed(2);
  if (Number(fixed) !== parsedAmount) return false;
  const [units, cents] = fixed.split(".");
  const grouped = units.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const fraction = decimal && value.endsWith(decimal + cents) ? decimal + cents : "";
  if (!fraction && cents !== "00") return false;
  return value === units + fraction || value === grouped + fraction;
}

export function assertReviewCatalog(catalog) {
  const { plans: legacy, review_web: web, review_storefront: scope } = catalog ?? {};
  if (!Array.isArray(legacy) || !legacy.length || web?.review_only !== true || !Array.isArray(web.plans) ||
      !Array.isArray(scope?.plans) || !Array.isArray(scope.country_codes) || !scope.country_codes.length ||
      new Set(scope.country_codes).size !== scope.country_codes.length ||
      !scope.country_codes.every(code => typeof code === "string" && Object.hasOwn(markets, code))) {
    throw new Error("Invalid review catalog or storefront scope.");
  }

  // Only these eight title/period pairs were observed. Exact matching is
  // intentional: a new title, including Go, needs its own Apple evidence.
  const expected = new Map();
  for (const title of ["Plus", "Pro", "Max", "Ultra"]) {
    const slug = "ios-" + title.toLowerCase();
    expected.set(slug, [title, "unknown"]);
    expected.set(slug + "-yearly", [title + " Annual Plan", "yearly"]);
  }
  const reserved = new Set();
  for (const plan of [...legacy, ...web.plans]) {
    if (typeof plan?.slug !== "string" || (plan.aliases !== undefined && !Array.isArray(plan.aliases))) {
      throw new Error("Malformed plan in review catalog.");
    }
    for (const text of [plan.slug, plan.name, ...(plan.aliases ?? [])]) {
      if (typeof text !== "string" || !text.trim()) throw new Error("Empty name or alias in review catalog.");
      reserved.add(text.trim().toLowerCase());
    }
  }
  for (const plan of scope.plans) {
    const pair = expected.get(plan?.slug);
    if (!pair || plan.review_only !== true || plan.billing_cycle !== pair[1] ||
        !Array.isArray(plan.aliases) || plan.aliases.length !== 1 || plan.aliases[0] !== pair[0] ||
        reserved.has(plan.slug) || reserved.has(pair[0].toLowerCase())) {
      throw new Error("Invalid or conflicting replacement plan in review catalog.");
    }
    expected.delete(plan.slug);
  }
  if (expected.size) throw new Error("Incomplete storefront review catalog.");
}
