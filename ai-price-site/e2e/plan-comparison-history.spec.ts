import { expect, test } from "@playwright/test";
import { registerChatGptFixture } from "./helpers/chatgpt-fixture";

registerChatGptFixture({ mixedPrices: true });
const plus = "/zh/ai-pricing/chatgpt/plus";

test("back restores a filtered or deep disclosure but a fresh link resets the table", async ({ page }) => {
  await page.goto(plus, { waitUntil: "networkidle" });
  const rows = page.locator(".gs-plan-list-viewport .gs-plan-row");
  const search = page.locator(".gs-plan-search input");
  const go = page.locator('.gs-plan-keycap[href$="/go"]');
  const enterPlus = page.locator('.gs-plan-keycap[href$="/plus"]');
  for (const deep of [false, true]) {
    await expect(rows).toHaveCount(9);
    await expect(search).toHaveValue("");
    if (deep) {
      await page.locator(".gs-plan-table-footer button").click();
    } else {
      await search.fill("JP");
      await expect(rows).toHaveCount(1);
    }
    const row = rows.nth(deep ? 11 : 0);
    const code = await row.getAttribute("data-country");
    const button = row.locator("xpath=..");
    await row.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await go.click();
    await page.waitForURL("**/chatgpt/go");
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(plus + "$"));
    await expect(search).toHaveValue(deep ? "" : "JP");
    await expect(row).toHaveAttribute("data-country", code!);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(row).toBeInViewport();
    await page.goForward();
    await page.waitForURL("**/chatgpt/go");
    await enterPlus.click();
    await expect(rows).toHaveCount(9);
    await expect(search).toHaveValue("");
    await expect(page.locator(".gs-plan-list-viewport [data-open=true]")).toHaveCount(0);
  }
});
