import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fetchVerifiedXPostOembed } from "../lib/quota-reset-monitor.ts";
import {
  eventSchema,
  seeds,
  type QuotaResetEvent,
} from "../lib/quota-reset-tracker.ts";
const input = JSON.parse(await readFile(process.argv[2], "utf8"));
const paths: string[] = [...input.codex, ...input.antigravity];
// Reviewed decisions are pinned to post IDs and text, independent of list order.
// Any new ID or edited quote requires another editorial review.
const decisions: Record<string, [string, string, string, string?]> = {
  "2131602423676641488": [
    "931b817f1b15506d65f45ea3",
    "global_reset",
    "unspecified",
  ],
  "2131494304573215049": ["6033a4cdf5f0c9386e343c26", "future", "future"],
  "2128395632465576043": [
    "2a31b1ea7d1bd1922d9a7b23",
    "global_reset",
    "unspecified",
  ],
  "2127987172976529572": [
    "65597d1e630ed48ef3858959",
    "global_reset",
    "unspecified",
  ],
  "2127647342405054646": ["d9425fa3943bbad5b13749d6", "future", "future"],
  "2125853628250599730": [
    "ce2ea9d5f705da2ccf89e50e",
    "banked_grant",
    "unspecified",
  ],
  "2125784147889393806": [
    "a17f3d3d818ec472e2ebaa85",
    "insufficient",
    "insufficient",
  ],
  "2125299248782778588": [
    "bcb8ce248b321738ed05b130",
    "banked_grant",
    "business",
  ],
  "2120999993079451919": ["8134ebec7102fbc28a1a1652", "banked_grant", "all"],
  "2117035794678546764": [
    "2ce701372e9688500219169f",
    "banked_grant",
    "unspecified",
  ],
  "2116692529970311254": [
    "5915a6e0f9c1c184eb0caed0",
    "banked_grant",
    "unspecified",
  ],
  "2116405414921384099": ["65ea87a88061b90be2c41431", "future", "future"],
  "2115330127886463244": ["87c74ce2a6d4593d7cd167fd", "merge", "merge"],
  "2115273253711409208": ["4916e8646f299899706e1b92", "future", "future"],
  "2115273064481218829": [
    "999f8009d15c5167f105f79f",
    "global_reset",
    "unspecified",
    "2115330127886463244",
  ],
  "2114588174249071102": [
    "00bea276356bdb1bdf10a9a8",
    "global_reset",
    "unspecified",
  ],
  "2114237083652882932": ["c038fe7c1bed4b5a894ee654", "merge", "merge"],
  "2114200291319124163": ["a7094de21c518d36d89afaf1", "future", "future"],
  "2114200152701575656": [
    "dddab42cb13a0a06365e3e8a",
    "global_reset",
    "unspecified",
    "2114237083652882932",
  ],
  "2113492502355562875": ["2a0136bee4f91125a6103647", "future", "future"],
  "2113492187770175603": [
    "92d08ce2cd96b7c3f6b41342",
    "global_reset",
    "unspecified",
  ],
  "2113162413008884099": ["0beceaa7c3ce63896d4626c3", "future", "future"],
  "2113162277688070445": [
    "efa16c17fcd4b8360865c4ec",
    "global_reset",
    "unspecified",
  ],
  "2112432076767289678": [
    "ac73a92917eac8b5d9b1f037",
    "global_reset",
    "unspecified",
  ],
  "2111566005684289735": [
    "11a6767d5674c7e45f7e00dc",
    "insufficient",
    "insufficient",
  ],
  "2110595484180214059": [
    "587d6b5239545a6a8413672d",
    "global_reset",
    "unspecified",
  ],
  "2109873287853707513": [
    "82b53c9e0c904ebf9ddf0908",
    "global_reset",
    "unspecified",
    "2109812216212099456",
  ],
  "2109812216212099456": ["8164749d90ecd96301d2918b", "merge", "merge"],
  "2109132167112782291": [
    "c7417b6db3a17a6c664d7e74",
    "global_reset",
    "unspecified",
  ],
  "2107913674593644711": ["5e8b14f5150254ea7ff3b04a", "banked_grant", "paid"],
  "2107676072871600470": [
    "28c0b36aaa1f87c00610270b",
    "insufficient",
    "insufficient",
  ],
  "2106131810921136451": [
    "c0607bfc3c984bc89449728d",
    "global_reset",
    "unspecified",
  ],
  "2105843926221660585": ["6ff4b7ace879159dc59556ac", "future", "future"],
  "2103911959544610829": [
    "33028b1e3dc42196e305d27b",
    "global_reset",
    "unspecified",
  ],
  "2102463847714247142": [
    "2d29d18144165647627b327d",
    "insufficient",
    "insufficient",
  ],
  "2098685367058612394": [
    "d81168e012db764ccebce2ed",
    "global_reset",
    "unspecified",
  ],
  "2097174560412246215": ["aa297c818bef1e8178903782", "global_reset", "all"],
  "2096035437299237298": ["a8337dfd4c0264d114d74f96", "future", "future"],
  "2095651088502591861": ["62d2d08fd94e8f7c644614e1", "future", "future"],
  "2094251180121854309": ["8a5ab5e88e728a36f72e1c00", "global_reset", "paid"],
  "2093801758665715784": ["e82ddc3009f18ebbdefa7a58", "global_reset", "paid"],
  "2093014447833116908": ["f774af5a44590decdcf3356f", "global_reset", "all"],
  "2092311059197808936": [
    "86104f0fda6b2debef8b825a",
    "insufficient",
    "insufficient",
  ],
  "2091688655828246890": [
    "057a6ef1dc8b5bd88501e576",
    "global_reset",
    "unspecified",
  ],
  "2090766694897619318": ["71f6eac3da02873edf89425f", "future", "future"],
  "2087706104814023111": ["ce3063ca51cf5db3b15ec6f5", "future", "future"],
  "2086972802457063486": [
    "2943ee1c41e87fe9303b2990",
    "insufficient",
    "insufficient",
  ],
  "2086188036493344823": ["dd77fda3153d44bd2d0b3eb8", "global_reset", "paid"],
  "2083395449814229287": [
    "9c3a36b44acd0b5133c732aa",
    "global_reset",
    "unspecified",
  ],
  "2082317452755751098": ["f7a0870cd305e294f9267991", "global_reset", "all"],
  "2081940052154933696": ["2fabe81a976e17ef3a6538e6", "global_reset", "paid"],
  "2081096447718723984": ["a0b9a511e09d7bc1ed36f9d0", "global_reset", "all"],
  "2079609157934886975": ["de6bc4df6a667a1bdf7794f1", "future", "future"],
  "2078320950488297917": ["887e939b4e2e4b67b2a067a9", "global_reset", "paid"],
  "2077607697487188198": [
    "493b077055dd9f75f972a364",
    "global_reset",
    "unspecified",
  ],
  "2077114635308986427": ["aa82b010069dec4c5689b53e", "global_reset", "all"],
  "2076735790567338203": ["f638ffa6e99f648e95a6b2cc", "banked_grant", "all"],
  "2076418567143408112": ["ef3436b848c117206f6c7a60", "banked_grant", "subset"],
  "2075820987833274448": ["dfff32123a9c9dd55b41c087", "future", "future"],
  "2075641131002700120": [
    "356e32ba1db74c25c667ebc8",
    "global_reset",
    "unspecified",
  ],
  "2075330198887940337": [
    "8bb982ea1566376593cce89c",
    "global_reset",
    "unspecified",
  ],
  "2071740419030053227": ["3de34c40d14f4fd2c8560eab", "future", "future"],
  "2071381664853319742": ["433bc8b6ad40ed2c8a91e985", "global_reset", "all"],
  "2070653282440405046": ["949710d87615c1cbf5b48fd6", "global_reset", "all"],
  "2067399435009622521": ["8bd28c5d41708553652fcec6", "double", "unspecified"],
  "2062329981548802523": ["e7dcca275b8da9138c9f0653", "global_reset", "paid"],
  "2061106703446450392": ["26efaa1a44adfed151f4844d", "global_reset", "paid"],
  "2058280452851638313": ["b0a4f8b2be71c57ce55f9ab1", "global_reset", "all"],
  "2055707616605835333": ["55da927bc7c00a250b815ca1", "global_reset", "paid"],
  "2048997818673537399": ["bb4ead38db8e45fc013c6f8a", "global_reset", "paid"],
  "2046367145588916687": ["9fcc5d4a923aedd0a15ce32d", "future", "future"],
  "2044943514832871564": ["1778c0217859f6dbd8e95263", "global_reset", "all"],
  "2042299371602264319": [
    "0e4637ac3086824d651a2ec5",
    "global_reset",
    "unspecified",
  ],
  "2041655710346572085": [
    "76a024279ae05ebb2de16d73",
    "global_reset",
    "unspecified",
  ],
  "2039248564967424483": ["8eb078df8acab91e86575557", "global_reset", "all"],
  "2037346989244096581": ["9eaf0d11e048c5e0ede86149", "global_reset", "all"],
  "2031605592352313567": [
    "a1158bacca9491805f07338c",
    "global_reset",
    "unspecified",
  ],
  "2031216405266481489": ["3dfec14cd6a8e3472518955c", "future", "future"],
  "2030474136024400173": [
    "b6841639bcdaca7fc6839341",
    "global_reset",
    "plusPro",
  ],
  "2029308599835738218": [
    "f2538b38deb5ceafec37f77d",
    "global_reset",
    "plusPro",
  ],
  "2028649088594436225": ["efeac9093f4eaf2fad31bcad", "future", "future"],
  "2004100061933064395": [
    "d7abc576143676acd05610bc",
    "global_reset",
    "unspecified",
  ],
  "2002137269134819610": [
    "ddad1bae180cb4aa6d156f09",
    "global_reset",
    "unspecified",
  ],
  "2001114683047317723": ["db6fa9f8834d7271baf7b7e9", "global_reset", "all"],
  "1995988609896513743": ["fe85613d891e88879502c4d5", "global_reset", "all"],
  "1992370994028388670": ["87499e82912bd143031eaa95", "global_reset", "all"],
  "1986166501435711936": [
    "e2b1b4d4c8a5ed3d191e6470",
    "global_reset",
    "unspecified",
  ],
  "1968163721034994139": ["b9914a4846004f32d8c8fe17", "global_reset", "gpt5"],
  "2129336314948681895": ["eb70dba7de9e3d9a672d722c", "global_reset", "gemini"],
  "2127648858826223888": ["01f70d5122a5439d571fa31c", "global_reset", "gemini"],
  "2125851902009311306": ["bb9f4b34074cce559a7708d2", "global_reset", "gemini"],
  "2124960419429458207": ["1c31f4f0f323a018e4ed44be", "global_reset", "gemini"],
  "2124070033534161407": ["7255249fbac909ee8f6d43e4", "global_reset", "gemini"],
  "2123928765860639107": ["f5ed51b9e3bdef16bcd537b7", "future", "future"],
  "2123848516581892181": ["4d81306f2cb4692d5586f715", "future", "future"],
  "2122836883877347836": ["c642135fc14b955cd86b3360", "global_reset", "models"],
  "2121380918355234957": ["8c95441e07db0806a1b1ec68", "global_reset", "gemini"],
  "2118855362518675720": ["ed0821f3f79bbb4a8449a4db", "global_reset", "argon"],
  "2111220356178751860": ["78f1441e7c3bcab6dcf25872", "global_reset", "argon"],
  "2100088051934601229": ["5d11aec723f915163ba395b1", "global_reset", "all"],
  "2099922649380192426": ["fb0723850086b4acfa876994", "future", "future"],
  "2095568203799806235": [
    "dd10abdbc03e0da13d199f78",
    "global_reset",
    "geminiUnknown",
  ],
  "2079636156589994347": ["77a8495c3089fd92ee925997", "global_reset", "weekly"],
  "2068054113104069058": [
    "039a196d55e299aece6c7815",
    "global_reset",
    "weeklyGemini",
  ],
  "2065227875947872472": [
    "51c1a754501d9c9a4bc8e66d",
    "insufficient",
    "insufficient",
  ],
  "2065179167268991064": ["3de184cfc1d8521ec318e565", "merge", "merge"],
  "2065159034869830019": [
    "ebfec640295a49fc47e602d3",
    "global_reset",
    "weeklyGemini",
    "2065179167268991064",
  ],
  "2061960989143441735": [
    "7adf7f415fda308c217b6730",
    "insufficient",
    "insufficient",
  ],
};
const scopes: Record<string, [string, string, string[]]> = {
  unspecified: ["原帖未列明档位", "Plans not specified", ["Unspecified"]],
  all: ["所有用户", "All users", ["All"]],
  paid: ["付费账户", "Paid accounts", ["Paid"]],
  business: [
    "仅 ChatGPT Business 团队",
    "ChatGPT Business teams only",
    ["Business"],
  ],
  subset: ["50 万名获选用户", "500,000 recipients", ["Selected"]],
  plusPro: ["Plus 和 Pro", "Plus and Pro", ["Plus", "Pro"]],
  gpt5: ["所有用户的 GPT-5-Codex 额度", "GPT-5-Codex for all users", ["All"]],
  gemini: ["所有用户的 Gemini 额度", "Gemini for all users", ["All"]],
  models: ["所有用户的全部模型", "All models for all users", ["All"]],
  argon: [
    "所有用户的 Argon 与 Gemini 额度",
    "Argon and Gemini for all users",
    ["All"],
  ],
  geminiUnknown: [
    "Gemini，未列明档位",
    "Gemini, plans unspecified",
    ["Unspecified"],
  ],
  weekly: ["所有用户的周额度", "Weekly quota for all users", ["All"]],
  weeklyGemini: [
    "所有用户的 Gemini 周额度",
    "Weekly Gemini quota for all users",
    ["All"],
  ],
};
type Post = Awaited<ReturnType<typeof fetchVerifiedXPostOembed>>;
const verified = new Map<string, Post>();
const results = [];
for (const path of new Set(paths)) {
  try {
    const post = await fetchVerifiedXPostOembed("https://x.com/" + path);
    const decision = decisions[post.id];
    if (
      !decision ||
      createHash("sha256")
        .update(post.evidenceQuote)
        .digest("hex")
        .slice(0, 24) !== decision[0]
    )
      throw Error("needs editorial review");
    verified.set(post.id, post);
    results.push({ path, status: 200, decision: decision[1], post });
  } catch (e) {
    results.push({ path, error: String(e) });
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}
const rows: QuotaResetEvent[] = seeds.filter((e) =>
  e.id.endsWith("-rules-baseline"),
);
const reviewedAt = new Date().toISOString().slice(0, 10);
let merged = 0;
for (const post of verified.values()) {
  const { id, tool, authorName, authorHandle, evidenceQuote, announcedAtUtc } =
    post;
  const [, action, scope, extra] = decisions[id];
  if (!scopes[scope]) continue;
  const [zh, en, tiers] = scopes[scope];
  const support = extra && verified.get(extra);
  const sources = [post, ...(support ? [support] : [])].map((p) => ({
    url: p.url,
    label: "@" + p.authorHandle,
  }));
  if (support) merged++;
  for (const kind of action === "double"
    ? ["global_reset", "banked_grant"]
    : [action]) {
    const bank = kind === "banked_grant",
      name = tool === "codex" ? "Codex" : "Antigravity";
    const holiday = announcedAtUtc.startsWith("2025-12-25");
    rows.push(
      eventSchema.parse({
        id: "x-" + id + (bank ? "-grant" : ""),
        tool,
        kind,
        authorName,
        authorHandle,
        evidenceQuote,
        announcedAtUtc,
        effectiveAtUtc: announcedAtUtc,
        reviewedAt,
        tiers,
        sources,
        title: {
          zh: name + (bank ? " 发放重置券" : " 额度重置") + " · " + zh,
          en: name + (bank ? " banked reset" : " quota reset") + " · " + en,
        },
        summary: {
          zh: bank
            ? "本次发放可留待兑换的重置券，到账后需手动使用。"
            : "官方宣布本次额度重置，具体到账时间以账户为准。" +
              (holiday ? "同期用量上限临时翻倍至 1 月 1 日。" : ""),
          en: bank
            ? "A banked reset was issued for later redemption."
            : "The quota reset was announced. Delivery may vary by account." +
              (holiday ? " Limits also doubled until January 1." : ""),
        },
        scopeNote: { zh, en },
      }),
    );
  }
}
rows.sort(
  (a, b) => Date.parse(b.announcedAtUtc) - Date.parse(a.announcedAtUtc),
);
const report = {
  total: paths.length,
  verified: verified.size,
  notFound: results.filter((r) => r.error === "Error: HTTP 404").length,
  future: results.filter((r) => r.decision === "future").length,
  insufficient: results.filter((r) => r.decision === "insufficient").length,
  merged,
  events: rows.length - 2,
};
console.log(report);
await writeFile(process.argv[3], JSON.stringify({ report, results }, null, 2));
if (results.some((r) => r.error && !/^Error: HTTP 404$/.test(r.error)))
  throw Error("Review failures before replacing history");
if (rows.length <= 2 || seeds.some((e) => !rows.some((r) => r.id === e.id)))
  throw Error("Refusing to erase previously reviewed history");
await writeFile(
  new URL("../data/verified-quota-reset-events.json", import.meta.url),
  JSON.stringify(rows, null, 2) + "\n",
);
