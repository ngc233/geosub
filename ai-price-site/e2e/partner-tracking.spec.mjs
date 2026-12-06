import { expect, test } from "@playwright/test";
import fixture from "../scripts/e2e-fixture.cjs";

async function expectLosAngelesAd(link, placement) {
  await expect(link).toHaveAccessibleName(/洛杉矶套餐.*¥5/);
  await expect(link).toHaveAttribute("rel", /\bsponsored\b/);
  const url = new URL(await link.getAttribute("href"));
  expect(url.origin).toBe("https://ppyh.net");
  expect(url.hash).toBe("#/shop?region=us-la&mode=shared");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    coupon: "geosub5",
    utm_source: "geosub",
    utm_medium: "partner",
    utm_campaign: "native_vpn",
    utm_content: placement,
  });
}

test.describe("partner click & visible impression tracking", () => {
  test("tracks cookieless clicks, consented clicks, auxclick, keyboard Enter, and deduplicated visible impressions without hitting external partner host", async ({
    page,
    context,
  }) => {
    const partnerClicks = [];
    const partnerImpressions = [];
    const consentedEvents = [];

    // Block all outbound navigation to the real partner site
    await context.route("https://ppyh.net/**", async (route) => {
      await route.fulfill({ status: 200, contentType: "text/plain", body: "intercepted" });
    });

    // Mock IP check API so verdict CTA is deterministically visible (high risk)
    await page.route("**/api/ip-check*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          checkedAt: "2026-12-06T08:00:00.000Z",
          intelligence: {
            ip: "143.198.10.20",
            ipVersion: "IPv4",
            country: "United States",
            countryCode: "US",
            city: "Los Angeles",
            timezone: "America/Los_Angeles",
            asn: "AS14061",
            org: "DigitalOcean, LLC",
            isp: "DigitalOcean, LLC",
            isHosting: true,
            isProxy: true,
            isMobile: false,
            source: "mock",
            intelligenceAvailable: true,
          },
          assessment: {
            networkType: "datacenter",
            networkTypeLabelZh: "公共云机房",
            networkTypeLabelEn: "Public Cloud Datacenter",
            riskLevel: "high",
            riskLabelZh: "高风险",
            riskLabelEn: "High Risk",
            score: 85,
            timezoneConsistent: true,
            summaryZh: "测试用高风险机房出口。",
            summaryEn: "Mock high risk datacenter exit.",
            scenarios: [
              { id: "ai", status: "warning", labelZh: "高风险", labelEn: "High Risk" },
              { id: "payment", status: "warning", labelZh: "高风险", labelEn: "High Risk" },
              { id: "streaming", status: "caution", labelZh: "受限", labelEn: "Limited" },
            ],
          },
        }),
      });
    });

    await page.route("**/api/partner-clicks", async (route) => {
      partnerClicks.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });

    await page.route("**/api/partner-impressions", async (route) => {
      partnerImpressions.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });

    await page.route("**/api/events", async (route) => {
      try {
        consentedEvents.push(route.request().postDataJSON());
      } catch {
        // ignore non-json beacons
      }
      await route.fulfill({ status: 204 });
    });

    // 1. Unconsented visit to /zh/ip-check
    await page.goto("/zh/ip-check", { waitUntil: "domcontentloaded" });

    const verdictLink = page.locator('a[data-track-placement="ip_check_verdict"]');
    const bottomLink = page.locator('a[data-track-placement="ip_check_bottom"]');
    await expect(verdictLink).toBeVisible();
    await expect(bottomLink).toBeVisible();

    await expectLosAngelesAd(verdictLink, "ip_check_verdict");
    await expectLosAngelesAd(bottomLink, "ip_check_bottom");

    // Visible impression: wait > 1.1s while visible
    await verdictLink.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    const verdictImpressionsAfterFirstDwell = partnerImpressions.filter(
      (item) => item.placement === "ip_check_verdict",
    ).length;
    expect(verdictImpressionsAfterFirstDwell).toBe(1);

    // Scroll away and back: must NOT double-count in same page visit
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(200);
    await verdictLink.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    expect(
      partnerImpressions.filter((item) => item.placement === "ip_check_verdict").length,
    ).toBe(1);

    // Unconsented left click -> cookieless +1, consented click_affiliate +0
    const [popup1] = await Promise.all([
      context.waitForEvent("page"),
      verdictLink.click(),
    ]);
    await popup1.close();
    await expect.poll(() => partnerClicks.length).toBe(1);
    expect(partnerClicks[0].placement).toBe("ip_check_verdict");
    expect(
      consentedEvents.filter((e) => e?.eventKey === "click_affiliate").length,
    ).toBe(0);

    // Middle click (auxclick button=1) -> cookieless +1 (total 2)
    await verdictLink.dispatchEvent("auxclick", { button: 1, bubbles: true });
    await expect.poll(() => partnerClicks.length).toBe(2);

    // Keyboard Enter -> cookieless +1 (total 3)
    const [popup2] = await Promise.all([
      context.waitForEvent("page"),
      (async () => {
        await bottomLink.focus();
        await page.keyboard.press("Enter");
      })(),
    ]);
    await popup2.close();
    await expect.poll(() => partnerClicks.length).toBe(3);
    expect(partnerClicks[2].placement).toBe("ip_check_bottom");

    // 2. Grant analytics consent -> click triggers both cookieless (+1) and consented (+1)
    await page.evaluate(() => {
      const ts = Math.floor(Date.now() / 1000);
      document.cookie = `geosub_analytics_consent=granted.${ts}; Path=/; SameSite=Lax`;
      window.dispatchEvent(
        new CustomEvent("geosub:analytics-consent-change", { detail: "granted" }),
      );
    });
    await page.waitForTimeout(150);

    const [popup3] = await Promise.all([
      context.waitForEvent("page"),
      verdictLink.click(),
    ]);
    await popup3.close();
    await expect.poll(() => partnerClicks.length).toBe(4);
    await expect
      .poll(
        () =>
          consentedEvents.filter((e) => e?.eventKey === "click_affiliate")
            .length,
      )
      .toBe(1);

    // Middle click while consented -> both cookieless (+1) and consented (+1)
    await bottomLink.dispatchEvent("auxclick", { button: 1, bubbles: true });
    await expect.poll(() => partnerClicks.length).toBe(5);
    await expect
      .poll(
        () =>
          consentedEvents.filter((e) => e?.eventKey === "click_affiliate")
            .length,
      )
      .toBe(2);

    // 3. Withdraw consent -> cookieless continues (+1), consented stops (+0)
    await page.evaluate(() => {
      const ts = Math.floor(Date.now() / 1000);
      document.cookie = `geosub_analytics_consent=denied.${ts}; Path=/; SameSite=Lax`;
      window.dispatchEvent(
        new CustomEvent("geosub:analytics-consent-change", { detail: "denied" }),
      );
    });
    await page.waitForTimeout(150);

    const [popup4] = await Promise.all([
      context.waitForEvent("page"),
      verdictLink.click(),
    ]);
    await popup4.close();
    await expect.poll(() => partnerClicks.length).toBe(6);
    expect(
      consentedEvents.filter((e) => e?.eventKey === "click_affiliate").length,
    ).toBe(2);

    // 4. Internal IP-check guide link must NOT count as external partner click
    await page.goto("/zh/guides/claude-ban-ip", { waitUntil: "domcontentloaded" });
    const guidePartnerLink = page.locator('a[data-track-placement="ip_guide_card"]');
    await expect(guidePartnerLink).toBeVisible();
    await expectLosAngelesAd(guidePartnerLink, "ip_guide_card");
    const clicksBeforeInternal = partnerClicks.length;
    await page.getByRole("link", { name: "前往 IP 纯净度检测" }).click();
    await page.waitForURL("**/zh/ip-check");
    expect(partnerClicks.length).toBe(clicksBeforeInternal);
  });

  test("pricing banner links directly to the Los Angeles plans", async ({ page }) => {
    await page.goto(`/zh/ai-pricing/${fixture.productSlug}/${fixture.planSlug}`);
    const bannerLinks = page.locator('a[data-track-placement="pricing_card_banner"]');
    await expect(bannerLinks.filter({ hasText: "自检 IP" })).toHaveAttribute("href", "/zh/ip-check");
    await expectLosAngelesAd(
      page.locator('a[data-track-placement="pricing_card_banner"][rel~="sponsored"]'),
      "pricing_card_banner",
    );
  });
});
