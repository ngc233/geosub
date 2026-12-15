import { expect, test } from "@playwright/test";
import { spawn } from "node:child_process";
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
            if (
              m.type() === "error" ||
              /hydration|did not match|react error #418/i.test(m.text())
            )
              errors.push(m.text());
          });
          await page.context().addCookies([
            {
              url: "http://127.0.0.1:3100",
              name: "geosub_analytics_consent",
              value: "denied." + Math.floor(Date.now() / 1000),
            },
          ]);
          await page.setViewportSize({
            width,
            height: width === 390 ? 844 : 800,
          });
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          expect((await page.goto(path))?.status()).toBe(200);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          await expect(page.locator("h1")).toHaveCount(1);
          const root = page.locator(".gs-quota-reset");
          await expect(root.locator(".qr-hero dl dt")).toHaveCount(5);
          await expect(
            root.locator(".qr-hero nav [aria-current=page]"),
          ).toHaveAttribute("href", path);
          await expect(root.locator(".qr-preview a")).toHaveAttribute(
            "href",
            /^https:\/\/x\.com\//,
          );
          await expect(root.locator("#qr-all")).toBeHidden();
          await expect(root.locator(".qr-price")).toHaveAttribute(
            "href",
            new RegExp(
              "/" +
                locale +
                "/ai-pricing/" +
                (tool === "codex" ? "chatgpt" : "gemini"),
            ),
          );
          for (const [a, b] of [
            [".qr-history", ".qr-month"],
            [".qr-news", ".qr-timer"],
          ]) {
            const left = await root.locator(a).boundingBox(),
              right = await root.locator(b).boundingBox();
            expect(left).not.toBeNull();
            expect(right).not.toBeNull();
            if (width === 390)
              expect(left!.y + left!.height).toBeLessThanOrEqual(right!.y + 1);
            else
              expect(left!.x + left!.width).toBeLessThanOrEqual(right!.x + 1);
          }
          const size = await page.evaluate(() => ({
            overflow: Math.max(
              0,
              document.documentElement.scrollWidth - innerWidth,
              document.body.scrollWidth - innerWidth,
            ),
            short: [
              ...document.querySelectorAll(
                ".gs-quota-reset :is(button,input,a,summary)",
              ),
            ]
              .filter(
                (e) =>
                  e.checkVisibility() &&
                  (e.getBoundingClientRect().height < 44 ||
                    e.getBoundingClientRect().width < 44),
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
          const rail = page.locator(".qr-rail button");
          await rail.first().click();
          await expect(rail.first()).toHaveAttribute("aria-pressed", "true");
          const next = page.getByRole("button", {
            name: locale === "zh" ? "下个月" : "Next month",
          });
          await next.click();
          await expect(rail.nth(1)).toHaveAttribute("aria-pressed", "true");
          await page
            .getByRole("button", {
              name: locale === "zh" ? "上个月" : "Previous month",
            })
            .click();
          await page.locator(".qr-grid button").first().click();
          const card = page.locator("article[data-highlight=true]");
          await expect(card).toBeInViewport();
          expect(
            (await page.evaluate(measureContrast)).filter((r) => r.ratio < 4.5),
          ).toEqual([]);
          await rail.last().click();
          await card.getByRole("button").click();
          await expect(
            page.locator(".qr-grid button[data-highlight=true]"),
          ).toBeInViewport();
          await expect(rail.first()).toHaveAttribute("aria-pressed", "true");
          await page.locator(".gs-quota-reset summary").nth(1).click();
          await expect(
            page.locator(".gs-quota-reset details").nth(1),
          ).toHaveAttribute("open", "");
          expect(errors).toEqual([]);
        });
      }
    test(path + " server HTML and metadata", async ({ browser }) => {
      const page = await browser.newPage({ javaScriptEnabled: false });
      try {
        expect((await page.goto(path))?.status()).toBe(200);
        const name = tool === "codex" ? "OpenAI Codex" : "Google Antigravity";
        const title =
          name + (locale === "zh" ? " 额度重置追踪" : " quota reset tracker");
        await expect(page.locator("h1")).toHaveText(title);
        await expect(page).toHaveTitle(title + " - GeoSub");
        await expect(page.locator("#qr-all article")).toHaveCount(
          seeds.filter((e) => e.tool === tool).length,
        );
        await expect(page.locator(".qr-price")).toHaveAttribute(
          "href",
          new RegExp(
            "/" +
              locale +
              "/ai-pricing/" +
              (tool === "codex" ? "chatgpt" : "gemini") +
              "(/|$)",
          ),
        );
        await expect(
          page
            .locator(".gs-quota-reset article")
            .filter({
              hasText: seeds.find((s) => s.tool === tool)!.title[
                locale as "zh" | "en"
              ],
            })
            .first(),
        ).toContainText(
          seeds.find((s) => s.tool === tool)!.title[locale as "zh" | "en"],
        );
        await expect(page.locator(".gs-quota-reset summary")).toHaveCount(
          tool === "codex" ? 6 : 4,
        );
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
test("instant platform switch and history stay local", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/zh/tools/codex-reset");
  const root = page.locator(".gs-quota-reset");
  const rail = root.locator(".qr-rail");
  const latest = rail.locator("button").last();
  // A working month button proves hydration even in a UTC browser.
  await rail.locator("button").first().click();
  await expect(rail.locator("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await root.locator("[aria-controls=qr-all]").click();
  await root.getByRole("button", { name: /^重置券 ·/ }).click();
  const requests: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.includes("/tools/"))
      requests.push(req.method() + " " + req.resourceType());
  });
  const link = root.getByRole("link", { name: "Google Antigravity" });
  await expect(link).toHaveAttribute("data-route-progress", "off");
  await expect(link).toHaveAttribute("href", "/zh/tools/antigravity-reset");
  await link.evaluate((el) => {
    el.addEventListener(
      "click",
      () => {
        performance.mark("switch-start");
        requestAnimationFrame(() => {
          if (
            document
              .querySelector("h1")
              ?.textContent?.includes("Antigravity") &&
            document
              .querySelector(".qr-price")
              ?.getAttribute("href")
              ?.includes("/gemini")
          ) {
            performance.measure("switch-frame", "switch-start");
          }
        });
      },
      { capture: true, once: true },
    );
  });
  const check = async (tool: "codex" | "antigravity") => {
    const path = "/tools/" + tool + "-reset";
    const codex = tool === "codex";
    const title =
      (codex ? "OpenAI Codex" : "Google Antigravity") + " 额度重置追踪";
    await expect(page).toHaveURL("/zh" + path);
    await expect(root.locator("h1")).toHaveText(title);
    await expect(page).toHaveTitle(title + " - GeoSub");
    await expect(root.locator(".qr-hero")).toContainText(
      (codex ? "Codex" : "Antigravity") + " 今天重置了吗？",
    );
    await expect(latest).toHaveAttribute("aria-pressed", "true");
    await expect(root.locator(".qr-grid")).toBeVisible();
    await expect(root.locator("#qr-all")).toBeHidden();
    await expect(root.locator("#qr-all article")).toHaveCount(
      seeds.filter((e) => e.tool === tool).length,
    );
    await expect(root.locator(".qr-faq details")).toHaveCount(codex ? 6 : 4);
    await expect(root.locator(".qr-price")).toHaveAttribute(
      "href",
      codex ? /\/chatgpt/ : /\/gemini/,
    );
    await expect(
      page.locator(".gs-desktop-language a[hreflang=en]"),
    ).toHaveAttribute("href", "/en" + path);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
      "href",
      new RegExp("/zh" + path + "$"),
    );
    for (const lang of ["zh", "en", "x-default"]) {
      await expect(
        page.locator('link[hreflang="' + lang + '"]'),
      ).toHaveAttribute(
        "href",
        new RegExp((lang === "zh" ? "/zh" : "/en") + path + "$"),
      );
    }
    expect(requests).toEqual([]);
  };
  await link.click();
  await check("antigravity");
  const ms = await page.evaluate(
    () => performance.getEntriesByName("switch-frame")[0]?.duration,
  );
  expect(ms).toBeLessThan(100);
  await page.goBack();
  await check("codex");
  await page.goForward();
  await check("antigravity");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() =>
        rail.evaluate((el) => {
          const col = el.firstElementChild!.getBoundingClientRect().width;
          return [
            el.clientWidth / col,
            el.scrollLeft % col,
            el.scrollWidth - el.clientWidth - el.scrollLeft,
          ];
        }),
      )
      .toEqual([6, 0, 0]);
  }
  expect(requests).toEqual([]);
  console.log("quota-switch", JSON.stringify({ ms, requests }));
  await info.attach("switch.json", {
    body: JSON.stringify({ ms, requests }),
    contentType: "application/json",
  });
});

test("persistent local timer, keyboard filtering, navigation and clipboard", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/zh/tools/codex-reset");
  const root = page.locator(".gs-quota-reset");
  await expect(root.getByRole("timer")).toHaveCount(0);
  await root.getByText("自定义时长").click();
  await root.getByText("取消").click();
  await root.getByText("+5h").click();
  await expect(root.getByRole("timer")).toHaveText(/05 : 00 : 00|04 : 59/);
  await page.reload();
  await expect(root.getByText("修改")).toBeVisible();
  await root.getByText("修改").click();
  await root.locator("[name=minutes]").fill("25");
  await root.getByText("开始").click();
  await expect(root.getByRole("timer")).toHaveText(/00 : 2[45]/);
  await root.getByRole("button", { name: "复制 /usage" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("/usage");
  await root.locator("[aria-controls=qr-all]").click();
  await root.getByRole("button", { name: "重置券" }).press("Enter");
  await expect(root.locator("article").first()).toContainText("重置券");
  await root.getByRole("button", { name: /全部/ }).press("Space");
  await expect(root.locator("article").first()).toBeVisible();
  await root.getByText("Google Antigravity", { exact: true }).click();
  await expect(page).toHaveURL(/antigravity-reset$/);
  await expect(root.getByRole("timer")).toHaveCount(0);
  await root.locator("[aria-controls=qr-all]").click();
  await root.getByRole("button", { name: "重置券" }).press("Enter");
  await root.getByText("重置筛选").press("Space");
  await root.getByRole("button", { name: "复制 agy usage --json" }).click();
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
    // Mock only in a short-lived second Next process. No test switch in production.
    const fake = "https://x.com/OpenAI/status/2131602423676641489";
    const script = `const real=globalThis.fetch;
    globalThis.fetch=(input,init)=>String(input.url??input).startsWith("https://publish.x.com/oembed?")?
    Promise.resolve(Response.json({url:"${fake}",author_url:"https://x.com/OpenAI",author_name:"OpenAI",html:"<p>Fixture quota reset confirmed.</p>"})):real(input,init)`;
    const server = await isolatedServer(3117, script);
    try {
      await page.goto("http://127.0.0.1:3117/admin/quota-resets");
      await page.locator("input[name=url]").fill(fake);
      await page.getByRole("button", { name: "拉取入审" }).click();
      const candidate = page.locator("form").filter({ hasText: "批准发布" });
      await expect(
        page.getByText("Fixture quota reset confirmed."),
      ).toBeVisible();
      const checkPublic = async () =>
        (
          await request.get("http://127.0.0.1:3117/zh/tools/codex-reset")
        ).text();
      expect(await checkPublic()).not.toContain(
        "Fixture quota reset confirmed.",
      );
      for (const [key, value] of Object.entries({
        titleZh: "入审测试",
        titleEn: "Reviewed post",
        scopeNoteZh: "测试账户",
        scopeNoteEn: "Fixture",
        summaryZh: "已确认",
        summaryEn: "Confirmed",
      }))
        await candidate.locator("[name=" + key + "]").fill(value);
      await candidate.getByText("批准发布").click();
      await expect(page.getByText(/入审测试/)).toBeVisible();
      expect(await checkPublic()).toContain("Fixture quota reset confirmed.");
    } finally {
      server.kill();
    }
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
      ["quota_reset_import_x", "x-2131602423676641489"],
      ["quota_reset_approve", "x-2131602423676641489"],
    ]);
  });
});
async function isolatedServer(port: number, script?: string) {
  const cli = createRequire(process.cwd() + "/package.json").resolve(
    "next/dist/bin/next",
  );
  const env = script
    ? process.env
    : {
        ...process.env,
        DATABASE_URL: "postgresql://localhost:1/offline_e2e",
        ADMIN_DATABASE_URL: "postgresql://localhost:1/offline_e2e",
      };
  const child = spawn(
    process.execPath,
    [
      ...(script
        ? [
            "--import",
            "data:text/javascript;base64," +
              Buffer.from(script).toString("base64"),
          ]
        : []),
      cli,
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    { env, stdio: "inherit" },
  );
  try {
    await expect
      .poll(
        async () => {
          try {
            return (await fetch("http://127.0.0.1:" + port + "/admin-login"))
              .status;
          } catch {
            return 0;
          }
        },
        { timeout: 20000 },
      )
      .toBe(200);
    return child;
  } catch (e) {
    child.kill();
    throw e;
  }
}
test("offline tracker keeps history and product fallback", async ({
  request,
}) => {
  const server = await isolatedServer(3118);
  try {
    const res = await request.get(
      "http://127.0.0.1:3118/en/tools/antigravity-reset",
    );
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain('href="/en/ai-pricing/gemini"');
  } finally {
    server.kill();
  }
});
