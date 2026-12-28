import assert from "node:assert/strict";
import test from "node:test";
import {
  getPlanEditorialIndexingStatus,
  getProductEditorialContent,
  getProductEditorialCoverage,
} from "./product-editorial-content.ts";
import { resolveLegacyPricingPlanSlug } from "./legacy-pricing-plan-routes.ts";
import { supportedSiteLocales } from "./site-locale.ts";

const priorityPlans = {
  shadowrocket: ["shadowrocket-one-time"],
  "apple-music": ["individual", "family", "student"],
  chatgpt: ["go", "plus", "pro-5x", "pro"],
  claude: ["pro", "max-5x", "max-20x"],
  netflix: ["basic", "standard", "premium"],
  gemini: ["plus", "pro", "ultra"],
  grok: ["super-lite", "super", "super-heavy"],
  manus: ["basic", "pro", "plus"],
  disney: ["standard-with-ads", "standard", "premium"],
  "hbo-max": ["basic-with-ads", "standard", "premium"],
  perplexity: ["pro", "max"],
  suno: ["basic", "pro", "premier-plan"],
  captions: ["basic", "max"],
  crunchyroll: ["fan", "mega-fan", "ultimate-fan"],
  deezer: ["premium", "family"],
  "kling-ai": ["standard", "pro", "premier"],
  "leonardo-ai": ["essential", "premium", "ultimate"],
  podimo: ["premium", "premium-plus"],
  poe: ["basic", "plus"],
  viki: ["standard", "plus"],
  "youtube-premium": ["lite", "individual", "family"],
  kimi: ["moderato", "allegretto", "allegro", "vivace"],
  canva: ["pro", "business"],
  notion: ["plus"],
  capcut: ["standard", "pro"],
  "adobe-lightroom": ["premium-40gb", "premium-100gb"],
  "microsoft-copilot": ["personal", "premium"],
  "character-ai": ["plus"],
  "le-chat": ["pro"],
  runwayml: ["standard", "pro", "unlimited"],
  "f1-tv": ["access", "pro"],
  soundcloud: ["go-plus"],
  "microsoft-365": ["basic", "family", "personal", "premium"],
  notability: ["plus-yearly", "pro"],
  todoist: ["pro-monthly", "pro-yearly"],
  grammarly: ["monthly", "yearly"],
  heygen: ["creator", "pro-1000", "pro-1500"],
  "pollo-ai": ["lite", "pro", "weekly-premium"],
  "invideo-ai": ["generative", "max", "plus"],
  anghami: ["family", "plus"],
  mubi: ["monthly"],
  dramabox: ["membership"],
  boomplay: ["premium"],
  goodshort: ["weekly-vip"],
  reelshort: ["subscription"],
  "1password": ["individual-monthly", "family-yearly", "individual-yearly", "family-monthly"],
  goodnotes: ["essential-yearly", "pro-yearly", "ai-pass"],
  strava: ["subscription", "family-yearly"],
  vsco: ["plus-monthly", "plus-yearly", "pro-yearly", "pro-monthly"],
  dropbox: ["plus-monthly", "plus-yearly", "professional-monthly", "family-monthly"],
  duolingo: ["super"],
  dreamina: ["basic", "standard", "advanced"],
  elevenlabs: ["creator", "creator-yearly"],
  udio: ["standard", "pro", "standard-yearly", "pro-yearly"],
  "github-copilot": ["pro", "pro-plus", "max"],
  gamma: ["plus", "plus-yearly"],
  pika: ["standard", "pro", "pro-yearly"],
  "luma-dream-machine": ["lite", "plus", "unlimited"],
  ideogram: ["basic", "plus", "pro", "basic-yearly", "plus-yearly", "pro-yearly"],
  opusclip: ["starter", "pro", "pro-yearly"],
  "otter-ai": ["pro", "pro-yearly", "business", "business-yearly"],
  "adobe-firefly": ["mobile", "mobile-yearly"],
  "wispr-flow": ["pro", "pro-yearly"],
  lovable: ["pro", "business"],
  quillbot: ["premium", "premium-yearly"],
  monica: ["pro", "pro-plus", "unlimited", "pro-yearly", "pro-plus-yearly", "unlimited-yearly"],
  "you-com": ["pro", "pro-yearly"],
  plaud: ["pro", "pro-yearly", "unlimited-yearly"],
  speechify: ["premium-yearly"],
  viggle: ["pro", "live", "live-max", "live-max-yearly"],
  recraft: ["basic", "pro-2k", "pro-4k", "basic-yearly", "pro-2k-yearly", "pro-4k-yearly"],
};

const officialSourceHosts: Record<string, string[]> = {
  shadowrocket: ["apps.apple.com"],
  "apple-music": ["www.apple.com", "support.apple.com"],
  chatgpt: ["openai.com", "help.openai.com"],
  claude: ["support.anthropic.com", "support.claude.com"],
  netflix: ["help.netflix.com"],
  gemini: ["one.google.com"],
  grok: ["docs.grok.com"],
  manus: ["help.manus.im"],
  perplexity: ["www.perplexity.ai"],
  suno: ["help.suno.com", "suno.com"],
  disney: ["www.disneyplus.com"],
  "hbo-max": ["help.max.com"],
  captions: ["help.captions.ai"],
  crunchyroll: ["help.crunchyroll.com", "www.crunchyroll.com"],
  deezer: ["www.deezer.com"],
  "kling-ai": ["app.klingai.com"],
  "leonardo-ai": ["leonardo.ai"],
  podimo: ["support.podimo.com"],
  poe: ["help.poe.com"],
  viki: ["support.viki.com"],
  "youtube-premium": ["support.google.com"],
  kimi: ["www.kimi.ai", "www.kimi.com", "apps.apple.com"],
  canva: ["www.canva.com"],
  notion: ["www.notion.com"],
  capcut: ["www.capcut.com"],
  "adobe-lightroom": ["apps.apple.com"],
  "microsoft-copilot": ["www.microsoft.com"],
  "character-ai": ["support.character.ai"],
  "le-chat": ["mistral.ai"],
  runwayml: ["help.runwayml.com"],
  "f1-tv": ["www.formula1.com"],
  soundcloud: ["help.soundcloud.com"],
  "microsoft-365": ["www.microsoft.com", "support.microsoft.com"],
  notability: ["support.gingerlabs.com", "www.notability.com"],
  todoist: ["www.todoist.com"],
  grammarly: ["support.grammarly.com"],
  heygen: ["help.heygen.com", "apps.apple.com"],
  "pollo-ai": ["pollo.ai", "apps.apple.com"],
  "invideo-ai": ["invideo.io"],
  anghami: ["support.anghami.com"],
  mubi: ["apps.apple.com"],
  dramabox: ["apps.apple.com"],
  boomplay: ["apps.apple.com"],
  goodshort: ["apps.apple.com"],
  reelshort: ["apps.apple.com"],
  "1password": ["1password.com", "apps.apple.com", "support.1password.com"],
  goodnotes: ["support.goodnotes.com"],
  strava: ["support.strava.com"],
  vsco: ["support.vsco.co"],
  dropbox: ["apps.apple.com", "help.dropbox.com"],
  duolingo: ["investors.duolingo.com"],
  dreamina: ["dreamina.capcut.com"],
  elevenlabs: ["elevenlabs.io"],
  udio: ["help.udio.com"],
  "github-copilot": ["github.com"],
  gamma: ["gamma.app"],
  pika: ["pika.art"],
  "luma-dream-machine": ["lumalabs.ai"],
  ideogram: ["docs.ideogram.ai", "ideogram.ai"],
  opusclip: ["www.opus.pro"],
  "otter-ai": ["otter.ai"],
  "adobe-firefly": ["apps.apple.com"],
  "wispr-flow": ["wisprflow.ai"],
  lovable: ["docs.lovable.dev"],
  quillbot: ["quillbot.com"],
  monica: ["apps.apple.com"],
  "you-com": ["support.you.com"],
  plaud: ["support.plaud.ai"],
  speechify: ["speechify.com"],
  viggle: ["apps.apple.com"],
  recraft: ["www.recraft.ai"],
};

const legacyRouteProducts = new Set([
  "chatgpt",
  "claude",
  "netflix",
  "gemini",
  "grok",
  "manus",
  "disney",
  "hbo-max",
  "perplexity",
  "suno",
]);

test("priority products have complete Chinese and English plan guidance", () => {
  for (const [productSlug, planSlugs] of Object.entries(priorityPlans)) {
    for (const planSlug of planSlugs) {
      for (const locale of ["zh", "en"] as const) {
        const copy = getProductEditorialContent(
          locale,
          productSlug,
          planSlug,
        );

        assert.ok(copy, `${locale}/${productSlug}/${planSlug}`);
        assert.ok(copy.summary.length >= 80);
        assert.ok(copy.plan.bestFor.length >= 30);
        assert.ok(copy.plan.difference.length >= 30);
        assert.match(copy.plan.sourceUrl, /^https:\/\//);
        assert.ok(
          officialSourceHosts[productSlug].includes(
            new URL(copy.plan.sourceUrl).hostname,
          ),
          `${locale}/${productSlug}/${planSlug} must use an official source`,
        );
      }
    }
  }
});


test("Shadowrocket covers only the paid client and links to the correct Apple app", () => {
  const [slug] = priorityPlans.shadowrocket;
  const coverage = getProductEditorialCoverage("shadowrocket", [slug, "monthly"]);
  assert.equal(coverage.describedPlanCount, 1);
  for (const locale of ["zh", "en"] as const) {
    const copy = getProductEditorialContent(locale, "shadowrocket", slug);
    assert.ok(copy);
    assert.match(copy.summary, locale === "zh" ? /小火箭.*一次性购买价/ : /one-time price/);
    assert.match(copy.plan.difference, locale === "zh" ? /客户端.*不收取月租/ : /client app.*no recurring fee/);
    assert.match(copy.plan.availabilityNote ?? "", /Shadow Launch Technology Limited/);
    assert.equal(copy.plan.sourceUrl, "https://apps.apple.com/us/app/shadowrocket/id932747118");
    assert.doesNotMatch(JSON.stringify(copy), /订阅|月费|月付|节点|服务商|终身|subscription|monthly|lifetime|\$\d/i);
    assert.equal(getProductEditorialContent(locale, "shadowrocket", "monthly"), null);
  }
  assert.equal(getProductEditorialContent("ja", "shadowrocket", slug), null);
});

test("Apple Music editorial covers published Web monthly renewal plans", () => {
  const plans = priorityPlans["apple-music"];
  assert.equal(getProductEditorialCoverage("apple-music", plans).describedPlanCount, 3);

  for (const locale of ["zh", "en"] as const) {
    const student = getProductEditorialContent(locale, "apple-music", "student");
    assert.ok(student);
    if (locale === "zh") {
      assert.match(student.summary, /官网（Web）公布的月度续订价格/);
      assert.match(student.summary, /学生版仅覆盖 Apple 官方公布该档位的市场/);
      assert.match(student.plan.difference, /重新验证资格/);
    } else {
      assert.match(student.summary, /monthly renewal prices published on the Apple Music website/);
      assert.match(student.summary, /markets where Apple offers the plan/);
      assert.match(student.plan.difference, /re-verification/);
    }
  }
});

test("HeyGen counts the three documented tiers and leaves Starter without guidance", () => {
  const coverage = getProductEditorialCoverage("heygen", [
    ...priorityPlans.heygen,
    "starter",
  ]);
  assert.ok(coverage.summary);
  assert.equal(coverage.describedPlanCount, 3);
  for (const locale of ["zh", "en"] as const) {
    assert.equal(getProductEditorialContent(locale, "heygen", "starter"), null);
  }
});

test("priority product plan routes stay aligned with legacy query redirects", () => {
  for (const [productSlug, planSlugs] of Object.entries(priorityPlans)) {
    if (!legacyRouteProducts.has(productSlug)) continue;
    for (const planSlug of planSlugs) {
      assert.equal(
        resolveLegacyPricingPlanSlug(productSlug, planSlug),
        planSlug,
        `${productSlug}/${planSlug}`,
      );
    }
  }
});

test("ChatGPT Plus links to the current plan comparison instead of the Go announcement", () => {
  for (const locale of ["zh", "en"] as const) {
    const copy = getProductEditorialContent(locale, "chatgpt", "plus");
    assert.equal(copy?.plan.sourceUrl, "https://openai.com/chatgpt/pricing/");
  }
});

test("Netflix Basic explains that renewal evidence is not new-user availability", () => {
  const copy = getProductEditorialContent("zh", "netflix", "basic");

  assert.ok(copy?.plan.availabilityNote);
  assert.match(copy.plan.availabilityNote, /不等于当地新账号一定可以选择/);
});

test("Kimi keeps App Store channel differences explicit", () => {
  for (const locale of supportedSiteLocales) {
    const moderato = getProductEditorialContent(locale, "kimi", "moderato");
    const vivace = getProductEditorialContent(locale, "kimi", "vivace");

    assert.ok(moderato?.plan.availabilityNote);
    assert.ok(vivace?.plan.availabilityNote);
    assert.equal(
      new URL(vivace.plan.sourceUrl).hostname,
      "www.kimi.ai",
    );
  }
});

test("Kimi has distinct localized guidance for every launched locale", () => {
  const english = getProductEditorialContent("en", "kimi", "moderato");
  assert.ok(english);

  for (const locale of supportedSiteLocales) {
    for (const planSlug of priorityPlans.kimi) {
      const copy = getProductEditorialContent(locale, "kimi", planSlug);

      assert.ok(copy, `${locale}/kimi/${planSlug}`);
      assert.ok(copy.summary.length >= 80, `${locale} summary`);
      assert.ok(copy.plan.bestFor.length >= 40, `${locale}/${planSlug} bestFor`);
      assert.ok(
        copy.plan.difference.length >= 50,
        `${locale}/${planSlug} difference`,
      );
      assert.ok(copy.plan.availabilityNote);
      assert.match(copy.plan.sourceUrl, /^https:\/\//);
      assert.ok(
        officialSourceHosts.kimi.includes(
          new URL(copy.plan.sourceUrl).hostname,
        ),
        `${locale}/${planSlug} must use an official source`,
      );
    }

    const localized = getProductEditorialContent(
      locale,
      "kimi",
      "moderato",
    );
    if (locale !== "en") {
      assert.notEqual(localized?.summary, english.summary, `${locale} fallback`);
    }
  }
});

test("legacy renewal tiers are explicit and current plans remain eligible", () => {
  assert.equal(getPlanEditorialIndexingStatus("netflix", "basic"), "legacy");
  assert.equal(getPlanEditorialIndexingStatus("runwayml", "unlimited"), "legacy");
  assert.equal(getPlanEditorialIndexingStatus("manus", "basic"), "legacy");
  assert.equal(getPlanEditorialIndexingStatus("manus", "plus"), "legacy");
  assert.equal(getPlanEditorialIndexingStatus("manus", "pro"), "current");
  assert.equal(getPlanEditorialIndexingStatus("gemini", "pro"), "current");
  assert.equal(getPlanEditorialIndexingStatus("suno", "basic"), "legacy");
  assert.equal(getPlanEditorialIndexingStatus("suno", "pro"), "current");
  assert.equal(getPlanEditorialIndexingStatus("perplexity", "max"), "current");
});

test("staged locales do not receive an English editorial fallback", () => {
  assert.equal(
    getProductEditorialContent("ja", "chatgpt", "plus"),
    null,
  );
});

test("SEO coverage counts only content that is actually rendered", () => {
  const coverage = getProductEditorialCoverage("claude", priorityPlans.claude);
  assert.equal(coverage.describedPlanCount, 3);
  assert.equal(coverage.summary, getProductEditorialContent("zh", "claude", "max-20x")?.summary);
  assert.match(coverage.summary ?? "", /Pro、Max 和 Ultra/);
  const geminiCoverage = getProductEditorialCoverage(
    "gemini",
    priorityPlans.gemini,
  );
  assert.ok(geminiCoverage.summary);
  assert.equal(geminiCoverage.describedPlanCount, 3);
});


test("ChatGPT Pro 500 has distinct bilingual content and preserves existing routes", () => {
  for (const locale of ["zh", "en"] as const) {
    const content = getProductEditorialContent(locale, "chatgpt", "pro-500");
    assert.ok(content);
    assert.match(content.plan.difference, /Pro 100/);
    assert.match(content.plan.difference, /Pro 200/);
  }
  for (const slug of ["go", "plus", "pro-5x", "pro", "pro-500"]) {
    assert.equal(resolveLegacyPricingPlanSlug("chatgpt", slug), slug);
  }
});

test("Goodnotes describes AI Pass as an add-on alongside both base plans", () => {
  assert.equal(getProductEditorialCoverage("goodnotes", priorityPlans.goodnotes).describedPlanCount, 3);
  for (const locale of ["zh", "en"] as const) {
    const pass = getProductEditorialContent(locale, "goodnotes", "ai-pass");
    assert.match(pass?.plan.difference ?? "", locale === "zh" ? /加购/ : /add-on/i);
  }
});
