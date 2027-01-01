import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_CONTACT_EMAIL, getContactCopy, getContactEmail } from "../lib/contact-copy.ts";
import { getLanguageSwitchHref } from "../lib/language-switch-route.ts";
import { activeSeoExperimentLocks } from "../lib/seo-experiment-locks.ts";
import { supportedSiteLocales } from "../lib/site-locale.ts";
import {
  DEFAULT_SPONSOR_EMAIL,
  getFooterSponsorLabel,
  getSponsorCopy,
  getSponsorEmail,
  shouldShowFooterSponsorLink,
} from "../lib/sponsor-copy.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const locales = ["zh", "en"] as const;
const otherLocales = ["ja", "ko", "es", "zh-tw"] as const;
const view = read("../components/sponsor/SponsorPageView.tsx");
const copySource = read("../lib/sponsor-copy.ts");
const contactCopySource = read("../lib/contact-copy.ts");
const contactView = read("../components/contact/ContactPageView.tsx");
const sandbox = read("../components/sponsor/SponsorPlacementSandbox.tsx");
const copyButton = read("../components/sponsor/SponsorCopyEmailButton.tsx");
const robots = /robots:\s*\{\s*index:\s*false,\s*follow:\s*true,?\s*\}/;

function splitSelectors(raw: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of raw) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

function splitTopLevelRules(css: string): { selector: string; body: string; context: string }[] {
  const rules: { selector: string; body: string; context: string }[] = [];
  let i = 0;
  function walk(context: string) {
    let header = "";
    while (i < css.length) {
      const ch = css[i++];
      if (ch === "{") {
        const selector = header.trim();
        header = "";
        if (selector.startsWith("@")) {
          walk(selector);
        } else {
          let body = "";
          let nested = 1;
          while (i < css.length && nested > 0) {
            const inner = css[i++];
            if (inner === "{") nested += 1;
            else if (inner === "}") nested -= 1;
            if (nested > 0) body += inner;
          }
          rules.push({ selector, body, context });
        }
      } else if (ch === "}") {
        return;
      } else if (ch === ";") {
        header = "";
      } else {
        header += ch;
      }
    }
  }
  walk("");
  return rules;
}

test("招商邮箱只接受有效配置，空白和异常格式回退到官方邮箱", () => {
  const previous = process.env.NEXT_PUBLIC_SPONSOR_EMAIL;
  try {
    delete process.env.NEXT_PUBLIC_SPONSOR_EMAIL;
    assert.equal(DEFAULT_SPONSOR_EMAIL, "geosub.business@gmail.com");
    assert.equal(getSponsorEmail(), DEFAULT_SPONSOR_EMAIL);
    process.env.NEXT_PUBLIC_SPONSOR_EMAIL = "  ads+q1@example.org  ";
    assert.equal(getSponsorEmail(), "ads+q1@example.org");
    for (const value of ["", "  ", "bad", "a@b", "a@@b.io", "a b@c.io", "ads@example.org?subject=test"]) {
      process.env.NEXT_PUBLIC_SPONSOR_EMAIL = value;
      assert.equal(getSponsorEmail(), DEFAULT_SPONSOR_EMAIL);
    }
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SPONSOR_EMAIL;
    else process.env.NEXT_PUBLIC_SPONSOR_EMAIL = previous;
  }
});

test("中英招商页共用模板且不索引，切换到其他语言回到对应首页", () => {
  assert.match(view, robots);
  for (const locale of locales) {
    const page = read(`./${locale}/sponsor/page.tsx`);
    assert.match(page, robots);
    assert.ok(page.includes(`getSponsorPageMetadata("${locale}")`));
    assert.ok(page.includes(`<SponsorPageView locale="${locale}"`));
    const path = `/${locale}/sponsor`;
    for (const target of locales) assert.equal(getLanguageSwitchHref(path, target), `/${target}/sponsor`);
    for (const target of otherLocales) assert.equal(getLanguageSwitchHref(path, target), `/${target}`);
  }
});

test("招商页全面移除微信残留、地板价、/ip-check 与内部话术", () => {
  const wechatForbidden = /_chatGPTX|SPONSOR_WECHAT_ZH|wechatLabel|微信|WeChat/i;
  for (const source of [copySource, view, sandbox, copyButton]) {
    assert.doesNotMatch(source, wechatForbidden);
  }
  const commercialForbidden = /[¥￥]\s*(?:1,?500|2,?000|2,?500)|\$\s*(?:99|149)|\/(?:zh|en)\/ip-check/i;
  assert.doesNotMatch(view, commercialForbidden);
  assert.doesNotMatch(sandbox, commercialForbidden);
  const zhText = JSON.stringify(getSponsorCopy("zh"));
  assert.doesNotMatch(zhText, commercialForbidden);
  assert.doesNotMatch(zhText, /MEDIA KIT|Interactive Preview|Audience & Eligibility|Packages & Schedule|Brand Safety|Core Categories/);
  assert.doesNotMatch(zhText, /灵感来自|截图汇报|SEO 实验锁|noindex/i);
  assert.doesNotMatch(JSON.stringify(getSponsorCopy("en")), commercialForbidden);
});

test("双语招商文案限定统计口径、沙盒预设、双轨受众、三档规格与披露", () => {
  for (const locale of locales) {
    const copy = getSponsorCopy(locale);
    assert.doesNotMatch(copy.metaTitle, /GeoSub/i);
    assert.deepEqual(copy.metrics.map(({ value }) => value.match(/[\d,.]+%?/)?.[0]), [
      "83,000", "3.19", "2.1%", "65%",
    ]);
    assert.match(copy.methodologyNote, /visible area >= 50%.*>= 1s/);
    assert.match(copy.methodologyNote, /cookie/i);
    assert.match(copy.metrics[0].detail, /3,130\+/);
    assert.match(copy.metrics[2].detail, /(?:4\.4 万|44,000)\+.*930\+/);
    assert.match(copy.metrics[3].detail, /Google/);

    assert.deepEqual(copy.metrics.map(({ value }) => value), locale === "zh"
      ? ["83,000 / 月", "3.19 页", "2.1%", "65%"]
      : ["83,000 / month", "3.19 pages", "2.1%", "65%"]);
    assert.ok(copy.methodologyNote.includes(copy.periodBadge));
    assert.equal(copy.audience.zh.fit.length, 3);
    assert.equal(copy.audience.en.fit.length, 3);
    assert.equal(copy.audience.en.growthNum, "3×+");
    assert.match(copy.audience.en.regionsMeta, /US · HK · JP · SG · DE · UK/);
    assert.deepEqual(copy.sandboxPages.map((page) => page.slug), ["/chatgpt/pro", "/gemini/ultra", "/claude/max"]);
    assert.ok(copy.sandboxPages.every((page) => page.rows.length === 3));
    assert.equal(copy.sandbox.presets.length, 3);
    assert.deepEqual(copy.sandboxPages.map((p) => p.title), ["ChatGPT Pro", "Gemini Ultra", "Claude Max"]);
    assert.ok(copy.sandbox.hint.includes('rel="sponsored nofollow noopener"'));

    assert.equal(copy.audience.zh.clicksNum, "16,600+");
    assert.equal(copy.audience.zh.ctrNum, "7.16%");
    assert.match(copy.audience.en.pagesMeta, /Gemini Ultra/);
    assert.deepEqual(copy.audience.en.models, ["Fixed", "Hybrid CPS", "Affiliate"]);
    assert.match(copy.audience.catsText, /GitHub Copilot/);
    // 唯一有依据的受众百分比是中文站搜索点击率。
    assert.deepEqual(JSON.stringify(copy.audience).match(/\d+(?:\.\d+)?\s*[%％]/g), ["7.16%"]);

    assert.equal(copy.placements.items.length, 3);
    assert.equal(copy.placements.items[0].featured, true);
    for (const item of copy.placements.items) assert.equal(item.specs.length, 4);
    assert.match(copy.placements.schedule, /Q1/);
    assert.match(copy.placements.schedule, /2027/);
    assert.match(copy.placements.delivery, /UTM/);
    assert.equal(copy.brandSafety.length, 4);
    assert.ok(copy.brandSafety.map((item) => item.desc).join(" ").includes('rel="sponsored nofollow noopener"'));
    assert.equal(copy.processSteps.length, 3);
    assert.equal(copy.contactSection.brief.length, 4);
  }

  const zh = getSponsorCopy("zh");
  assert.equal(zh.periodBadge, "2026-12 · 30 天实测");
  assert.deepEqual(zh.sandbox.presets.map((p) => p.label), ["跨境支付卡", "AI API 平台", "开发者 SaaS"]);
  assert.doesNotMatch(JSON.stringify(zh.sandbox), /VPN|代理/i);
  assert.match(zh.audience.zh.exclusion, /不面向\s*VPN\s*\/\s*代理节点品牌招商/);
  assert.equal(zh.placements.schedule, "2027 Q1 席位开放预订（最早 2027 年 1 月中旬排期上线）");
  assert.equal(zh.pricingNotice, "按月 / 按季排期 · 限量垂直席位 · 支持首月验证试投及固定 + CPS 混合模式 · 联系获取最新刊例与 Q1 空位");

  const en = getSponsorCopy("en");
  assert.deepEqual(en.sandbox.presets.map((p) => p.label), ["Cross-Border Card", "AI API Gateway", "Privacy Network"]);
  assert.equal(en.pricingNotice, "Founding Sponsor (Q1 2027) · Monthly / Quarterly Fixed or Hybrid CPS · Limited Category Slots · Request Rate Card & Availability");
});

test("方案 A 六段结构脱离 AuxiliaryArticle，保留双锚点、沙盒、复制按钮与表单", () => {
  assert.doesNotMatch(view, /AuxiliaryArticle/);
  assert.doesNotMatch(view + sandbox, /PublicHeader|Footer|<(?:nav|header|footer)\b/);
  assert.equal(view.match(/<section\b|<SponsorPlacementSandbox\b/g)?.length, 6);
  assert.match(view, /gs-sponsor-hero[\s\S]*gs-sponsor-ledger[\s\S]*<SponsorPlacementSandbox[\s\S]*id="audience"[\s\S]*id="placements"[\s\S]*id="safety"[\s\S]*id="sponsor-contact"/);
  assert.equal(view.match(/<ContactTicketForm\b/g)?.length, 1);
  assert.match(read("../components/contact/ContactTicketForm.tsx"), /<form\s+id="contact-form"/);
  assert.match(view, /className="gs-public-unified gs-sponsor-scope"/);
  assert.match(view, /<AuxiliaryStyles\s+kind="contact"\s*\/>/);
  assert.match(view, /<SponsorPlacementSandbox\b/);
  assert.match(view, /<SponsorCopyEmailButton\b/);
  assert.match(view, /<ContactTicketForm\s+canvas\s+locale=\{resolvedLocale\}\s+initialCategory="advertising"/);
  assert.match(view, /getSponsorEmail\(\)/);
  assert.match(view, /mailto:/);
  assert.match(view, /id="placements"/);
  // 外层 section 不可与 ContactTicketForm 内部 <form id="contact-form"> 重复 id。
  assert.doesNotMatch(view, /id="contact-form"/);
  for (const anchor of ["sandbox", "placements", "contact-form"]) assert.ok(view.includes(`href="#${anchor}"`));
  assert.doesNotMatch(view, /data-gs-english/);

  assert.match(sandbox, /^"use client";/m);
  assert.match(sandbox, /id="sandbox"/);
  assert.match(sandbox, /data-gs-ui="verdict"/);
  assert.match(sandbox, /rel="sponsored nofollow noopener"/);
  assert.doesNotMatch(sandbox, /dangerouslySetInnerHTML|fetch\(/);
  assert.match(copyButton, /^"use client";/m);
  assert.match(copyButton, /navigator\.clipboard\.writeText/);
});

test("沙盒受控输入与复制反馈的生命周期", () => {
  assert.match(sandbox, /copy\.presets\.map[\s\S]*setBrand\(preset\)[\s\S]*pages\.map[\s\S]*setPage\(target\)/);
  assert.equal(sandbox.match(/<input\b[^>]+value=\{brand\./g)?.length, 3);
  assert.match(sandbox, /key: "", name: event\.target\.value/);
  assert.match(sandbox, /gs-sponsor-sim-plan[\s\S]*gs-sponsor-sim-sponsor[\s\S]*page.rows.map/);
  assert.match(copyButton, /navigator\.clipboard\.writeText\(email\)[\s\S]*catch[\s\S]*1600/);
  assert.match(copyButton, /useEffect\(\(\) => \(\) => \{[^}]*clearTimeout/);
});

test("联系邮箱支持有效配置，空白或非法地址回退到商务邮箱", () => {
  for (const source of [contactCopySource, contactView]) {
    assert.doesNotMatch(source, /yoshirinra|_chatGPTX|基础版本|后续可以|basic English trust page|expanded later|placeholder/i);
  }
  assert.match(contactView, /const contactEmail = getContactEmail\(\)/);
  assert.match(contactView, /mailto:\$\{contactEmail\}\?subject=\$\{encodeURIComponent\(copy\.mailtoSubject\)\}/);
  assert.match(contactView, /<a href=\{mailto\}[^>]*>[\s\S]*?<span>\{contactEmail\}<\/span>/);

  const previous = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  try {
    delete process.env.NEXT_PUBLIC_CONTACT_EMAIL;
    assert.equal(DEFAULT_CONTACT_EMAIL, "geosub.business@gmail.com");
    assert.equal(getContactEmail(), DEFAULT_CONTACT_EMAIL);
    process.env.NEXT_PUBLIC_CONTACT_EMAIL = "  team+contact@example.org  ";
    assert.equal(getContactEmail(), "team+contact@example.org");
    for (const value of ["", "  ", "bad", "a@b", "a@@b.io", "a b@c.io", "a@b.io?cc=x", "a@b.io#x"]) {
      process.env.NEXT_PUBLIC_CONTACT_EMAIL = value;
      assert.equal(getContactEmail(), DEFAULT_CONTACT_EMAIL);
    }
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_CONTACT_EMAIL;
    else process.env.NEXT_PUBLIC_CONTACT_EMAIL = previous;
  }
});

test("六语种联系页仅第四张联系卡和精简合作卡直达对应招商页", () => {
  for (const source of [contactCopySource, contactView]) {
    assert.doesNotMatch(source, /advertisingOptions|principlesKicker|principlesHeading|principlesList/);
  }
  for (const locale of [...locales, ...otherLocales]) {
    const copy = getContactCopy(locale);
    const href = locale === "zh" || locale === "zh-tw" ? "/zh/sponsor" : "/en/sponsor";
    assert.deepEqual(copy.contactItems.map((item) => item.href), [undefined, undefined, undefined, href], locale);
    assert.equal(copy.contactItems[3].icon, "Megaphone", locale);
    assert.equal(copy.sponsorHref, href, locale);
    assert.ok(copy.sponsorLinkLabel.trim() && copy.sponsorLinkDesc.trim(), locale);
  }
  assert.match(contactView, /item\.href\s*\?\s*\(\s*<Link href=\{item\.href\}[\s\S]*?:\s*\(\s*<a href="#contact-form"/);
  const section = contactView.split("<section>").find((part) => part.includes("copy.partnershipHeading"));
  assert.ok(section);
  assert.equal(section.match(/className="gs-aux-block"/g)?.length, 1);
  assert.match(section, /<Link href=\{copy\.sponsorHref\}[^>]*data-gs-ui="button">[\s\S]*?\{copy\.sponsorLinkLabel\}/);
  assert.match(section, /\{copy\.sponsorLinkDesc\}/);
});

test("页脚招商入口只在未锁定的中英文页面显示", () => {
  assert.equal(getFooterSponsorLabel("zh"), "商务合作");
  assert.equal(getFooterSponsorLabel("en"), "Sponsor");
  assert.equal(activeSeoExperimentLocks.length, 4);
  for (const { canonicalPath } of activeSeoExperimentLocks) {
    const locale = canonicalPath.split("/")[1];
    for (const suffix of ["", "/", "?query", "#details", "/?query#details"]) {
      const path = canonicalPath + suffix;
      assert.equal(shouldShowFooterSponsorLink(locale, path), false, path);
    }
  }
  for (const locale of supportedSiteLocales) {
    if (locale === "zh" || locale === "en") continue;
    assert.equal(shouldShowFooterSponsorLink(locale, "/" + locale + "/contact"), false, locale);
  }
  for (const path of ["/zh", "/en", "/zh/ai-pricing", "/en/ai-pricing/chatgpt", "/zh/contact", "/zh/ip-check", "/zh/ai-pricing/chatgpt/plus"]) {
    assert.equal(shouldShowFooterSponsorLink(path.split("/")[1], path), true, path);
  }
});

test("页脚按实验锁判定，在站点分组末尾去重追加招商链接", () => {
  const footer = read("../components/Footer.tsx");
  assert.match(footer, /shouldShowFooterSponsorLink\(currentLocale, pathname\)\s*&&\s*\(currentLocale === "zh" \|\| currentLocale === "en"\)/);
  assert.ok(footer.includes('if (stripSiteLocale(group.href).replace(/\\/+$/, "") !== "/about") return group'));
  assert.ok(footer.includes('const hasSponsor = existingChildren.some('));
  assert.ok(footer.includes('stripSiteLocale(child.href).replace(/\\/+$/, "") === "/sponsor"'));
  assert.match(footer, /return hasSponsor\s*\? group\s*:\s*\{[\s\S]*?children: \[\.\.\.existingChildren, \{ name: getFooterSponsorLabel\(currentLocale\), href: "\/sponsor" \}\]/);
});

test("招商页样式严格符合 public-design-tokens.cjs 门禁与双端布局契约", () => {
  const css = read("./public-auxiliary-contact.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const tokens = read("./public-tokens.css");
  const rules = splitTopLevelRules(css);

  assert.ok(rules.length > 0);
  const definedVars = new Set([...tokens.matchAll(/(--gs-[\w-]+)\s*:/g)].map((m) => m[1]));
  const colorNames = new Set("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgrey darkgreen darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray grey green greenyellow honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgrey lightgreen lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(" "));
  const colorProp = /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?(?:-color)?|fill|stroke|text-decoration(?:-color)?|(?:box|text)-shadow|caret-color|accent-color|stop-color)$/;

  const pendingVerdicts = new Set<string>();
  for (const rule of rules) {
    const selectors = splitSelectors(rule.selector);
    for (const selector of selectors) {
      assert.match(selector, /^\.gs-public-unified(?=$|[\s.:\[>+~])/, `选择器越界: ${selector}`);
    }
    const bgMatch = rule.body.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    const fgMatch = rule.body.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
    if (bgMatch && fgMatch && /--gs-subtle/.test(bgMatch[1])) {
      assert.doesNotMatch(fgMatch[1], /--gs-(?:low|info|warn)\b/, `禁止 subtle 背景配 ${fgMatch[1]}`);
    }
    for (const [, name] of rule.body.matchAll(/var\(\s*(--gs-[\w-]+)/g)) {
      assert.ok(definedVars.has(name), `未定义样式变量 ${name}`);
    }
    for (const decl of rule.body.split(";")) {
      const colon = decl.indexOf(":");
      if (colon < 0) continue;
      const prop = decl.slice(0, colon).trim().toLowerCase();
      const value = decl.slice(colon + 1).trim();
      const clean = value.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g, "");
      assert.doesNotMatch(clean, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i, `字面颜色: ${prop}: ${value}`);
      if (colorProp.test(prop)) {
        for (const word of clean.match(/\b[a-z]+\b/gi) ?? []) {
          assert.ok(!colorNames.has(word.toLowerCase()), `颜色关键字: ${prop}: ${value}`);
        }
      }
      if (prop === "font-size") {
        assert.doesNotMatch(clean.replace(/var\([^)]*\)/g, ""), /(?:\d|\b(?:xx-small|x-small|small|medium|large|x-large|xx-large)\b)/, `字面字号: ${value}`);
      }
      if (prop === "box-shadow") {
        assert.match(value, /^var\(--gs-[\w-]+\)$/, `非法 box-shadow: ${value}`);
      }
      assert.doesNotMatch(prop, /^(?:animation|transition|transform|translate|rotate|scale)(?:-|$)/, `禁止属性: ${prop}`);
      if (/^background(?:-color|-image)?$/.test(prop)) {
        const usesInk = /var\(--gs-text\)/.test(value);
        const isDark = /^@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)$/.test(rule.context);
        for (const selector of selectors) {
          const target = selector.split(/\s+/).at(-1) ?? "";
          const isVerdict = /^(?:[\w.#-]+)?\[data-gs-ui=(["'])verdict\1\]$/.test(target);
          if (isVerdict) {
            if (usesInk) pendingVerdicts.add(selector);
            else if (isDark && prop !== "background-image" && /^var\(--gs-(?:page|surface)\)$/.test(value)) {
              pendingVerdicts.delete(selector);
            }
          } else if (usesInk) {
            assert.match(target, /\[data-gs-ui=["'](?:button|icon-button|tag)["']\]|^button(?=[.#:\[]|$)/, `非法主色背景选择器: ${selector}`);
          }
        }
      }
    }
  }
  assert.deepEqual([...pendingVerdicts], [], "verdict 深色展示带缺少 dark 覆盖");
  assert.doesNotMatch(css, /data-gs-english/i);
  assert.match(css, /\.gs-public-unified\.gs-sponsor-scope\s+\.gs-aux-form-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*960px\)/);
  assert.match(css, /@media\s*\(max-width:\s*767px\)/);
  assert.match(css, /\.gs-sponsor-sim-logo\[data-gs-ui="tag"\]\s*\{[^}]*padding:\s*0/);
  assert.match(css, /\.gs-sponsor-step-badge\[data-gs-ui="tag"\]\s*\{[^}]*padding:\s*0/);
  assert.match(css, /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{[\s\S]*?\.gs-sponsor-safety-num\s*\{\s*color:\s*var\(--gs-text-muted\)/);
});
