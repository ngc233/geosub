import { test, expect } from "@playwright/test";
// Handwritten local fixture: ChatGPT Pro (12 countries), Netflix Premium
// (no US), and explicitly fictional nominal/PPP incomes. Never production.
const route = "/zh/ai-pricing/chatgpt/pro";
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: "geosub_analytics_consent", value: `denied.${Math.floor(Date.now()/1000)}`, domain: "127.0.0.1", path: "/" }]);
});
test("canonical minimum, raw distribution, currency and region filters agree", async ({ page }) => {
  const errors:string[]=[];page.on("pageerror", error=>errors.push(error.message));
  await page.goto(route);
  await expect(page.locator(".gs-plan-row")).toHaveCount(9);
  await expect(page.locator(".gs-plan-hero-price [data-gs-price] > [aria-hidden]").first()).toHaveText("¥ 642.60");
  await expect(page.locator(".gs-plan-distribution-note")).toHaveText("6 / 12 个地区比美国便宜");
  const hero = page.locator(".gs-plan-hero-price [data-gs-price]");
  expect(await hero.evaluate(el => getComputedStyle(el).fontFamily)).toContain("GeoSub Price Numerals");
  await page.getByRole("button", {name:/折合为/}).click();
  await page.getByRole("option", {name:/^HKD ·/}).click();
  await expect(hero).toContainText("HK$");
  expect(await hero.evaluate(el => getComputedStyle(el).fontFamily)).not.toContain("GeoSub Price Numerals");
  await page.getByRole("button", {name:/折合为/}).click();
  await page.getByRole("option", {name:/^USD ·/}).click();
  await expect(page.locator(".gs-plan-hero-price [data-gs-price] > [aria-hidden]").first()).toHaveText("$ 91.80");
  await expect(page.locator(".gs-plan-row").first().locator("[data-gs-price] > [aria-hidden]").first()).toHaveText("$ 91.80");
  await page.getByRole("tab",{name:"比美国便宜",exact:true}).click();
  await expect(page.locator(".gs-plan-row")).toHaveCount(6);
  await page.getByRole("tab",{name:"比美国贵",exact:true}).click();
  await expect(page.locator(".gs-plan-row")).toHaveCount(5);
  await page.getByRole("tab",{name:"全部",exact:true}).click();
  await page.getByRole("searchbox",{name:"找地区"}).fill("日本");
  await expect(page.locator(".gs-plan-row")).toHaveCount(1);
  await expect(page.locator(".gs-plan-row")).toHaveAttribute("data-country","JP");
  await page.getByRole("searchbox",{name:"找地区"}).fill("不存在的地区");
  await expect(page.getByRole("status")).toContainText("没有符合条件");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
test("keyboard evidence, expansion height and reduced motion remain usable", async ({ page }) => {
  await page.goto(route);
  const first=page.locator(".gs-plan-region-panel .gs-disclosure-header").first();
  await first.focus();await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("aria-expanded","true");
  await expect(page.locator('[data-gs-disclosure][data-open="true"] .gs-plan-evidence')).toContainText("CI App Store fixture");
  const before=(await page.locator(".gs-plan-list-viewport").boundingBox())!.height;
  await page.getByRole("button",{name:"展开全部 12 个地区"}).click();
  await expect(page.locator(".gs-plan-row")).toHaveCount(12);
  await expect(page.locator(".gs-plan-list-viewport")).toHaveCSS("transition-duration","0.22s");
  await expect.poll(async()=>(await page.locator(".gs-plan-list-viewport").boundingBox())!.height).toBeGreaterThan(before);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".gs-plan-list-viewport")).toHaveCSS("transition-duration","0s");
  await page.getByRole("button",{name:"收起地区"}).click();
  await expect(page.locator(".gs-plan-row")).toHaveCount(9);
  const all=page.getByRole("tab",{name:"全部",exact:true});await all.focus();await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab",{name:"比美国便宜",exact:true})).toBeFocused();
  await expect(page.locator(".gs-plan-row")).toHaveCount(6);
});

test("long amounts and their billing cycle fit the price card and table columns", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const assertFits = async (selector: string, amountText: string) => {
    const slot = page.locator(selector).first();
    const price = slot.locator("[data-gs-price-cycle]").first();
    await price.evaluate((element, amount) => {
      // This is a layout fixture. The normal exchange-rate data stays untouched.
      element.closest<HTMLElement>("[data-price-font]")!.dataset.priceFont = "latin";
      element.querySelector("span[aria-hidden]")!.textContent = amount;
    }, amountText);
    await expect.poll(() => slot.evaluate(async (element) => {
      await document.fonts.ready;
      const box = element.getBoundingClientRect();
      const amount = element.querySelector("[data-gs-price-cycle] > span[aria-hidden]")!.getBoundingClientRect();
      const cycle = element.querySelector("[data-gs-price-cycle] > [data-gs-cycle]")!.getBoundingClientRect();
      return amount.left >= box.left - 1 && cycle.right <= box.right + 1 &&
        amount.right <= cycle.left && Math.min(amount.bottom, cycle.bottom) > Math.max(amount.top, cycle.top);
    })).toBe(true);
  };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route);
  await assertFits(".gs-plan-hero-price", "JP¥ 13,770.00");

  await page.setViewportSize({ width: 768, height: 900 });
  await assertFits(".gs-plan-row-price", "JP¥ 42,016.50");
  await page.goto("/zh/ai-pricing/chatgpt");
  await assertFits(".gs-product-matrix-row .gs-product-matrix-cell", "JP¥ 42,016.50");
  const matrix = page.locator(".gs-product-table-scroll");
  expect(await matrix.evaluate(element => element.scrollWidth > element.clientWidth &&
    document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const lastPlan = matrix.getByRole("columnheader").getByRole("button").last();
  const before = await lastPlan.locator("..").getAttribute("aria-sort");
  await lastPlan.focus();
  await page.keyboard.press("Enter");
  await expect(lastPlan).toBeFocused();
  await expect(lastPlan.locator("..")).toHaveAttribute("aria-sort", before === "ascending" ? "descending" : "ascending");
});
test("income calculation uses nominal data only and sparse source hides the block", async ({ page }) => {
  await page.goto(route);
  await expect(page.locator(".gs-plan-work-row")).toHaveCount(5);
  await expect(page.locator(".gs-plan-work-sources > small")).toHaveCount(1);
  await expect(page.locator(".gs-plan-work-row small")).toHaveCount(5);
  for (const note of await page.locator(".gs-plan-work-row > small").all()) expect((await note.boundingBox())!.height).toBeLessThan(20);
  await expect(page.locator(".gs-plan-work-row").first()).not.toContainText("来源：");
  await expect(page.locator(".gs-plan-work")).toContainText("虚构测试数据");
  await expect(page.locator(".gs-plan-work-rows")).not.toContainText("菲律宾");
  await expect(page.locator(".gs-plan-work-rows")).not.toContainText("巴西");
  const japan=page.locator(".gs-plan-work-row").filter({hasText:"日本"});
  await expect(japan).toContainText("3.3 小时");
  await expect(japan.locator(".gs-plan-work-price")).toHaveText("¥ 642.60");
  await expect(japan).toHaveAttribute("data-lowest","true");
  await page.getByRole("button",{name:/折合为/}).click();await page.getByRole("option",{name:/^USD ·/}).click();
  await expect(japan.locator(".gs-plan-work-price")).toHaveText("$ 91.80");
  await expect(japan).toContainText("名义人均 GDP · 2025");
  await page.goto("/zh/ai-pricing/chatgpt/go");
  await expect(page.locator(".gs-plan-work")).toHaveCount(0);
});
test("missing US creates no fabricated baseline or percentage", async ({ page }) => {
  await page.goto("/zh/streaming-pricing/netflix/premium");
  await expect(page.locator(".gs-plan-lowest")).toContainText("美国基准缺失");
  await expect(page.locator(".gs-plan-us-marker")).toHaveCount(0);
  await expect(page.getByRole("tab",{name:"比美国便宜",exact:true})).toHaveCount(0);
  await expect(page.locator(".gs-plan-lowest")).not.toContainText(/比美国低\s*\d+%/);
  await expect(page.locator(".gs-plan-work")).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test("currency modal restores focus and the share trigger remains accessible", async ({ page }) => {
  await page.goto(route);const trigger=page.getByRole("button",{name:/折合为/});
  if (page.viewportSize()!.width === 390) {
    for (const icon of await trigger.locator("svg").all()) expect((await icon.boundingBox())!.width).toBe(16);
  }
  await trigger.focus();await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);await expect(trigger).toBeFocused();
  await page.getByRole("button",{name:"分享价格图",exact:true}).click();
  await expect(page.getByRole("dialog")).toBeVisible();await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("SSR shows real prices and original H1 without JavaScript; Chinese Plus uses Canvas", async ({ browser, baseURL }) => {
  const context=await browser.newContext({javaScriptEnabled:false});const page=await context.newPage();
  await page.goto(`${baseURL}${route}`);await expect(page.locator(".gs-plan-hero-price")).toContainText("642.60");
  await expect(page.locator("h1")).toHaveText("ChatGPT Pro 200 全球价格对比");
  await page.goto(`${baseURL}/zh/ai-pricing/chatgpt/plus`);
  await expect(page.locator(".gs-plan-scope")).toHaveCount(1);
  for(const path of ["/en/ai-pricing/chatgpt/pro","/en"]){await page.goto(`${baseURL}${path}`);await expect(page.locator(".gs-plan-scope")).toHaveCount(0);}
  await context.close();
});

test("compact plan guidance preserves full editorial text and responsive reading order", async ({ page }) => {
  await page.goto(route);
  const details=page.locator(".gs-plan-details"), summary=details.locator(":scope > summary");
  await expect(details).not.toHaveAttribute("open");await expect(page.locator(".gs-plan-editorial")).toBeHidden();
  await expect(page.locator(".gs-plan-fit-summary h2")).toHaveText("ChatGPT Pro 200 适合谁");
  if(page.viewportSize()!.width===1280) expect((await page.locator(".gs-plan-fit").boundingBox())!.height).toBeLessThan(240);
  const original=await details.textContent();await summary.focus();await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");await expect(page.locator(".gs-plan-editorial")).toBeVisible();
  expect(await details.textContent()).toBe(original);
  await expect(page.locator(".gs-plan-editorial h2")).toContainText("适合谁");
  await expect(page.locator(".gs-plan-editorial h3")).toHaveCount(2);
  await expect(page.locator(".gs-plan-guide-links a")).toHaveCount(3);
  await expect(page.locator(".gs-plan-editorial > section > div:nth-child(2) > div").first()).toHaveCSS("box-shadow", "none");
  await expect(page.locator(".gs-plan-editorial > section > div:nth-child(2) > div").first()).toHaveCSS("flex-direction", page.viewportSize()!.width === 390 ? "column" : "row");
  await expect(page.locator(".gs-plan-guidance")).toHaveAttribute("data-has-notes", "false");
  await expect(page.locator(".gs-plan-notes")).toHaveCount(0);
  // Read both rectangles in the same frame: native focus can scroll between separate protocol calls.
  const [intro, links] = await page.evaluate(() => [".gs-plan-buy-intro", ".gs-plan-guide-links"].map(selector => {
    const r=document.querySelector(selector)!.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
  }));
  if (page.viewportSize()!.width === 390) expect(links.y).toBeGreaterThan(intro.y + intro.height - 1);
  else expect(links.x).toBeGreaterThan(intro.x + intro.width - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await summary.focus();await page.keyboard.press("Space");await expect(details).not.toHaveAttribute("open");
});

test("plan navigation uses canvas link buttons and supplemental controls follow the theme", async ({ page }) => {
  await page.goto(route);
  const nav=page.getByRole("navigation",{name:"套餐切换",exact:true});
  await expect(nav.getByRole("link")).toHaveText(["Go","Plus"]);
  await expect(page.locator('.gs-plan-details [aria-current="page"]')).toHaveText("Pro 200");
  await expect(page.locator('.gs-plan-details [aria-current="page"]')).toBeHidden();
  await expect(page.locator('.gs-plan-fit [role="tablist"]')).toHaveCount(0);
  for(const a of await nav.getByRole("link").all()) {
    expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(a).toHaveCSS("box-shadow","none");
    await expect(a).toHaveCSS("font-size","14px");await expect(a).toHaveCSS("border-radius","10px");await expect(a).toHaveCSS("padding-left","14px");
  }
  const go=nav.getByRole("link",{name:"Go",exact:true});await go.focus();
  await expect(go).toHaveCSS("outline-style","solid");await page.keyboard.press("Tab");
  await expect(nav.getByRole("link",{name:"Plus",exact:true})).toBeFocused();
  await go.focus();await page.keyboard.press("Enter");await expect(page).toHaveURL(/\/chatgpt\/go$/);
  await page.goto(route);await page.locator('.gs-plan-more > summary').click();
  const tabs=page.locator('.gs-plan-more [role="tablist"]');
  for(const label of ["收入负担","双维判断","价格位置"]) {
    const tab=tabs.getByRole("tab",{name:label,exact:true});await tab.click();
    await expect(tab).toHaveAttribute("aria-selected","true");
    await expect(tab).toHaveCSS("box-shadow","none");
    await expect(tab).toHaveCSS("white-space","nowrap");
    if(label === "收入负担") for(const name of ["最易承受","最难承受"]) {
      const sort=page.locator('.gs-plan-more').getByRole("button",{name,exact:true});await sort.click();
      await expect(sort).toHaveAttribute("aria-pressed","true");await expect(sort).toHaveCSS("box-shadow","none");
      expect((await sort.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.poll(()=>tab.evaluate(el=>{
      const probe=document.createElement('span');probe.style.background='var(--gs-accent-soft)';el.append(probe);
      const expected=getComputedStyle(probe).backgroundColor;probe.remove();return getComputedStyle(el).backgroundColor===expected;
    })).toBe(true);
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("tablet region headers align and tax text stays clear of the disclosure arrow", async ({ page }) => {
  for (const width of [768, 812, 820, 839, 840, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [route, "/zh/streaming-pricing/netflix/premium"]) {
      await page.goto(path);
      const panel = page.locator(".gs-plan-region-panel");
      await expect(panel.locator(".gs-plan-row")).toHaveCount(9);
      await page.evaluate(() => document.fonts.ready);
      const rows = await panel.evaluate(element => {
        const headers = [...element.querySelector(".gs-plan-row-heading")!.children].slice(0, 5);
        return [...element.querySelectorAll<HTMLElement>(".gs-disclosure-header")].map(button => {
          const cells = [...button.querySelector(".gs-plan-row")!.children];
          const tax = cells[4];
          const range = document.createRange();
          range.selectNodeContents(tax);
          const taxTextRight = Math.max(...[...range.getClientRects()].map(rect => rect.right));
          const taxRight = tax.getBoundingClientRect().right;
          const arrowLeft = button.querySelector(".gs-disclosure-chevron")!.getBoundingClientRect().left;
          const viewportRight = button.closest(".gs-plan-list-viewport")!.getBoundingClientRect().right;
          const columnError = Math.max(...cells.map((cell, index) => {
            const body = cell.getBoundingClientRect(), heading = headers[index].getBoundingClientRect();
            return Math.max(Math.abs(body.left - heading.left), Math.abs(body.right - heading.right));
          }));
          return { taxTextRight, taxRight, arrowLeft, viewportRight, columnError };
        });
      });
      for (const row of rows) {
        const where = `${path} at ${width}px`;
        expect(row.columnError, where).toBeLessThanOrEqual(1);
        expect(row.taxRight + 1, where).toBeLessThan(row.arrowLeft);
        expect(row.taxTextRight, where).toBeLessThanOrEqual(row.taxRight + 1);
        expect(row.taxTextRight, where).toBeLessThanOrEqual(row.viewportRight);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
});

test("keyboard focus stays inside the first and last region rows during disclosure", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(route);
  const panel = page.locator(".gs-plan-region-panel");
  const buttons = panel.locator(".gs-disclosure-header");
  await expect(buttons).toHaveCount(9);
  for (const button of [buttons.first(), buttons.last()]) {
    await button.scrollIntoViewIfNeeded();
    await page.keyboard.press("Tab");
    await button.focus();
    const disclosure = button.locator("..");
    const animated = disclosure.locator(".gs-disclosure-grid");
    const content = animated.locator(":scope > div");
    await expect(animated).toHaveCSS("transition-property", "grid-template-rows");
    await expect(animated).toHaveCSS("transition-duration", "0.22s");
    for (const [step, expanded] of [false, true, false].entries()) {
      if (step > 0) await button.press("Enter");
      await expect(button).toHaveAttribute("aria-expanded", String(expanded));
      const viewport = panel.locator(".gs-plan-list-viewport");
      await expect.poll(() => viewport.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
      const focus = await button.evaluate(element => {
        const style = getComputedStyle(element);
        const width = parseFloat(style.outlineWidth), offset = parseFloat(style.outlineOffset);
        const row = element.getBoundingClientRect();
        const clip = element.closest(".gs-plan-list-viewport")!.getBoundingClientRect();
        const outset = width + offset;
        return {
          visible: element.matches(":focus-visible") && style.outlineStyle === "solid" && width > 0,
          inset: outset <= 0,
          clipped: row.left - outset < clip.left - 1 || row.right + outset > clip.right + 1 ||
            row.top - outset < clip.top - 1 || row.bottom + outset > clip.bottom + 1,
        };
      });
      expect(focus).toEqual({ visible: true, inset: true, clipped: false });
      if (expanded) await expect(content).not.toHaveAttribute("inert");
      else await expect(content).toHaveAttribute("inert", "");
    }
    await expect(button).toHaveAttribute("aria-expanded", "false");
  }
});
