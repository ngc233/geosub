// Only data belonging to the requested storefront/app can be used as price evidence.
export function matchesStorefront(finalUrl, countryCode, appId) {
  if (!/^[a-z]{2}$/i.test(countryCode) || !/^\d+$/.test(appId) || !URL.canParse(finalUrl)) return false;
  const target = new URL(finalUrl);
  const appPath = new RegExp(`^/${countryCode}/(?:(?:iphone|ipad|mac|vision)/)?app/(?:[^/]+/)?id${appId}/?$`, "i");
  return target.origin === "https://apps.apple.com" && !target.username && !target.password && appPath.test(target.pathname);
}

function readAnnotation(annotation, includePeriods = false) {
  if (!Array.isArray(annotation.items)) return { invalid: true };
  if (annotation.items.length === 0) {
    return /^yes$/i.test(annotation.summary?.trim?.()) ? { invalid: true } : { items: [], confirmedNoIap: true };
  }
  const items = [];
  for (const entry of annotation.items) {
    if (entry?.$kind === "button") continue;
    const pairs = entry?.$kind === "textPair" ? [[entry.leadingText, entry.trailingText]] : entry?.textPairs;
    if (!Array.isArray(pairs) || !pairs.length) return { invalid: true };
    for (const pair of pairs) {
      if (!Array.isArray(pair) || typeof pair[0] !== "string" || !pair[0].trim()
        || typeof pair[1] !== "string" || !/\d/.test(pair[1])) return { invalid: true };
      const item = { name: pair[0].trim(), priceText: pair[1].trim() };
      if (includePeriods) {
        // A period explicitly supplied by Apple takes precedence over a
        // name-only mapping. Preserve conflicting fields for admission checks.
        item.billingCycles = [entry.billingCycle, entry.billing_cycle, entry.subscriptionPeriod]
          .filter(value => value !== undefined);
      }
      items.push(item);
    }
  }
  return items.length ? { items } : { invalid: true };
}

export function readEmbeddedPurchaseEvidence(html, countryCode, appId, expectedDeveloper) {
  let result = null;
  function visit(node) {
    if (result?.invalid || !node || typeof node !== "object") return;
    if (!expectedDeveloper && node.title === "In-App Purchases") {
      const annotation = readAnnotation(node);
      // A repeated serialization of the same page is not an additional vote.
      if (annotation.invalid || !result?.items?.length) result = annotation;
      return;
    }
    if (node.$kind === "ShelfBasedProductPage" && countryCode && appId) {
      if (!matchesStorefront(node.canonicalURL, countryCode, appId) || node.isIncomplete === true) {
        result = { invalid: true };
        return;
      }
      const info = node.shelfMapping?.information;
      if (expectedDeveloper) {
        // Require the publisher, bundle and purchase list on the same complete
        // product page. Other apps and unrelated annotations are not evidence.
        const developer = node.developerAction;
        const target = developer?.destination;
        const iaps = info?.items?.filter(item => item?.title === "In-App Purchases");
        if (result || node.isIncomplete !== false || info?.id !== "information" || info.itemCount?.type !== "all"
          || String(node.lockup?.adamId) !== appId || appId !== expectedDeveloper.app_store_id
          || node.lockup?.bundleId !== expectedDeveloper.bundle_id || developer?.title !== expectedDeveloper.seller
          || target?.$kind !== "DeveloperPageIntent" || target.id !== expectedDeveloper.developer_id
          || target.storefront !== countryCode.toLowerCase() || iaps?.length !== 1) {
          result = { invalid: true };
          return;
        }
        result = readAnnotation(iaps[0], true);
        return;
      }
      if (node.isIncomplete === false && info?.id === "information" && info.itemCount?.type === "all"
        && Array.isArray(info.items)) {
        const titles = new Set(info.items.map(item => item?.title));
        if (!result && !titles.has("In-App Purchases") && titles.has("Size") && (titles.has("Seller") || titles.has("Provider"))) {
          result = { items: [], confirmedNoIap: true };
        }
      }
    }
    for (const child of Object.values(node)) visit(child);
  }
  const scripts = html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, content] of scripts) {
    if (!content.includes("In-App Purchases") && !content.includes("shelfMapping")) continue;
    try {
      visit(JSON.parse(content.trim()));
    } catch {
      // A malformed purchase declaration cannot certify absence, even if a different script looks empty.
      if (/^\s*[[{]/.test(content) && /"title"\s*:\s*"In-App Purchases"/.test(content)) return { invalid: true };
    }
    if (result?.invalid) return result;
  }
  return result;
}

// Playwright serializes this function into the browser. Keep its dependencies local.
export function readRenderedPurchaseEvidence(doc = globalThis.document) {
  const headings = [...doc.querySelectorAll("dt")].filter(node => node.textContent.trim() === "In-App Purchases");
  if (!headings.length) return null;
  const values = [];
  for (const heading of headings) {
    const details = heading.nextElementSibling;
    if (details?.tagName !== "DD") return { invalid: true };
    const pairs = [...details.querySelectorAll(".text-pair")];
    for (const row of details.querySelectorAll("li")) {
      if (!row.querySelector(".text-pair, .button-wrapper, .spacer")) return { invalid: true };
    }
    if (!pairs.length && !/^no$/i.test(details.textContent.trim())) return { invalid: true };
    const items = [];
    for (const pair of pairs) {
      const spans = [...pair.querySelectorAll("span")].map(span => span.textContent.trim());
      if (spans.length !== 2 || !spans[0] || !/\d/.test(spans[1])) return { invalid: true };
      items.push({ name: spans[0], priceText: spans[1] });
    }
    // Responsive layouts may repeat a whole section. Use one copy.
    if (!values.length) values.push(...items);
  }
  return { items: values, confirmedNoIap: values.length === 0 };
}
