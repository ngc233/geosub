import assert from "node:assert/strict";
import test from "node:test";
import { countryHubIsIndexable, getCountryHubMetadata, getIndexableCountryHubPaths } from "./country-hub-indexing.ts";
import { priorityCountries } from "./country-hubs.ts";

const coverage = Array.from({ length: 10 }, (_, index) => ({
  productSlug: `product-${index % 5}`,
  planSlug: `plan-${index}`,
  difference: index < 5 ? 0 : null,
}));

test("only the reviewed country hubs with substantial comparable coverage qualify", () => {
  assert.equal(countryHubIsIndexable("japan", coverage), true);
  assert.equal(countryHubIsIndexable("china", coverage), false);
  assert.equal(countryHubIsIndexable("india", coverage.slice(0, 9)), false);
  assert.equal(countryHubIsIndexable("india", [...coverage.slice(0, 9), coverage[0]]), false);
  assert.equal(countryHubIsIndexable("india", coverage.map(row => ({ ...row, productSlug: "one" }))), false);
  assert.equal(countryHubIsIndexable("india", coverage.map(row => ({ ...row, difference: null }))), false);
});

test("Mexico is independent of the original four-country directory gate", async () => {
  const originals = ["turkey", "india", "philippines", "japan"];
  assert.deepEqual(priorityCountries.map(country => country.slug), originals);
  const expected = (slugs: string[]) => ["zh", "en"].flatMap(locale =>
    slugs.map(slug => `/${locale}/countries${slug ? "/" + slug : ""}`));
  const paths = await getIndexableCountryHubPaths(async () => coverage, false);
  assert.deepEqual(paths, expected(["", ...originals, "mexico"]));
  const noMexico = async (code: string) => code === "MX" ? [] : coverage;
  assert.deepEqual(await getIndexableCountryHubPaths(noMexico, false), expected(["", ...originals]));
  const noJapan = async (code: string) => code === "JP" ? [] : coverage;
  assert.deepEqual(await getIndexableCountryHubPaths(noJapan, false), expected(["turkey", "india", "philippines", "mexico"]));
  assert.deepEqual((await getCountryHubMetadata("zh", null, noJapan, false)).robots, { index: false, follow: true });
});

test("Mexico requires 5 distinct products, 10 plans and 5 finite US comparisons in both outputs", async () => {
  for (const rows of [
    coverage.map((row, i) => ({ ...row, productSlug: `product-${i % 4}` })),
    [...coverage.slice(0, 9), coverage[0]],
    coverage.map((row, i) => i === 4 ? { ...row, difference: NaN } : row),
  ]) {
    const read = async (code: string) => code === "MX" ? rows : coverage;
    const paths = await getIndexableCountryHubPaths(read, false);
    assert.equal(paths.length, 10);
    for (const locale of ["zh", "en"] as const) {
      assert.ok(!paths.includes(`/${locale}/countries/mexico`));
      assert.ok(paths.includes(`/${locale}/countries`));
      const meta = await getCountryHubMetadata(locale, "mexico", read, false);
      assert.deepEqual(meta.robots, { index: false, follow: true });
      assert.deepEqual(meta.alternates, { canonical: `/${locale}/countries/mexico` });
    }
  }
});

test("Mexico advertises only eligible zh/en translations outside preview", async () => {
  for (const locale of ["zh", "en", "zh-tw", "ja", "ko", "es"] as const) {
    const index = locale === "zh" || locale === "en";
    const meta = await getCountryHubMetadata(locale, "mexico", async () => coverage, false);
    assert.deepEqual(meta.robots, { index, follow: true });
    assert.equal(meta.alternates?.canonical, `/${locale}/countries/mexico`);
    assert.deepEqual(meta.alternates?.languages, index
      ? { "zh-CN": "/zh/countries/mexico", "en-US": "/en/countries/mexico", "x-default": "/en/countries/mexico" }
      : undefined);
    const preview = await getCountryHubMetadata(locale, "mexico", async () => coverage, true);
    assert.deepEqual(preview.robots, { index: false, follow: true });
    assert.equal(preview.alternates?.languages, undefined);
  }
});

test("a Mexico read failure does not deindex the directory or allow a partial sitemap", async () => {
  const read = async (code: string) => {
    if (code === "MX") throw new Error("MX unavailable");
    return coverage;
  };
  assert.deepEqual((await getCountryHubMetadata("en", null, read, false)).robots, { index: true, follow: true });
  assert.deepEqual((await getCountryHubMetadata("en", "mexico", read, false)).robots, { index: false, follow: true });
  await assert.rejects(() => getIndexableCountryHubPaths(read, false), /MX unavailable/);
});

test("preview produces no URLs and a failing source cannot silently replace the validated sitemap", async () => {
  const failedRead = async () => { throw new Error("read failed"); };
  assert.deepEqual(await getIndexableCountryHubPaths(failedRead, true), []);
  await assert.rejects(() => getIndexableCountryHubPaths(failedRead, false), /read failed/);
});

test("metadata follows the same page coverage, localizes the country and links only promoted translations", async () => {
  const readRows = async () => coverage;
  const details = await getCountryHubMetadata("en", "japan", readRows, false);
  assert.deepEqual(details.robots, { index: true, follow: true });
  assert.match(String(details.title), /Japan/);
  assert.deepEqual(details.alternates, {
    canonical: "/en/countries/japan",
    languages: { "zh-CN": "/zh/countries/japan", "en-US": "/en/countries/japan", "x-default": "/en/countries/japan" },
  });
  const directory = await getCountryHubMetadata("zh", null, readRows, false);
  assert.deepEqual(directory.robots, { index: true, follow: true });
  for (const meta of [
    await getCountryHubMetadata("en", "japan", async () => [], false),
    await getCountryHubMetadata("en", "new-market", readRows, false),
    await getCountryHubMetadata("zh", null, async () => { throw new Error("offline"); }, false),
    await getCountryHubMetadata("zh", "japan", async () => { throw new Error("offline"); }, false),
    await getCountryHubMetadata("en", "japan", readRows, true),
  ]) {
    assert.deepEqual(meta.robots, { index: false, follow: true });
    assert.equal(meta.alternates?.languages, undefined);
  }
  for (const loc of ["zh-tw", "ja", "ko", "es"] as const) {
    const dirMeta = await getCountryHubMetadata(loc, null, readRows, false);
    const hubMeta = await getCountryHubMetadata(loc, "japan", readRows, false);
    assert.deepEqual(dirMeta.robots, { index: false, follow: true });
    assert.deepEqual(dirMeta.alternates, { canonical: `/${loc}/countries` });
    assert.doesNotMatch(String(dirMeta.title), /GeoSub/);
    assert.deepEqual(hubMeta.robots, { index: false, follow: true });
    assert.deepEqual(hubMeta.alternates, { canonical: `/${loc}/countries/japan` });
    assert.doesNotMatch(String(hubMeta.title), /GeoSub/);
  }
});
