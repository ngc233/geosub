import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const fixture = require("../scripts/e2e-fixture.cjs");
const e2eDir = dirname(fileURLToPath(import.meta.url));
const readFixtureStateScript = resolve(
  e2eDir,
  "..",
  "scripts",
  "read-e2e-fixture-state.cjs",
);

function readFixtureState() {
  return JSON.parse(
    execFileSync(process.execPath, [readFixtureStateScript], {
      encoding: "utf8",
      env: process.env,
    }),
  );
}

test("visitor can move from home to an AI detail and switch language", async ({
  page,
}) => {
  await page.goto("/zh");

  const nav = page.getByRole("navigation", { name: "主导航", exact: true });
  await nav.getByRole("button", { name: "数字订阅", exact: true }).click();
  await nav.getByRole("link", { name: "AI 订阅", exact: true }).click();
  await expect(page).toHaveURL(/\/zh\/ai-pricing$/);

  const detailPath = `/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`;
  const productLink = page.locator(`a[href="${detailPath}"]`);
  await expect(productLink).toContainText(fixture.productName);
  await productLink.click();

  await expect(page).toHaveURL(new RegExp(`${detailPath}$`));
  await expect(page.locator("h1").first()).toContainText(fixture.productName);

  const language = page.getByRole("banner").getByRole("button", { name: "简体中文", exact: true });
  await language.click();
  await expect(language).toHaveAttribute("aria-expanded", "true");
  const englishPath = `/en/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`;
  await page.locator(`header a[href="${englishPath}"]`).click();

  await expect(page).toHaveURL(new RegExp(`${englishPath}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await expect(page.locator("h1").first()).toContainText(fixture.productName);
});

test("share card paints prices before artwork and exports a complete PNG on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route("**/brand/geosub-lockup-light.svg", async route => {
    await pending;
    await route.continue();
  });
  await page.goto(`/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`);
  const trigger = page.locator('[data-track-event="open_share_modal"]');
  await trigger.scrollIntoViewIfNeeded();
  const dialog = page.getByRole("dialog", { name: "分享价格图" });
  const preview = dialog.getByRole("img", { name: fixture.productName });
  const download = dialog.locator('[data-track-event="download_share_image"]');
  try {
    await trigger.click();
    await expect(preview).toBeVisible();
    expect(await preview.evaluate(el => {
      const pixels = el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
      return pixels.some((value, i) => i % 4 === 0 && value < 100 && pixels[i + 3] === 255);
    })).toBe(true);
    await expect(download).toBeDisabled();
    await expect(dialog.locator("[data-share-image]:disabled")).toHaveCount(3);
  } finally {
    release();
  }
  await expect(download).toBeEnabled();
  await expect(dialog.locator('[data-track-event="share_to_social"]').last()).toBeInViewport();
  const event = page.waitForEvent("download");
  await download.click();
  const png = await readFile(await (await event).path());
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2160, 2700]);
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test("image channels use the system share sheet or give local instructions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    window.sharedImages = [];
    window.supported = false;
    window.exportCounts = { getContext: 0, toDataURL: 0, toBlob: 0 };
    for (const method of ["getContext", "toDataURL", "toBlob"]) {
      const original = HTMLCanvasElement.prototype[method];
      HTMLCanvasElement.prototype[method] = function (...args) {
        if (this.width === 2160) window.exportCounts[method]++;
        return original.apply(this, args);
      };
    }
    Object.defineProperties(navigator, {
      canShare: { configurable: true, value: data => window.supported && data.files?.[0]?.type === "image/png" },
      share: { configurable: true, value: async ({ files }) => {
        const [file] = files;
        window.firstFile ??= file;
        const active = navigator.userActivation.isActive;
        const image = await createImageBitmap(file);
        window.sharedImages.push([file.name, file.type, image.width, image.height, active, file === window.firstFile]);
        image.close();
      } },
    });
  });
  await page.goto(`/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`);
  const trigger = page.locator("[data-share-price-trigger]");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "分享价格图" });
  const targets = dialog.locator("[data-share-image]");
  await expect(targets).toHaveCount(3);
  await expect(dialog.locator('[data-track-event="share_to_social"]')).toHaveCount(4);
  const names = ["微信", "小红书", "抖音"];
  await expect(targets.first()).toBeEnabled();
  // Unsupported channels must work even on a cold cache without drawing or encoding.
  await targets.evaluateAll(buttons => buttons.forEach(button => button.click()));
  await expect(dialog.getByText(/下载图片/)).toContainText("抖音");
  expect(await page.evaluate(() => window.exportCounts)).toEqual({ getContext: 0, toDataURL: 0, toBlob: 0 });
  await page.evaluate(() => { window.supported = true; });
  for (const [index, name] of names.entries()) {
    const button = targets.nth(index);
    await expect(button).toHaveAccessibleName(`分享到 ${name}`);
    await button.click();
    await expect.poll(() => page.evaluate(() => window.sharedImages.length)).toBe(index + 1);
  }
  const images = await page.evaluate(() => window.sharedImages);
  for (const image of images) {
    expect(image).toEqual([`${fixture.productSlug}-${fixture.planSlug}-price-card.png`, "image/png", 2160, 2700, true, true]);
  }
  expect(await page.evaluate(() => window.exportCounts)).toMatchObject({ toDataURL: 1, toBlob: 0 });
  // A slow rejection from WeChat cannot overwrite a newer selection.
  await page.evaluate(() => Object.defineProperty(navigator, "share", {
    value: () => new Promise((_, reject) => { window.rejectShare = reject; }),
  }));
  await targets.first().click();
  await page.evaluate(() => { window.supported = false; });
  await targets.nth(1).click();
  await expect(dialog.getByText(/下载图片/)).toContainText("小红书");
  await page.evaluate(() => window.rejectShare(new Error("late rejection")));
  await expect(dialog.getByText(/下载图片/)).toContainText("小红书");
  for (const [index, name] of names.entries()) {
    await targets.nth(index).click();
    await expect(dialog.getByText(/下载图片/)).toContainText(name);
    await expect(dialog.locator('[data-track-event="download_share_image"]')).toBeEnabled();
  }
  expect(await page.evaluate(() => window.sharedImages.length)).toBe(3);
  await page.keyboard.press("Escape");
  await trigger.click();
  await expect(dialog.getByText(/下载图片/)).toHaveCount(0);
});

test("share failures stay inside the dialog and allow retry without losing the plan", async ({ page }) => {
  const errors = [];
  const downloads = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("download", download => downloads.push(download.suggestedFilename()));
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (args[0] === "2d" && (
        (window.failCanvas === "preview" && this.closest("[data-share-price-card]")) ||
        (window.failCanvas === "export" && !this.isConnected && this.width === 2160)
      )) return null;
      return getContext.apply(this, args);
    };
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      if (["encode", "share"].includes(window.failCanvas) && this.width === 2160) return "data:,";
      return toDataURL.apply(this, args);
    };
  });
  await page.goto(`/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`);
  const trigger = page.locator("[data-share-price-trigger]");
  const dialog = page.getByRole("dialog", { name: "分享价格图" });
  const retry = dialog.getByRole("button", { name: /图片生成失败/ });
  const download = dialog.locator('[data-track-event="download_share_image"]');
  await page.evaluate(() => Object.defineProperties(navigator, {
    canShare: { value: () => true },
    share: { value: () => { throw new Error("Empty file reached share"); } },
  }));
  for (const stage of ["preview", "export", "encode", "share"]) {
    await page.evaluate(stage => { window.failCanvas = stage; }, stage);
    if (stage === "preview") await trigger.click();
    else {
      await page.setViewportSize({ width: 844, height: 390 });
      await dialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
      if (stage === "share") await dialog.locator("[data-share-image]").first().click();
      else await download.click();
    }
    await expect(retry).toBeFocused();
    await expect(dialog.getByText(/下载图片/)).toHaveCount(0);
    await expect(retry).toBeInViewport({ ratio: 1 });
    expect(await retry.evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })).toBe(true);
    await expect(download).toBeDisabled();
    await expect(dialog.locator("[data-share-image]:disabled")).toHaveCount(3);
    await expect(dialog.locator('[data-track-event="copy_share_link"]')).toBeEnabled();
    await page.evaluate(() => { window.failCanvas = null; });
    await retry.click();
    await expect(download).toBeEnabled();
  }
  expect(downloads).toHaveLength(0);
  const event = page.waitForEvent("download");
  await download.click();
  const file = await readFile(await (await event).path());
  expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([2160, 2700]);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(errors).toEqual([]);
});

test("manual image sharing instructions remain in view on short screens", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.goto(`/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`);
  const dialog = page.getByRole("dialog", { name: "分享价格图" });
  const decline = page.getByRole("button", { name: "拒绝统计", exact: true });
  await page.addLocatorHandler(decline, () => decline.click());
  for (const [width, height] of [[844, 390], [320, 568], [390, 568]]) {
    await page.setViewportSize({ width, height });
    await page.locator("[data-share-price-trigger]").click();
    await dialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
    for (const name of ["微信", "小红书", "抖音"]) {
      await dialog.getByRole("button", { name: `分享到 ${name}` }).click();
      const instructions = dialog.getByText(/下载图片/);
      await expect(instructions).toContainText(name);
      await expect(instructions).toBeInViewport({ ratio: 1 });
    }
    const close = dialog.getByRole("button", { name: "关闭弹窗" });
    await expect(close).toBeInViewport({ ratio: 1 });
    await close.click();
    await expect(dialog).toBeHidden();
  }
});

test.describe("price share", () => {
  // At this density the preview reaches the export cap, allowing an exact byte comparison.
  test.use({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 5, colorScheme: "light" });

  test("visitor can preview and dismiss a price share card", async ({ page }) => {
    const detailPath = `/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`;
    await page.goto(detailPath);

    const trigger = page.locator('[data-track-event="open_share_modal"]');
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "分享价格图" });
    await expect(dialog).toBeVisible();
    const preview = dialog.getByRole("img", { name: fixture.productName });
    await expect(preview).toBeVisible();
    await expect(dialog.locator("[aria-pressed], [role=status]")).toHaveCount(0);
    expect(await dialog.evaluate(el => el.matches(":modal"))).toBe(true);
    expect(await dialog.evaluate(el => getComputedStyle(el, "::backdrop").backdropFilter)).toContain("blur(");
    await expect(preview).toHaveJSProperty("width", 2160);
    await expect(preview).toHaveJSProperty("height", 2700);

    const downloadButton = dialog.locator('[data-track-event="download_share_image"]');
    await expect(downloadButton).toBeEnabled();
    const background = () => preview.evaluate(el => el.getContext("2d").getImageData(0, 0, 1, 1).data[0]);
    expect(await background()).toBeGreaterThan(200);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(background).toBeLessThan(60);
    await expect(downloadButton).toBeEnabled();
    const downloadEvent = page.waitForEvent("download");
    await downloadButton.click();
    const download = await downloadEvent;
    const png = await readFile(await download.path());
    const previewUrl = await preview.evaluate(el => el.toDataURL("image/png"));
    expect(previewUrl).toMatch(/^data:image\/png;base64,/);
    expect(png.equals(Buffer.from(previewUrl.split(",")[1], "base64"))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test("admin can log in and approve a pending observation", async ({ page }) => {
  await page.goto("/admin-login");
  await page.locator('input[name="email"]').fill(fixture.adminEmail);
  await page.locator('input[name="password"]').fill(fixture.adminPassword);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto(`/admin/review?q=${fixture.productSlug}`);
  const productSummary = page
    .getByRole("heading", { name: fixture.productName, exact: true })
    .locator("xpath=ancestor::summary[1]");
  const productDetails = productSummary.locator("xpath=parent::details");
  await expect(productDetails).toBeVisible();
  if ((await productDetails.getAttribute("open")) === null) {
    await productSummary.click();
  }
  await expect(productDetails).toHaveAttribute("open", "");

  const observationInput = page.locator(
    `input[name="id"][value="${fixture.observationId}"]`,
  );
  await expect(observationInput.first()).toBeAttached();

  const overrideDetails = observationInput
    .last()
    .locator("xpath=ancestor::details[1]");
  await overrideDetails.locator("summary").click();
  const approveButton = observationInput
    .last()
    .locator("xpath=ancestor::form[1]")
    .getByRole("button", { name: "覆盖入库", exact: true });
  await approveButton.focus();
  await expect(approveButton).toBeFocused();
  await approveButton.click();

  await expect.poll(readFixtureState).toEqual({
    observation_status: "approved",
    published_region_count: 1,
  });
  await page.reload();
  await expect(observationInput).toHaveCount(0);
});

test("a country click opens persistent price details while the map remains pannable", async ({ page }) => {
  await page.goto(`/fr/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`);
  const map = page.locator("[data-detail-geo-pricing]");
  await map.scrollIntoViewIfNeeded();
  const country = page.locator('[data-detail-map-country="US"]');
  await expect(country).toBeVisible();
  const point = await country.evaluate((path) => {
    const box = path.getBBox();
    for (let y = 0.1; y < 1; y += 0.1) for (let x = 0.1; x < 1; x += 0.1) {
      const local = new DOMPoint(box.x + box.width * x, box.y + box.height * y);
      if (!path.isPointInFill(local)) continue;
      const screen = local.matrixTransform(path.getScreenCTM());
      if (document.elementFromPoint(screen.x, screen.y) === path) return { x: screen.x, y: screen.y };
    }
    throw new Error("No accessible country shape point");
  });
  await page.mouse.click(point.x, point.y);
  const selection = page.locator("[data-detail-map-selection]");
  await expect(selection.getByRole("button")).toBeVisible();
  await expect(selection).toContainText("États-Unis");
  await page.mouse.move(point.x + 40, point.y + 40);
  await expect(selection.getByRole("button")).toBeVisible();
  await selection.getByRole("button").click();
  await expect(selection).toBeHidden();
  const geometry = country.locator("..");
  const before = await geometry.getAttribute("transform");
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 35, point.y + 15, { steps: 5 });
  await page.mouse.up();
  await expect(geometry).not.toHaveAttribute("transform", before);
});
