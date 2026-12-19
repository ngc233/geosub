import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateIntentSimilarity,
  getPlanIntentSimilarityText,
  getPlanSearchIntentCopy,
} from "./plan-search-intent.ts";
import {
  getPlanEditorialIndexingStatus,
  getProductEditorialCatalog,
  getProductEditorialContent,
} from "./product-editorial-content.ts";

test("current Chinese and English plans publish distinct search-intent copy", () => {
  for (const locale of ["zh", "en"] as const) {
    const entries = getProductEditorialCatalog(locale).filter(
      ({ productSlug, planSlug }) =>
        getPlanEditorialIndexingStatus(productSlug, planSlug) === "current",
    );
    const descriptions = new Set<string>();
    const questions = new Set<string>();

    for (const entry of entries) {
      const displayName = `${entry.productSlug} ${entry.planSlug}`;
      const copy = getPlanSearchIntentCopy({
        locale,
        displayName,
        productName: entry.productSlug,
        regionCount: 24,
        lowestCountry: locale === "zh" ? "日本" : "Japan",
        lowestPrice: "$19.99",
        content: entry.content,
      });

      assert.ok(copy, `${locale}/${entry.productSlug}/${entry.planSlug}`);
      assert.ok(copy.description.length >= 70);
      assert.ok(copy.description.length <= 160);
      if (locale === "zh") {
        assert.match(copy.description, /价格：/);
        assert.ok(
          copy.description.includes(
            entry.content.plan.difference
              .replace(/[。.!?！？]+$/u, "")
              .split(/[。.!?！？]/u, 1)[0]
              .slice(0, 24),
          ),
        );
      } else {
        assert.ok(copy.description.startsWith(`${displayName} starts at $19.99`));
        assert.match(copy.description, /\. Compare 24 reviewed App Store regions\.$/);
        assert.doesNotMatch(copy.description, /…|\.\.\./);
      }
      assert.ok(copy.faqs[1].a.includes(entry.content.plan.difference.trim()));
      assert.match(copy.description, /\$19\.99/);
      assert.ok(copy.description.includes(locale === "zh" ? "日本" : "Japan"));
      assert.equal(copy.faqs.length, 2);
      assert.ok(copy.faqs.every((faq) => faq.a.length >= 30));
      assert.ok(!descriptions.has(copy.description), displayName);
      descriptions.add(copy.description);

      for (const faq of copy.faqs) {
        assert.ok(!questions.has(faq.q), faq.q);
        questions.add(faq.q);
      }
    }
  }
});

test("English summaries keep complete sentences, decimal values and billing scope", () => {
  const content = getProductEditorialCatalog("en")[0].content;
  const copy = (difference: string, displayName = "Example Pro") => getPlanSearchIntentCopy({
    locale: "en", canonicalPath: "/en/ai-pricing/example/pro", productName: "Example",
    displayName, lowestPrice: "$9.99", lowestCountry: "Japan", regionCount: 12,
    priceScope: "App Store renewal prices", billing: "yearly",
    content: { ...content, plan: { ...content.plan, difference } },
  })!;
  const lead = "Example Pro App Store renewal prices start at $9.99 per year in Japan.";
  const context = "Compare 12 reviewed App Store regions.";
  assert.equal(copy("It offers 2.5 GB. A second sentence.").description,
    `${lead} It offers 2.5 GB. ${context}`);
  const long = "The plan includes " + "additional storage and ".repeat(5) + "support.";
  assert.equal(copy(long).description, `${lead} ${context}`);
  assert.equal(copy(long).faqs[1].a, long);
  assert.equal(copy(long, "Long ".repeat(40)).description, context);
});

test("SEO-01 keeps the original English description on exact protected routes", () => {
  const entry = getProductEditorialCatalog("en")
    .find(({ productSlug, planSlug }) => productSlug === "chatgpt" && planSlug === "plus")!;
  const describe = (canonicalPath: string) => getPlanSearchIntentCopy({
    locale: "en", canonicalPath, productName: "ChatGPT", displayName: "ChatGPT Plus",
    regionCount: 24, lowestCountry: "Japan", lowestPrice: "$19.99", content: entry.content,
  })!.description;
  const path = "/en/ai-pricing/chatgpt/plus";
  const existing = "ChatGPT Plus starts at $19.99 per month in Japan. Higher message, upload, memory and context limits than Go, with… Compare 24 reviewed App Store regions.";
  assert.equal(describe(path), existing);
  assert.equal(describe(path + "/?currency=EUR"), existing);
  assert.doesNotMatch(describe(path + "-other"), /…/);
});

test("one-time purchases describe the price scope without monthly or affordability claims", () => {
  for (const locale of ["zh", "en"] as const) {
    const input = {
      locale,
      displayName: "Shadowrocket",
      productName: "Shadowrocket",
      content: getProductEditorialContent(locale, "shadowrocket", "shadowrocket-one-time"),
      billing: "one_time" as const,
    };
    const priced = getPlanSearchIntentCopy({
      ...input,
      regionCount: 3,
      lowestCountry: locale === "zh" ? "日本" : "Japan",
      lowestPrice: "$5.00",
    });
    const unpriced = getPlanSearchIntentCopy({ ...input, regionCount: 0 });
    assert.ok(priced && unpriced);
    assert.match(priced.description, /\$5\.00/);
    assert.match(priced.description, /日本|Japan/);
    assert.doesNotMatch(unpriced.description, /\$|undefined|0 个|0 reviewed/);
    for (const copy of [priced, unpriced]) {
      assert.ok(copy.description.length <= 160);
      assert.match(copy.description, /一次性购买|one-time/i);
      assert.match(copy.faqs[1].a, /客户端|app/);
      assert.doesNotMatch(JSON.stringify(copy), /购买力|按月|月费|其他套餐|other .*plans|per month|subscription/i);
    }
  }
});

test("no two current plans reuse near-identical decision content", () => {
  for (const locale of ["zh", "en"] as const) {
    const entries = getProductEditorialCatalog(locale).filter(
      ({ productSlug, planSlug }) =>
        getPlanEditorialIndexingStatus(productSlug, planSlug) === "current",
    );

    for (let left = 0; left < entries.length; left += 1) {
      for (let right = left + 1; right < entries.length; right += 1) {
        const similarity = calculateIntentSimilarity(
          getPlanIntentSimilarityText(entries[left].content),
          getPlanIntentSimilarityText(entries[right].content),
        );

        assert.ok(
          similarity < 0.72,
          `${locale}/${entries[left].productSlug}/${entries[left].planSlug} and ${entries[right].productSlug}/${entries[right].planSlug} are ${(similarity * 100).toFixed(1)}% similar`,
        );
      }
    }
  }
});
