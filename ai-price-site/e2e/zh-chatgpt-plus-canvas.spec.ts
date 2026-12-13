import { writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { registerChatGptFixture } from "./helpers/chatgpt-fixture";

const path = "/zh/ai-pricing/chatgpt/plus";
const seeded = registerChatGptFixture({ mixedPrices: true });

function measureContrast() {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const color = (css: string) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data, (v) => v / 255);
  };
  const over = (fg: number[], bg: number[]) =>
    fg.map((v, i) => (i === 3 ? 1 : v * fg[3] + bg[i] * (1 - fg[3])));
  const luminance = (rgb: number[]) =>
    rgb
      .slice(0, 3)
      .reduce(
        (n, v, i) =>
          n + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
        0,
      );
  const rows = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const el = node.parentElement;
    if (
      !el ||
      !node.textContent?.trim() ||
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    if (!Array.from(range.getClientRects()).some((r) => r.width > 0 && r.height > 0)) continue;
    const style = getComputedStyle(el);
    const fg = color(el instanceof SVGElement ? style.fill : style.color);
    let bg = [1, 1, 1, 1];
    const rect = range.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const covers = (p: Element) => {
      const r = p.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const chain = [];
    for (let p: Element | null = el; p; p = p.parentElement) {
      // An absolutely positioned label can sit outside its parent's painted box.
      if (covers(p)) chain.unshift(getComputedStyle(p));
    }
    for (const s of chain) bg = over(color(s.backgroundColor), bg);
    const slider = el.closest(".gs-segments")?.querySelector(".gs-segment-slider");
    if (slider && covers(slider)) bg = over(color(getComputedStyle(slider).backgroundColor), bg);
    fg[3] *= chain.reduce((n, s) => n * Number(s.opacity), 1);
    const a = luminance(over(fg, bg)),
      b = luminance(bg);
    rows.push({
      text: node.textContent.trim().slice(0, 80),
      selector: el.getAttribute("class"),
      foreground: style.color,
      bg,
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    });
  }
  return rows;
}

for (const width of [1280, 390])
  for (const colorScheme of ["light", "dark"] as const) {
    test(`Chinese Plus Canvas and Bing intent at ${width}px ${colorScheme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator(".gs-public-unified.gs-plan-scope")).toBeVisible();
      await expect(page.locator("header.gs-header")).toBeVisible();
      await expect(page.locator("footer.gs-footer")).toBeVisible();
      await expect(page.locator("[data-region-entry]")).toHaveCount(0);
      await expect(page.locator("h1")).toHaveText("ChatGPT Plus 全球价格对比");
      await expect(page).toHaveTitle(/^ChatGPT Plus 多少钱？\d+个地区价格对比（\d{4}） - GeoSub$/);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        /ChatGPT Plus 月费最低约 .+美国基准 .+已核验地区/,
      );
      await expect(page.locator(".gs-plan-description")).toContainText(
        /ChatGPT Plus 月费：当前最低约 .+美国基准/,
      );
      const canonical = await page
        .locator('link[rel="canonical"]')
        .evaluate((el: HTMLLinkElement) => el.href);
      expect(canonical).toBe(new URL(path, canonical).href);
      const english = canonical.replace("/zh/", "/en/");
      for (const [lang, href] of [
        ["zh-CN", canonical],
        ["en-US", english],
        ["x-default", english],
      ]) {
        await expect(page.locator(`link[hreflang="${lang}"]`)).toHaveAttribute("href", href);
      }
      const graph = await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((nodes) => nodes.flatMap((n) => JSON.parse(n.textContent!)["@graph"] ?? []));
      const dataset = graph.find((n) => n["@type"] === "Dataset");
      expect(dataset.variableMeasured[0].name).toContain("App Store");
      expect(dataset.dateModified).toBeTruthy();
      if (seeded()) {
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
        const codes = dataset.spatialCoverage.map((r: { identifier: string }) => r.identifier);
        expect(codes).toHaveLength(39);
        expect(codes).toContain("US");
        expect(dataset.description).toContain("$20.00");
        await expect(page.locator(".gs-plan-keycap[aria-current=page]")).toContainText("$20.00");
        await expect(page.locator(".gs-plan-description")).toContainText("$20.00");
      }
      const faq = graph.find((n) => n["@type"] === "FAQPage");
      expect(faq.mainEntity.map((q: { name: string }) => q.name)).toContain(
        "订阅 ChatGPT Go、Plus 或 Pro 是否包含 OpenAI API 费用？",
      );
      for (const question of faq.mainEntity) {
        const details = page
          .locator("details")
          .filter({ has: page.locator("summary", { hasText: question.name }) });
        await expect(details).toContainText(question.acceptedAnswer.text);
      }
      const widths = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.body.scrollWidth,
      ]);
      expect(Math.max(...widths)).toBeLessThanOrEqual(width);
      const rows = await page.evaluate(measureContrast);
      expect(rows.length).toBeGreaterThan(0);
      const label = `${width}-${colorScheme}`;
      await page.screenshot({ path: info.outputPath(label + ".png"), fullPage: true });
      await info.attach("contrast", {
        path: await saveReport(info.outputPath(label + ".json"), { widths, rows }),
        contentType: "application/json",
      });
      expect(rows.filter((r) => r.ratio < 4.5)).toEqual([]);
    });
  }

type EventBody = { eventKey: string; pagePath: string; source: string; metadata?: Record<string, unknown> };

async function intercept(page: Page) {
  const events: EventBody[] = [];
  await page.route("**/api/events", async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  return events;
}

for (const scenario of ["granted", "denied", "unset", "late", "reload", "navigation"] as const) {
  test(`Plus analytics: ${scenario}`, async ({ page, context, baseURL }, info) => {
    const events = await intercept(page);
    if (scenario !== "unset" && scenario !== "late") {
      const consent = scenario === "denied" ? "denied" : "granted";
      await context.addCookies([
        {
          url: baseURL!,
          name: "geosub_analytics_consent",
          value: `${consent}.${Math.floor(Date.now() / 1000)}`,
        },
      ]);
    }
    const views = () => events.filter((e) => e.eventKey === "page_view" && e.pagePath === path);
    await page.goto(scenario === "navigation" ? path.replace("/plus", "/go") : path, {
      waitUntil: "networkidle",
    });
    if (scenario === "navigation") {
      expect(views()).toHaveLength(0);
      const oldDocument = await page.evaluateHandle(() => document);
      const keycap = page.locator(`a.gs-plan-keycap[href="${path}"]`);
      if (seeded()) await expect(keycap).toContainText("$20.00");
      await keycap.click();
      await expect(page).toHaveURL(new URL(path, baseURL!).href);
      expect(await oldDocument.evaluate((d) => d === document)).toBe(true);
    }
    if (scenario === "late" || scenario === "unset") {
      const accept = page.getByRole("button", { name: "允许统计", exact: true });
      await expect(accept).toBeVisible();
      expect(events).toEqual([]);
      if (scenario === "late") await accept.click();
    }
    if (scenario === "reload") {
      expect(views()).toHaveLength(1);
      await page.reload({ waitUntil: "networkidle" });
    }
    const expected = scenario === "reload" ? 2 : scenario === "denied" || scenario === "unset" ? 0 : 1;
    if (expected) await expect.poll(() => views().length).toBe(expected);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    await info.attach(scenario, {
      path: await saveReport(info.outputPath(scenario + ".json"), { scenario, events }),
      contentType: "application/json",
    });
    expect(views()).toHaveLength(expected);
    expect(events.filter((e) => e.eventKey === "page_view")).toHaveLength(
      expected + (scenario === "navigation" ? 1 : 0),
    );
    if (!expected) expect(events).toEqual([]);
    for (const view of views()) expect(view.source).toBe("frontend_auto");
    expect(JSON.stringify(events)).not.toMatch(
      /plus_region_baseline|experiment_id|"variant"|zh-plus-region-entry-v8/,
    );
  });
}

async function saveReport(file: string, data: unknown) {
  await writeFile(file, JSON.stringify(data, null, 2));
  return file;
}
