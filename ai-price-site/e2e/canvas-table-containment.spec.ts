import { expect, test, type Page } from "@playwright/test";
import { registerChatGptFixture } from "./helpers/chatgpt-fixture";

registerChatGptFixture();

async function expectContained(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const { viewport, root, body } = await page.evaluate(() => ({
    viewport: window.innerWidth,
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(root).toBeLessThanOrEqual(viewport);
  expect(body).toBeLessThanOrEqual(viewport);
}

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`Canvas tables at ${width}px in ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 390 ? 844 : 720 }, colorScheme });

      for (const locale of ["zh", "en"]) {
        test(`${locale} ChatGPT keeps scrolling inside the matrix`, async ({ page }) => {
          await page.goto(`/${locale}/ai-pricing/chatgpt`);
          const scroller = page.locator(".gs-overview-matrix > .gs-overflow-table-scroll");
          const table = scroller.locator(":scope > table");
          await expect(table).toBeVisible();
          await expectContained(page);
          for (const selector of [".gs-product-content h1", ".gs-product-conclusion", ".gs-product-plan", ".gs-ip-pricing-strip"]) {
            const blocks = page.locator(selector);
            await expect(blocks.first()).toBeVisible();
            for (const block of await blocks.all()) {
              const rect = await block.evaluate((el) => el.getBoundingClientRect().toJSON());
              expect(rect.left).toBeGreaterThanOrEqual(0);
              expect(rect.right).toBeLessThanOrEqual(width);
            }
          }

          const layers = await table.evaluate((el) => {
            let count = 0;
            for (let node: Element | null = el; node; node = node.parentElement) {
              if (["auto", "scroll"].includes(getComputedStyle(node).overflowX)) count++;
            }
            return count;
          });
          expect(layers).toBe(1);
          const range = await scroller.evaluate((el) => el.scrollWidth - el.clientWidth);
          if (width === 390) expect(range).toBeGreaterThan(0);
          await scroller.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: "smooth" }));
          await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeCloseTo(range, 0);
          const link = table.locator("td:last-child a").first();
          await expect(link).toHaveText(locale === "zh" ? "查看明细" : "Compare");
          const bounds = await scroller.evaluate((el) => el.getBoundingClientRect().toJSON());
          const cell = await link.evaluate((el) => el.closest("td")!.getBoundingClientRect().toJSON());
          expect(cell.left).toBeGreaterThanOrEqual(bounds.left);
          expect(cell.right).toBeLessThanOrEqual(Math.min(bounds.right, width));
          await link.click({ trial: true });
        });
      }

      test("IP guide keeps the wide table inside the article", async ({ page }) => {
        await page.goto("/zh/guides/claude-ban-ip");
        const wrap = page.locator(".gs-guide-prose .gs-ip-table-wrap");
        await expect(wrap.locator(":scope > table")).toBeVisible();
        await expectContained(page);
        const sizes = await wrap.evaluate((el) => ({
          client: el.clientWidth,
          scroll: el.scrollWidth,
          right: el.getBoundingClientRect().right,
          prose: el.closest(".gs-guide-prose")!.getBoundingClientRect().right,
        }));
        expect(sizes.right).toBeLessThanOrEqual(sizes.prose);
        if (width === 390) expect(sizes.scroll).toBeGreaterThan(sizes.client);
        if (width === 1280) {
          const article = await page.locator(".gs-guide-article").boundingBox();
          const sidebar = await page.locator(".gs-guide-side").boundingBox();
          expect(article!.x + article!.width).toBeLessThanOrEqual(sidebar!.x);
        }
      });
    });
  }
}
