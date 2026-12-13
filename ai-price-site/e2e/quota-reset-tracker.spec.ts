import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { quotaKey, readState, seeds } from "../lib/quota-reset-tracker";
const fixture = createRequire(process.cwd() + "/package.json")(
  "./scripts/e2e-fixture.cjs",
);
function measureContrast() {
  const ctx = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true })!;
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
          n +
          [0.2126, 0.7152, 0.0722][i] *
            (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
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
    if (
      !Array.from(range.getClientRects()).some(
        (r) => r.width > 0 && r.height > 0,
      )
    )
      continue;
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
    const slider = el
      .closest(".gs-segments")
      ?.querySelector(".gs-segment-slider");
    if (slider && covers(slider))
      bg = over(color(getComputedStyle(slider).backgroundColor), bg);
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
for (const locale of ["zh", "en"])
  for (const tool of ["codex", "antigravity"]) {
    const path = `/${locale}/tools/${tool}-reset`;
    for (const width of [390, 1280])
      for (const colorScheme of ["light", "dark"] as const) {
        test(`${path} ${width} ${colorScheme}`, async ({ page }, info) => {
          const errors: string[] = [];
          page.on("pageerror", (e) => errors.push(e.message));
          page.on("console", (m) => {
            if (/hydration|did not match|react error #418/i.test(m.text()))
              errors.push(m.text());
          });
          await page
            .context()
            .addCookies([
              {
                url: "http://127.0.0.1:3100",
                name: "geosub_analytics_consent",
                value: "denied." + Math.floor(Date.now() / 1000),
              },
            ]);
          await page.setViewportSize({
            width,
            height: width === 390 ? 844 : 720,
          });
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          expect((await page.goto(path))?.status()).toBe(200);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          await expect(page.locator("h1")).toHaveCount(1);
          const size = await page.evaluate(() => ({
            overflow: Math.max(
              0,
              document.documentElement.scrollWidth - innerWidth,
            ),
            short: [
              ...document.querySelectorAll(
                ".gs-quota-reset :is(button,input,a)",
              ),
            ]
              .filter(
                (e) =>
                  e.checkVisibility() && e.getBoundingClientRect().height < 44,
              )
              .map((e) => e.outerHTML.slice(0, 130)),
          }));
          const rows = await page.evaluate(measureContrast);
          const file = info.outputPath("tracker.png");
          await page.screenshot({ path: file, fullPage: true });
          if (process.env.QUOTA_EVIDENCE)
            await page.screenshot({
              path: `${process.env.QUOTA_EVIDENCE}/${locale}-${tool}-${width}-${colorScheme}.png`,
              fullPage: true,
            });
          console.log(
            path,
            width,
            colorScheme,
            size,
            "contrast",
            Math.min(...rows.map((r) => r.ratio)),
            rows.length,
          );
          expect(size).toEqual({ overflow: 0, short: [] });
          expect(rows.length).toBeGreaterThan(10);
          expect(rows.filter((r) => r.ratio < 4.5)).toEqual([]);
          expect(errors).toEqual([]);
        });
      }
    test(path + " server HTML and metadata", async ({ browser }) => {
      const page = await browser.newPage({ javaScriptEnabled: false });
      try {
        expect((await page.goto(path))?.status()).toBe(200);
        await expect(page.locator(".gs-quota-reset article")).toContainText(
          seeds.find((s) => s.tool === tool)!.title[locale as "zh" | "en"],
        );
        await expect(page.locator(".gs-quota-reset dl dt")).toHaveCount(4);
        await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
          "href",
          new RegExp(path + "$"),
        );
        for (const lang of ["zh", "en", "x-default"])
          await expect(
            page.locator(`link[hreflang="${lang}"]`),
          ).toHaveAttribute(
            "href",
            new RegExp(
              "/" +
                (lang === "zh" ? "zh" : "en") +
                "/tools/" +
                tool +
                "-reset$",
            ),
          );
        await expect(page.locator("meta[name=robots]")).toHaveAttribute(
          "content",
          /noindex,\s*follow/,
        );
      } finally {
        await page.close();
      }
    });
  }
test("persistent local timer, keyboard filtering, navigation and clipboard", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/zh/tools/codex-reset");
  const root = page.locator(".gs-quota-reset");
  await root.getByText("+5h").click();
  await expect(root.getByRole("timer")).toHaveText(/05 : 00 : 00|04 : 59/);
  await page.reload();
  await expect(root.getByText("修改")).toBeVisible();
  await root.getByText("修改").click();
  await root.locator("[name=minutes]").fill("25");
  await root.getByText("开始").click();
  await expect(root.getByRole("timer")).toHaveText(/00 : 2[45]/);
  await root.getByText("复制 /usage").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("/usage");
  await root.getByRole("button", { name: "重置券" }).press("Enter");
  await root.getByText("重置筛选").press("Space");
  await expect(root.locator("article")).toBeVisible();
  await root.getByText("Google Antigravity", { exact: true }).click();
  await expect(page).toHaveURL(/antigravity-reset$/);
  await expect(root.getByRole("timer")).toHaveText("-- : -- : --");
  await root.getByText("复制 agy usage --json").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("agy usage --json");
  await root.getByText("OpenAI Codex", { exact: true }).click();
  await root.getByText("清除").click();
  await page.reload();
  await expect(root.getByText("+5h")).toBeVisible();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("geosub_quota_timer_v1:codex"),
    ),
  ).toBeNull();
});

test.describe("isolated quota review", () => {
  const id = randomUUID();
  let db: Client | undefined;
  test.afterAll(async () => {
    if (!db) return;
    try {
      await db.query(
        "delete from audit_logs where target_id=$1 and target_type='site_settings'",
        [id],
      );
      await db.query(
        "delete from site_settings where id=$1 and setting_key=$2",
        [id, quotaKey],
      );
      expect(
        (
          await db.query(
            "select id from audit_logs where target_id=$1 union all select id from site_settings where id=$1",
            [id],
          )
        ).rows,
      ).toEqual([]);
    } finally {
      await db.end();
    }
  });
  test("publish, approve a revised draft, withdraw and restore", async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(75000);
    const url = new URL(process.env.DATABASE_URL!);
    expect(["127.0.0.1", "localhost"]).toContain(url.hostname);
    expect(url.pathname).toMatch(/_e2e$/);
    expect(new URL(baseURL!).hostname).toBe("127.0.0.1");
    db = new Client({ connectionString: url.href });
    await db.connect();
    const state = readState();
    const draft = {
      ...seeds[0],
      id: "test-draft",
      title: { zh: "候选样本", en: "Test candidate" },
    };
    state.candidates.push({
      candidateId: "fixture",
      status: "pending",
      draft,
      evidenceQuote: "Test only",
      detectedAtUtc: new Date().toISOString(),
    });
    await db.query(
      "insert into site_settings(id,setting_key,group_name,label,value_text,is_public,updated_at) values($1,$2,'tools','test',$3,false,now())",
      [id, quotaKey, JSON.stringify(state)],
    );
    await page.goto("/admin-login");
    await page.locator('input[name="email"]').fill(fixture.adminEmail);
    await page.locator('input[name="password"]').fill(fixture.adminPassword);
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/quota-resets");
    const form = page.locator("form").filter({ hasText: "发布事件" });
    for (const [key, value] of Object.entries({
      id: "test-manual",
      tiers: "Plus",
      announcedAtUtc: "2026-01-01",
      titleZh: "手动测试",
      titleEn: "Manual test",
      summaryZh: "测试摘要",
      summaryEn: "Fixture",
      scopeNoteZh: "仅测试",
      scopeNoteEn: "Fixture only",
      sources: "https://example.invalid/",
    }))
      await form.locator("[name=" + key + "]").fill(value);
    await form.getByText("发布事件").click();
    await expect(form.getByRole("alert")).toBeVisible();
    await expect(form.locator("[name=titleZh]")).toHaveValue("手动测试");
    await form.locator("[name=sources]").fill(draft.sources[0].url);
    await form.getByText("发布事件").click();
    const published = page.locator("form").filter({ hasText: "手动测试" });
    await expect(published.getByText("归档")).toBeVisible();
    const pending = page.locator("form").filter({ hasText: "批准发布" });
    await pending.locator("[name=titleZh]").fill("审核修改");
    await pending.getByText("批准发布").click();
    const approved = page.locator("form").filter({ hasText: "审核修改" });
    await expect(approved.getByText("归档")).toBeVisible();
    async function check(visible: boolean) {
      for (const lang of ["zh", "en"]) {
        const res = await request.get("/" + lang + "/tools/codex-reset");
        expect(res.status()).toBe(200);
        const body = await res.text();
        for (const name of lang === "zh"
          ? ["手动测试", "审核修改"]
          : ["Manual test", "Test candidate"])
          expect(body.includes(name)).toBe(visible);
        expect(body).not.toContain("Test only");
      }
    }
    await check(true);
    for (const row of [published, approved]) {
      await row.getByText("归档", { exact: true }).click();
      await expect(row.getByText("恢复")).toBeVisible();
    }
    await check(false);
    await approved.getByText("恢复").click();
    await expect(approved.getByText("归档", { exact: true })).toBeVisible();
    const logs = await db.query(
      "select action,new_value->>'eventId' as event from audit_logs where target_id=$1 order by created_at",
      [id],
    );
    expect(logs.rows.map((r) => [r.action, r.event])).toEqual([
      ["quota_reset_publish", "test-manual"],
      ["quota_reset_approve", "test-draft"],
      ["quota_reset_archive", "test-manual"],
      ["quota_reset_archive", "test-draft"],
      ["quota_reset_restore", "test-draft"],
    ]);
  });
});
