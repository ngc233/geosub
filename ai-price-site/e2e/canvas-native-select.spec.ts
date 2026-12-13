import { expect, test } from "@playwright/test";

for (const width of [1280, 390]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`Canvas contact and currency selects preserve keyboard focus at ${width} in ${colorScheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/zh/contact");
      const category = page.locator('#contact-form select[name="category"]');
      await expect(category).toHaveAttribute("data-gs-ui", "select");
      await expect(page.locator("#contact-form .gs-field select")).toHaveCount(0);
      await expect(category).toHaveCSS("appearance", "none");
      await expect(category).toHaveCSS("color-scheme", colorScheme);
      await expect(category).toHaveCSS("background-image", /image\/svg\+xml/);
      await expect(category).toHaveCSS("padding-right", "36px");
      const height = await category.evaluate((select) => select.getBoundingClientRect().height);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(height).toBeLessThanOrEqual(48);

      await category.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(category).toBeFocused();
      await expect(category).toHaveCSS("outline-style", "solid");
      await expect(category).toHaveCSS("outline-width", "3px");
      await expect(category).toHaveCSS("outline-offset", "2px");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

      await page.goto("/zh/tools/currency-converter");
      const boxes = page.locator(".gs-converter-select-box");
      await expect(boxes).toHaveCount(2);
      for (const box of await boxes.all()) {
        const control = box.locator("select");
        await expect(control).toHaveCSS("opacity", "0");
        const surface = await box.evaluate((element) => getComputedStyle(element).backgroundColor);
        expect(surface).not.toBe("rgba(0, 0, 0, 0)");
        await expect(control).toHaveCSS("background-color", surface);
        await control.focus();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await expect(control).toBeFocused();
        await expect(box).toHaveCSS("outline-width", "3px");
        await expect(box).toHaveCSS("outline-style", "solid");
      }
    });
  }
}
