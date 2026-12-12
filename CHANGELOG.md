# Changelog

## 2.47.0 - 2026-12-12

- Show verified catalog coverage and the outcomes of 30 days of price observations on the Chinese and English data sources pages. Routine unchanged confirmations have their own count.
- Show up to five verified App Store price changes on matching plan pages, with links to the underlying observation and product history.
- Add a target store region comparison and a shareable, IP-masked diagnostic summary to the Chinese and English IP check pages.
- Add a Chinese and English AI plan radar covering five products. Eight reviewed rules link to official sources and regional price comparisons. Both radar pages use `noindex, follow`.
- Package a website-only rolling release with the exact content-reader rollback to production 2.46.0 (`07369ed7`) and the retained targets. Database inputs and the independently deployed collector stay at their existing revisions.

## 2.46.0 - Unreleased

- Add 30 App Store subscription plans across Adobe Firefly, Wispr Flow, Lovable, QuillBot, Monica, You.com, Plaud, Speechify, Viggle, and Recraft. The batch seed registers the products and plans for review and binds 20 collection jobs to the Apple App Store source.
- Add official artwork, search aliases, and Chinese and English plan comparisons. The catalog uses exact purchase titles and leaves unlisted regional offers empty.
- Register one-way content-reader rollback compatibility from 2.46.0 to the 2.45.1 production baseline (`d31bcb1`), 2.45.0 (`5bcf506`), and the retained rollback targets.

## 2.45.1 - Unreleased

This release candidate has not been deployed to production.

- Migration 064 isolates published App Store and Web prices and their US reference prices. It preserves pending Web observations and applies all review safeguards before an App Store clean sample pair can qualify for approval. A read-only audit reports historical platform mismatches and current US reference price drift.
- Migration 065 compares plan prices within the same billing cycle, using configured ranks where available. The Manus catalog now orders Basic, Plus, and Pro in that order. The Node collector validates storefront identity and status, records price votes and ties, checks exchange-rate freshness, and keeps its dry run free of database writes. Missing plans on public pages accumulate pending evidence.
- Bind new catalog jobs to the canonical Apple source and recognize older jobs without a source ID. Manual dispatch respects cooldown before adjusting the schedule and reports failures without counting them as queued. Migration 066 and the health reports distinguish waiting jobs, worker startup, and active execution.
- The migrations are additive PostgreSQL and Prisma function updates. A retained website or collector can be restored through the rolling rollback workflow. Application rollback preserves the installed database functions and committed price and job records. Restoring prior function behavior requires a separately approved forward migration.

## 2.45.0 - Unreleased

- Add an App Store catalog for 10 AI products and 33 monthly or annual plans, with official artwork, search aliases, and plan guidance in Chinese and English.
- The catalog seed registers products and plans for review and schedules daily and weekly App Store collection. The existing software catalog produces byte-identical SQL.
- Storefront checks matched all 33 plans in the US, Türkiye, and Nigeria, and 30 in India. Apple returned 404 for Dreamina in India, so its three Indian prices remain unavailable.

## 2.44.10 - Unreleased

- Show public search suggestions from a locale-specific catalog while the server validates the query. Match product aliases and localized plan names, including Office family and personal plans, and show the matching alias on product results.
- Limit concurrent pricing-detail reads to six, refresh the search index in the background, and allow public search responses to be cached by a CDN for 60 seconds. Publishing a price invalidates the origin search index so its minimum reflects the new price.

## 2.44.9 - Unreleased

- Show the selected plan or product as soon as navigation begins and start the progress bar after 40 ms. Prefetch plan keycaps and primary plan links once per destination on hover or focus. Use canonical paths for the header logo and homepage category cards.
- Debounce public search requests by 120 ms while showing cached results immediately.

## 2.44.8 - Unreleased

- Reduce pricing-detail database work while preserving published price fields, observation evidence, and price freshness. Aggregate pending observations per plan and select the latest qualifying observation before reading its public metadata. This also reduces the database work needed to build the live search catalog.
- The release keeps the 2.44.7 sitemap at 260 URLs and adds no database migration, index, or backfill. The retained production 2.44.6 build (`dc1502c`) and the 2.44.7 main candidate (`d73f997`) have exact content-reader rollback registrations.

## 2.44.7 - Unreleased

- Evaluate effective Chinese and English product SEO fields, validate published overrides, and include eligible software overviews and both software directories in the sitemap.
- Score prices on the product's primary billing platform. Count positive official Web renewal prices in lower-priced regions and set the Web upper limit to 4.0 times the plan median. This accommodates tax-inclusive Nordic list prices such as Spotify Family at DKK 229 per month in Denmark in the 184-market comparison. App Store price and tax rules remain unchanged.
- Include software products and aliases in public search, and attribute software pricing visits and conversions to the correct product.
- Add Chinese and English decision guidance for HeyGen, Apple Music, 1Password, Dropbox, Goodnotes, Strava, and VSCO. Accept the Brazilian Apple Music monthly renewal suffix `/mês` with the existing v2 collector parser.
- The retained backup produces 260 sitemap URLs, 34 more than the 226 on the 2.44.6 baseline. All original URLs remain, and the additions include both Spotify overview pages.
- No SQL or Prisma migration or backfill. The exact website rollback target is the retained 2.44.6 build at `dc1502c`, with no database restore required. The collector parser change is included in the candidate for a separate collector rollout.

## 2.44.6 - 2026-12-09

- Restore the latest Bing Webmaster snapshot on the admin Growth page. Accept API-key and continuity diagnostics, validate the complete provider series, and display the latest 91 calendar days with their observed counts.
- Prepare a website-only rollout without SQL or Prisma migrations, backfill, collector changes, or search-engine submissions. The retained production 2.44.4 website (`31d1fbba`) has an exact rollback registration and requires no database restore.

## 2.44.5 - 2026-12-10

- Package the optional growth timer controller takeover (`geosub-growth-bing-shadow`, `geosub-growth-google-shadow`) as an installable release candidate (`2.44.5`), fixing the `UnitPath` test probes to resolve sibling modules inside the flat `/opt/geosub/releases/controllers/<SHA>` layout validated by `install-rolling-control.sh`.
- Preserve `task.env` propagation across two-layer scheduled Bash task launches, preflight systemd `UnitPath` and drop-in conflicts before traffic switch, and retain exact application rollback compatibility to live `2.44.4` (`31d1fbba`) with no database migration.

## 2.44.4 - 2026-12-09

- Add Chinese and English decision guidance for 40 published plans across 22 products, and release the explicit X Premium indexing hold.
- The second batch covers Pollo AI, invideo AI, Anghami, MUBI, DramaBox, Boomplay, GoodShort, and ReelShort.
- The sitemap adds 30 overview URLs across the two editorial batches and X Premium. Existing sitemap entries and plan promotion rules are preserved.
- This application-only release has no database migration or backfill. Local verification uses the retained December 9 backup. Application rollback targets the retained 2.44.3 build at `985fc95` with an exact content-reader compatibility record and requires no database restore.
- Fix the frontend cross-spawn security advisories by updating the lockfile to 7.1.1. Align the ChatGPT Pro 500 specification with its published status and the two Google AI Ultra display names with the published catalog.

## 2.36.1 - 2026-11-26

- Redesign the Chinese game pricing vertical (`/zh/games` and dynamic `/zh/games/[slug]`) on a scalable multi-game architecture aligned with the 2.36.0 design system: adaptive featured/grid game directory with platform segments and 25-currency switching, H1-row recessed keycap platform/edition switchers, equal-height lowest-price and edition-comparison cards, conditional add-on upgrade notes, ranked six-column store tables, and native canvas FAQs.
- Integrate published games into global `/` search results, refine the Chinese homepage game category card (removing the duplicate hero shortcut button), add the game pricing entry under the Chinese unified footer, and scope language switching on `/zh/games*` to prevent invalid locale 404 prefetches.
- Preserve `/api/games/[slug]/offers`, admin game offer review, `/zh/ai-pricing/chatgpt/plus`, English routes, database inputs (`migration_skipped`), and all 534 historical compatibility registrations, adding 28 exact rollback pairs including live production 2.36.0 (`763541e51e979e657c8fdad50d443a2b9b4f45ef`). See the [release readiness record](docs/release-readiness-2.36.1-2026-11-26.md).

## 2.36.0 - 2026-11-26

- Ship the GeoSub "Horizon Glide G" brand identity kit (adaptive light/dark squircle mark, favicons, app icons, manifest, and Open Graph image), balanced four-entry Chinese unified navigation (preserving the GTA 6 game comparison entry when published), instant zero-debounce search recommendations, and restrained 240ms zero-overshoot segmented controls.
- Establish the three-level forward Chinese subscription funnel: category lists route multi-plan products to the product overview (`代表低价` + plan count) and single-plan products directly to plan details; product overviews pair merged decision cards with a six-row cross-plan region sample and de-stitched analysis/FAQ panels; non-Plus plan pages add an H1-row recessed keycap switcher, compact equal-height summary cards, ranked six-column region tables, and interactive country/history world maps.
- Preserve all frozen routes (`/zh/ai-pricing/chatgpt/plus`, `/zh/games/gta-6`, and non-rollout English pages), SEO metadata, database inputs (`migration_skipped`), and all 507 historical compatibility registrations, adding 27 exact rollback pairs including live production 2.35.4 (`9ca0666224496a406de9c25655a143aa942c92c1`). See the [release readiness record](docs/release-readiness-2.36.0-2026-11-26.md).

## 2.35.4 - 2026-11-26

- Add a games category on the Simplified Chinese homepage and a shared navigation entry to the Chinese game pricing overview (#111). The overview links each GTA 6 platform and edition directly to its regional price details.
- Compare Hong Kong and US prices for the PS5 and Xbox standard and ultimate editions. The homepage shows the highest eligible saving and its edition. Narrow-screen price tables keep prices and store links visible.
- Prepare an application-only rollout with unchanged database inputs and an exact rollback to the live 2.35.3 build. See the [release readiness record](docs/release-readiness-2.35.4-2026-11-26.md).

## 2.35.3 - 2026-11-25

- Add a shortcut on the Simplified Chinese homepage to GTA 6 Hong Kong prices for the PS5 and Xbox standard editions (#108). The shortcut appears when the game is published and both prices are current and verified.
- Preserve the homepage title, introduction, subscription statistics, and existing links, along with the English homepage and sitemap rules. The already public GTA 6 detail page keeps its direct URL.
- Prepare an application-only rollout with unchanged database inputs and an exact rollback to the live 2.35.2 build. See the [release readiness record](docs/release-readiness-2.35.3-2026-11-25.md).

## 2.35.2 - 2026-11-25

- Restore product navigation on Chinese product overviews and non-Plus plan pages (#106). Desktop pages have a sticky left sidebar; smaller screens have a product switcher at the top.
- Polish search results, shared expand buttons, the currency dialog, and regional price charts. Nearby chart points have separate group controls so each region remains reachable by touch or keyboard. Prices, sources and SEO metadata keep their existing inputs.
- Prepare the web rollout from the publicly observed 2.35.0 build (`3bb1372ac8e7e2c07c46c444df6f7ec13859be5f`). The formal migration inputs are unchanged. The [release readiness record](docs/release-readiness-2.35.2-2026-11-25.md) lists the exact rollback and controller checks.

## 2.35.1 - 2026-11-24

- Prepare the combined release of Chinese ChatGPT Plus V8 regional price lookup (#99), the GTA 6 Hong Kong pilot and compatible schema 062 (#100), and the first English public UI batch for the homepage, AI pricing list and ChatGPT Go (#101).
- Carry forward the 2.35.0 release preparation from #102 and the scoped Effect 3.22.5 security fix from #103. The Plus observation starts after a confirmed deployment and verification of both entry points, including iPhone keyboard focus.
- 2.34.0 (`280199ceb42390f4d26417d36ba3ac0bca285c5e`) and 2.35.0 (`3bb1372ac8e7e2c07c46c444df6f7ec13859be5f`) were merged to main as undeployed integration versions. The last recorded production release remains 2.33.2 (`8a92e0a14568a1f681f0d1a88438617e752ad8d8`).
- Verify the retained 2.33.2 build, migration 062 and all 86 controller files before an approved rollout. The [release readiness record](docs/release-readiness-2.35.1-2026-11-24.md) records the exact reader rollback pairs.

## 2.35.0 - 2026-11-24

- Release the Chinese ChatGPT Plus V8 region-price experiment from PR #99. Consenting visitors with a stable assignment see either the existing page or two shortcuts to the region table and its search field.
- Include the first English public layout rollout from PR #101 and the scoped Prisma Effect security update from PR #103.
- Keep the same server-rendered content and search metadata for both groups. PR #102 added no database migration on top of its main baseline. The actual upgrade from deployed 2.33.2 still includes the compatible schema 062 from #100. PR #96 remains separate.
- Record the exact content-reader rollback pairs for the previous 2.34.0 and 2.33.2 builds. Verify the production iPhone search field focus and software keyboard before opening the observation window.

## 2.34.0 - Unreleased integration version

- Add the draft GTA 6 console price comparison, store collectors and admin review queue. The first pilot covers the PS5 and Xbox Hong Kong standard editions. Operations reviews each observation before its price becomes eligible.
- Register migration 062 for rolling release. Store configuration and pilot expansion remain separate manual steps.

## 2.33.2 — Chinese ChatGPT Plus region lookup measurement

- Record consented region lookups and short exits on the Chinese Plus page. Deduplicate the first active lookup per visit and repeated event deliveries.
- Prepare the website component and its exact rollback to 2.33.1. See the [release readiness record](docs/release-readiness-2.33.2-zh-plus-baseline.md).

## 2.33.1 — Chinese ChatGPT Plus observation unlock

- Record the settled Bing observation, preserve the existing price inputs, and close the approved lock on the Chinese Plus page.
- Prepare the website component and its exact rollback to 2.33.0. See the [release readiness record](docs/release-readiness-2.33.1-zh-plus.md).

## 2.33.0 - 2026-11-23

- Release the reviewed V7 Chinese auxiliary pages from PR #77: about/contact/privacy/terms/data sources, subscription currency tools, price history/snapshots and 404/error layouts. Preserve existing prose, headings, SEO and normal-page links; only approved existing-page entries are added to Chinese fallback pages. Plus and English layouts remain unchanged.
- Load auxiliary styles only on their applicable routes with all color, size, shadow and motion gates retained. Keep the approved Inter Tight numeral bytes and font-display strategy; reviewed mobile performance medians remain 97/97 for articles, tools and history.
- Show unavailable rates honestly in the Chinese converter and quick comparisons when missing or beyond the existing seven-day limit; keep the 18-hour warning, readers and formulas. Preserve local-currency history without inventing unavailable historical exchange-rate charts.
- Preserve all 254 historical exact rollback pairs, inherit 15 audited scopes unchanged, and add one exact rollback target to recorded healthy 2.32.0 (`15edcbe2edc964985ce02357cb071555475761f4`). Rollback restores the prior auxiliary layouts without restoring the database; retain the released guide pages and V3–V6.
- Deployed final main commit `5234753b9642fe196c40d4f65b99c991a0df74c0` on 2026-11-23. All eight production read-only checks passed, all 84 controller files matched the archive, and the native receipt recorded `migration_skipped`. See the [production release and acceptance record](docs/release-readiness-2.33.0-2026-11-14.md#实际生产发布记录-2026-11-23).

## 2.32.0 - Unreleased

- Release V7 first-batch Chinese guide lists and article layouts from PR #75: canvas-aligned entry steps, category filtering, reading navigation and existing related price links. Preserve article body text, headings and SEO metadata; Chinese Plus and English pages retain their reviewed layouts.
- Preserve the reviewed guide-only Inter Tight numeral subset and mobile performance. Prevent filter transitions from covering or intercepting following links, reserve mobile table-of-contents space before hydration, and preserve visible keyboard focus.
- Include the merged CI-only compatibility fix: matching PostgreSQL archive clients and a verified Ubuntu 24.04 backup-drill runner, with stricter token/signature coverage. No production backup, collector, database, dependency or configuration changes.
- Keep all 239 historical exact rollback registrations, inherit 14 audited scopes, and add one exact rollback pair to recorded healthy 2.31.1 (`df4851bfd1a85648818148b00c7653b8c202a871`). Rollback restores the previous guide layouts without restoring the database; retain V3–V6.
- Database inputs are unchanged (`migration_skipped`). A separately approved deployment must first pass full production read-only data gates, then install the final merged, CI-successful controller and verify all 84 files against that commit. The updated compatibility policy requires a new controller installation; never edit server policy in place.

## 2.31.1 - Unreleased

- Release the reviewed V6 Chinese country detail pages carried forward from the unsuccessful 2.31.0 rollout, together with the reviewed collector-batch coordination fix in PR #73. This release PR changes no page implementation, data algorithm, SEO, dependency or protected file.
- Wait for the existing collector batch before candidate startup, then hold the existing collector lock through switching, strict post-deploy checks and success recording or failure recovery. Keep the 120-second bound and every existing data threshold; missing or invalid locks and genuine stale observations still fail closed. Do not publish collectors or change their configuration.
- Preserve all 225 existing exact rollback registrations and inherit the same 14 audited retained-reader scopes for the new version. Prefer the recorded healthy 2.30.1 build; do not treat the failed 2.31.0 attempt as a healthy rollback point. Application rollback restores the old country pages without database restore.
- Database inputs are unchanged (`migration_skipped`). Before a separately approved deployment, install the final merged and CI-successful controller and verify all 84 files, including the new batch-lock helper and its tests. Never edit server policy in place or reuse the obsolete 82-file inventory.
- This PR prepares the release only; production data gates, actual retained-build verification, rollout and five-minute observation require separate approval and evidence.

## 2.31.0 - Unreleased

- Release the reviewed V6 Chinese country detail pages for Turkey, India, the Philippines and Japan: equal-weight median statistics, sortable-by-savings price rows, currency/category controls, purchase caveats and existing-country comparisons. Keep original explanations and links in a default-closed native data/source disclosure that works without JavaScript.
- Preserve DATA-1 filters, raw-value D8 calculations, SEO metadata, the frozen Plus/English pages and V4/V5 layouts. Keep approved existing-page link additions; do not claim that the V6 link layout is unchanged from the legacy page.
- Preserve Inter Tight and font-display: swap while matching the old mobile performance median. Load offscreen local imagery near the viewport, avoid automatic plan-row prefetch, format static dates on the server, and carry the identical numeral subset in country-only cached CSS.
- Keep 197 historical compatibility registrations unchanged; inherit 13 exact reader scopes and add the recorded healthy 2.30.1 commit as the preferred exact application rollback. Rollback restores the legacy country page without restoring the database; verify actual retained identity before deployment.
- Database inputs and dependencies are unchanged (migration_skipped). The compatibility registry changes, so install and hash-verify the final reviewed controller before a separately approved production rollout. This PR only prepares the release; it does not deploy, migrate, backfill, publish collectors or change server configuration.

## 2.30.1 - Unreleased

- Fix sitemap release checks under `set -euo pipefail`: fully consume pipeline input so a successful match cannot cause upstream SIGPIPE, and fail closed on producer or matcher errors. Preserve all sentinel URLs, URL budgets, excluded locales, query-string rules, timeouts and per-URL HTTP checks.
- Carry forward the reviewed V4 Chinese product overviews and V5 non-Plus Chinese plan layouts from the unsuccessful 2.30.0 rollout; this release PR adds no UI changes. Preserve the Plus/English locked branches, pricing, SEO, database inputs and dependencies.
- Keep all 184 historical compatibility registrations unchanged and inherit 13 exact retained-reader scopes for 2.30.1. Prefer the recorded healthy 2.29.1 application rollback; do not add failed 2.30.0 as a healthy rollback target. Recheck actual live identity and retained builds before deployment.
- Database inputs are unchanged (`migration_skipped`). Install and hash-verify the final reviewed controller before a separately approved rollout: the sitemap script, its executable tests and compatibility registry differ from the previously recorded controller. Never patch server policy in place.
- This PR prepares the release only. No production access, deployment, collector changes, migrations, backfills or database restore.

## 2.30.0 - Unreleased

- Release V4 Chinese product overviews and V5 non-Plus Chinese plan pages as one reviewed canvas-alignment batch: plan cards/matrix, minimum-price and distribution cards, region filtering, shared currency controls and compact plan guidance.
- Keep full original editorial text and links in server-rendered disclosure sections; show nominal-income work hours only for eligible monthly plans. Preserve canonical pricing, metadata, JSON-LD, the Chinese ChatGPT Plus lock and legacy English pages.
- Include the approved plan currency E2E locator adaptation without changing production code or weakening viewport, dark-mode, scroll and keyboard assertions.
- Preserve all 171 prior exact compatibility registrations and carry forward the 13 audited retained-reader scopes for this version. Prefer the recorded healthy 2.29.1 release; verify the actual live and retained builds again before deployment. Application rollback restores the previous product/plan layout without restoring the database.
- Database inputs and dependencies are unchanged (`migration_skipped`). Install and hash-verify the final reviewed controller before a separately approved rollout because the compatibility policy changes. This PR prepares the release only; it does not deploy or authorize production operations.

## 2.29.1 - Unreleased

- Fix recent-change cold reads blocking the Chinese homepage: materialize eligible streams once, detect the unchanged 50,000-row cap before loading evidence, and fetch only the evidence needed by the existing change algorithm.
- Cancel slow SQL within a decreasing six-second read budget, hide the optional block on failure, and coalesce concurrent reads with a 30-second per-process failure cooldown. Keep the successful one-hour cache and existing price-change rules.
- Include DATA-2 from the unsuccessful 2.29.0 rollout; preserve UI, SEO, Plus/English pages and all other homepage data. No database migrations, indexes, dependency updates or collector changes (`migration_skipped`).
- Preserve all prior exact compatibility registrations and carry forward eleven audited rollback scopes for this version. Prefer the verified retained 2.28.2 build; do not register failed 2.29.0 as a healthy rollback target. Rollback to 2.28.2 removes recent changes without database restore.
- Install and hash-verify the final reviewed controller before a separately approved rollout because the compatibility policy changed. This PR prepares the release only.

## 2.29.0 - Unreleased

- Add verified recent local-currency price changes to the Chinese homepage (DATA-2): last 30 days, at most six events, cached for one hour and hidden when no eligible history is available. Reuse the existing price-history review and identity rules; exchange-rate movements are not price changes.
- Preserve the homepage metadata, H1/introduction, DATA-1 statistics and rankings, Plus/English locked pages, and the 2.28.1/2.28.2 carousel and ranking fixes.
- Carry forward ten exact rollback scopes and register recorded production 2.28.2; database inputs are unchanged (`migration_skipped`). Application rollback to 2.28.2 removes recent changes without restoring earlier UI defects.
- Require installation and hash verification of the final reviewed controller because the compatibility policy changed. This release-preparation PR does not authorize deployment.

## 2.28.2 - Unreleased

- Fix Chinese homepage ranking logos overlapping product names on mobile with reduced motion after production CSS optimization; preserve full-row navigation and visible keyboard focus.
- Animate progressive ranking height with the existing 220ms token, keeping six initial rows, batches of six, reduced-motion instant updates and server-rendered prices and links.
- Carry forward the exact 2.28.1 rollback scopes and register the recorded 2.28.1 reader; database inputs are unchanged (`migration_skipped`). Rollback to 2.28.1 restores the two ranking defects but retains the 4.5-second carousel fix.
- Require installation and verification of the final reviewed controller because the compatibility policy changed. This PR prepares the release only; it does not deploy production.

## 2.28.1 - Unreleased

- Fix the Chinese homepage map rapidly cycling after production CSS minifies `4500ms` to `4.5s`: parse CSS time units into milliseconds and reject invalid or overflowing timer delays. Preserve the existing 4.5-second cadence, pause behaviour and visual styling.
- Include PR #58's unit coverage and explicit local production-build browser tests for real-time cadence, hover/focus pauses and reduced motion; keep data, SEO, shared styles and the collector unchanged.
- Register exact retained-reader rollback compatibility to recorded production 2.28.0 and preserve the eight prior exact compatibility scopes. Database inputs are unchanged (`migration_skipped`). Rollback to 2.28.0 restores the known rapid-carousel defect; it is an application fallback, not a fix for that defect.
- Install and verify the final reviewed candidate controller before any separately approved rollout because the exact compatibility policy changed. No production deployment is included in this release-preparation PR.

## 2.28.0 - Unreleased

- Release the reviewed V3.1 Chinese homepage canvas reconstruction, including the V2 unified public shell and shared controls carried forward from 2.26.0, plus the latest header, language and display-currency interaction polish.
- Use local brand logos and country flags, a restrained sticky map transition, and six-at-a-time ranking disclosure. Preserve the approved homepage SEO changes, the frozen Plus page and legacy English pages; DATA-2 remains absent.
- Include the merged 2.27.1 display-currency and Chinese tier-name fixes. Keep DATA-1 pricing, ranking and median calculations unchanged.
- Register exact retained-reader compatibility to 2.27.1 and recorded production 2.27.0. Database inputs are unchanged (`migration_skipped`); no migrations, backfills, collector deployment or database restore. Install the reviewed candidate controller before a separately approved production rollout.

## 2.27.1 - Unreleased

- Load every supported display currency alongside price-native currencies; retain the 18-hour freshness rule and stale-rate USD warning.
- Round rebuilt Chinese savings displays to whole percentages without changing ranking or median calculations; translate Membership and Subscription generic tiers.
- Register exact rollback to 2.27.0; no database migrations or collector changes.

## 2.27.0 - Unreleased

- Release DATA-1 and the V3 Chinese homepage body: representative-plan map, rankings, categories, country medians and guide entry points; retain the existing H1 and introduction.
- Keep Plus and English pages unchanged; omit recent price changes (DATA-2), preserve canonical data/SEO rules, and prevent local fictional fixtures from production builds.
- Register exact application rollback to retained 2.26.0; no database input changes, backfills, collector deployment or database restore.

## 2.26.0 - Unreleased

- Release the reviewed V1/V2 Chinese public design foundation, navigation, footer and shared controls (PR #40/#42); retain the legacy English and frozen Chinese Plus framework.
- Retire the gift-card guide and its public entry points (PR #45/#46). The approved Plus exception removes only the shared footer gift-card-guide link.
- Register exact content-reader rollback compatibility to production 2.25.1 (`ed3ec9b`); no database input changes or collector deployment.

## 2.25.1 - Unreleased

- Release the admin traffic dashboard fix from PR #35: show eligible cookieless PV and date coverage, and count consented sessions per visitor.

## 2.24.1 - Unreleased

- Skip previously approved App Store observations and isolate review failures by price group.
- Retry automatic review using existing collection evidence without increasing collection error counters.
- Distinguish collection failures from review failures throughout admin run status and progress.
- Add schema 061; upgrade website/database before the collector, with retained function rollback.

## 2.24.0 - Unreleased

- Show independent website, collector, formal-price and per-page content versions in the admin overview.
- Record formal-price versions in the publishing transaction; preserve same-price checks without adding versions.
- Persist a minimal collector version receipt, enforce its group-readable mode, and restore it after switch failures.
- Prepare additive schema 060 and retained-reader compatibility; production migration and rollout remain separate approvals.

## 2.23.1 - Unreleased

- Separate representative pricing cards by actual billing period and align search with overview plan scope, including legacy-only fallback.
- Read the 120-day observation window in bounded, consistent pages and show raw coverage without claiming continuous monitoring.
- Collapse unavailable consumption references on non-frozen pages; retain the Chinese Plus experiment output.
- Prepare exact content-reader rollback to 2.23.0. No database migrations or collector rollout.

## 2.10.4 - Unreleased

- Correct ChatGPT Pro 100/200 identity mapping while preserving existing URLs.
- Register Pro 500 separately with mandatory review before price publication.
- End the confounded English Pro experiment without declaring a winner; retain the Chinese Plus experiment.

## 2.10.3 - 2026-10-09

- Clarify SuperGrok Heavy versus Plus and the SuperGrok benefit in X Premium+,
  with official sources and matching Chinese/English FAQ structured data.
- Update vulnerable framework/image/YAML dependencies required by the release
  security gate. No index expansion, price changes or database migrations.

## 2.10.2 - 2026-09-08

- Clarify X Premium tier differences, subscription channels and benefits in
  Chinese and English, with official sources and matching FAQ structured data.
- Keep X Premium explicitly pending index review regardless of content quality
  or promotion membership. Preserve sitemap paths and existing budgets.

## 2.10.1 - 2026-09-07

- Explain monthly versus annual billing and separate API costs on the Chinese
  and English Claude Pro pages, with official sources and matching visible FAQ
  and JSON-LD content. Preserve existing prices, metadata and frozen experiments.
- Align the approved product/plan sitemap budget with the existing 98 URLs;
  retain the 148-URL total limit and the existing promotion list.

## 2.10.0 - 2026-09-05

- Separate eligible, internal, automated and unclassified page views into
  versioned daily counters, while preserving existing aggregate PV totals.
  Admin browser exclusion lasts 30 days; it does not establish verified human
  traffic or retroactively clean historical reports.
- Synchronize the application version and both package/lock files. Refuse
  release publishing and production upgrades when the candidate version does
  not advance; check the deployed baseline before stopping services.
- Restore a visible release identity after multiple deployments shared 2.9.0.
  The admin sidebar reads the package version and will show v2.10.0 after this
  candidate is built and deployed. See `docs/release-versioning-2.10.md`.

### Deployment history correction — still 2.9.0

These successful deployments really used **2.9.0**. They were missing their
own application version bumps; no retrospective 2.9.x tags are fabricated.
Times below are Asia/Shanghai, verified against the server release history on
2026-09-05. The last row remains production until a new release succeeds.

| Deployment time | Commit | Scope |
| --- | --- | --- |
| 2026-09-05 15:41:56 | `5b86b21` | Dependency security patches |
| 2026-09-05 17:04:44 | `efe7669` | Google growth collector connection |
| 2026-09-05 17:36:26 | `fc9a3dd` | Growth dashboard |
| 2026-09-05 17:57:34 | `9f4ed33` | 056 release |

## 2.9.0 - 2026-08-20

- Reworked regional price details for clearer desktop and mobile reading,
  including aligned price metadata and touch-accessible tax and subscription
  evidence.
- Added a compact sticky lookup toolbar with localized region search,
  evidence-backed quick filters and synchronized currency controls.
- Added bounded comparison for up to three regions and expandable evidence
  details covering listed and converted prices, reference differences, tax
  confidence, collection and exchange-rate dates, official sources and known
  subscription conditions.
- Kept the improvements shared across AI and streaming subscriptions without
  changing public URLs, SEO metadata, the database model, the homepage or the
  collection pipeline.
- Expanded multilingual regression coverage and verified the release on
  desktop and mobile viewports with no page-level horizontal overflow.
- Corrected the Windows exchange-rate task to run twice daily, keeping local
  development inside the same 18-hour freshness policy used by price pages.
- Reworked the Chinese homepage around GeoSub's own evidence-led proposition,
  with a data-driven regional map, collision-safe compact price labels,
  product switching and clearer paths into AI, streaming, currency and guide
  content across desktop and mobile layouts.

## 2.8.1 - 2026-08-15

- Replaced remote and letter-based product-logo fallbacks with a reviewed local
  App Store artwork registry for every published product and the next catalog
  candidates.
- Added reproducible asset fetching, source provenance, content hashes and
  review dates so brand artwork can be refreshed without runtime network
  dependencies.
- Strengthened release checks to reject missing, modified, stale or placeholder
  logos, and normalized public product icons to consistent app-icon geometry.

## 2.7.0 - 2026-08-11

- Reduced repeated admin database work with short-lived read-model caches,
  bounded PostgreSQL pooling and page-level loading states for operational
  screens.
- Reworked the price-review and data-quality queries to read evidence directly,
  cap overview detail volume and avoid repeated aggregation across the same
  observations.
- Added structured slow-workload instrumentation, log summaries, read-only
  query explainers and database-index audit tools so regressions can be traced
  without exposing internal diagnostics to public pages.
- Added a manifest-backed database migration workflow with drift checks,
  immutable checksums and release gates shared by local and Linux deployments.
- Extended production deployment checks with performance profiling guidance,
  bounded runtime configuration and a reversible duplicate-index cleanup plan.
- Added shared-cache response policy for public pricing pages while preserving
  private admin, authenticated and mutation traffic outside CDN caching.
- Unified admin navigation components and disabled automatic route prefetching
  on heavy operational pages to reduce surprise database work during menu use.
- Expanded regression coverage for admin performance, cache isolation,
  migration integrity, public response caching and deployment automation.
- Updated Next.js and vulnerable transitive URI, identifier and CSS-processing
  dependencies to compatible security patch releases without force-upgrading
  the framework line.

## 2.6.2 - 2026-08-03

- Replaced generic pricing-page search descriptions with plan-specific,
  decision-oriented summaries that retain reviewed region, lowest-price and
  affordability context within search snippet limits.
- Canonicalized supported legacy `?plan=` pricing URLs with permanent redirects,
  while routing unknown historic values through the database-backed default plan
  instead of creating invalid paths.
- Corrected the ChatGPT Plus official source and added regression coverage that
  keeps priority plan routes and official guidance aligned.
- Strengthened the deployment gate so sitemap entries cannot contain query
  strings and every submitted URL must return a direct HTTP 200 response.

## 2.6.1 - 2026-08-02

- Serialized the shared App Store automatic-review phase so concurrent
  collectors cannot approve the same pending observation twice or turn a
  successful collection into a failed retry.
- Added a reusable read-only production health report covering release
  identity, endpoint latency, service resources, scheduled tasks, collector
  failures, price freshness, exchange rates and deployment gates.
- Added deployment verification and regression coverage for the automatic
  review lock, plus the first v2.6.0 production health baseline.

## 2.6.0 - 2026-08-02

- Added bounded shared caches for public pricing products, lists, navigation,
  SEO metadata, affordability data and exchange rates, reducing repeated
  database work without changing the existing multilingual URL structure.
- Added product-level cache invalidation after publication, SEO, logo and
  manual price-review changes, with broad invalidation reserved for full
  automatic review runs.
- Replaced per-currency exchange-rate queries on pricing details with one batch
  read and refreshes the public exchange-rate cache after scheduled syncs.
- Deferred the interactive world map until visitors approach its section,
  keeping the map bundle and geographic data out of the initial page workload.
- Refined mobile dark-mode navigation and hero actions so active, disabled and
  dropdown surfaces keep consistent contrast with the public design system.
- Added regression gates for public read caching, cache invalidation, batch
  exchange rates, deferred map loading and mobile dark-mode surfaces.

## 2.5.0 - 2026-08-01

- Added a multilingual global search entry for published products and plans,
  with cautious aliases, typo tolerance and privacy-bounded demand analytics.
- Added an operator-focused search demand workspace that turns repeated
  zero-result and low-conversion searches into controlled product, article,
  alias, conversion-repair and authority-coverage workflows.
- Added lifecycle and effect tracking for search opportunities, conversion
  repairs and authority tasks so growth work is measured against later user
  behavior instead of being marked complete when an edit is saved.
- Consolidated the admin home into a product-level daily operations brief with
  explicit update reasons, queue state and actionable priorities.
- Added optional external operations notifications with persisted delivery
  history, duplicate suppression and Linux scheduling; delivery stays disabled
  until an administrator configures it.
- Connected discovery and article creation back to their originating search
  opportunities and strengthened audit trails for every reversible action.
- Upgraded the Prisma toolchain to 7.9.1 and refreshed the dependency lock,
  leaving both production and development dependency audits at zero known
  vulnerabilities.
- Expanded release and deployment checks for the new search, authority,
  notification and scheduled-operation surfaces.
- Corrected HBO Max App Store tier selection so legacy Standard, sports bundles
  and annual variants cannot be mistaken for core monthly plans; retained the
  old evidence as audited ignored records and rebuilt affected prices from
  three stable storefront samples.

## 2.4.3 - 2026-07-30

- Completed Chinese and English decision content for Suno Basic, Pro and
  Premier and for Perplexity Pro and Max, using current official plan guidance.
- Marked Suno Basic as a legacy/free-plan reference so historical App Store
  evidence remains accessible without promoting it as a current paid tier.
- Replaced incomplete legacy SEO fields with the complete generated fallback
  instead of allowing short titles and descriptions to lower public page
  quality.
- Added a tracked database migration that fills the product, plan and search
  descriptions identified for ChatGPT, Suno and Perplexity, then creates a
  complete Chinese and English SEO baseline for every published AI and
  streaming product.
- Bound product publication to automatic SEO creation, while preserving
  complete editorial copy and refreshing canonical paths after product slug or
  category changes.
- Removed the 50-product SEO audit limit, surfaced per-product priority-locale
  coverage and made complete Chinese and English metadata a collection gate.
- Expanded release and post-deployment gates so duplicate metadata, missing
  published-product SEO and the publishing automation trigger are verified on
  every deployment.

## 2.4.2 - 2026-07-30

- Reduced the public sitemap from mechanically generated locale variants to a
  focused set of 85 indexable URLs, prioritizing Chinese, English and complete
  search-intent pages while keeping staged locales accessible outside search.
- Added shared indexing rules for locale readiness and legacy subscription
  plans, with matching canonical, robots, hreflang and sitemap behavior.
- Added product-specific editorial sections and plan-aware SEO copy, then
  enforced content-similarity limits so indexable plan pages provide distinct
  value instead of repeating one template.
- Added sitemap budgets, orphan-page checks, product SEO quality reporting and
  database-backed release gates to prevent uncontrolled index expansion.
- Expanded repository hygiene and secret scans to include untracked commit
  candidates, covering newly added rules and tests before their first commit.
- Fixed product navigation so AI and streaming links prefer current plans over
  retired tiers, preserving legacy URLs for visitors without promoting them to
  search engines.
- Revalidated all 85 sitemap URLs, 255 behavior tests, TypeScript, ESLint,
  source encoding, SEO policy checks and the 115-page production build.

## 2.4.1 - 2026-07-24

- Updated Next.js and its matching ESLint configuration to 16.2.11, closing
  the framework's published middleware, Server Action, SSRF and denial-of-
  service advisories without changing the application architecture.
- Pinned patched transitive versions of PostCSS, Sharp, Hono, fast-uri,
  js-yaml and brace-expansion after validating the complete installed
  dependency tree.
- Added production dependency security audits for both the frontend and
  backend to the release gate, blocking future releases with high or critical
  npm advisories.
- Revalidated Prisma Client generation, source encoding, TypeScript, ESLint,
  all 222 behavior tests and the 115-page production build.

## 2.4.0 - 2026-07-24

- Added a public subscription currency converter across all 12 active locales,
  backed by the same freshness-gated exchange-rate snapshots as pricing pages.
- Added curated, indexable currency-pair pages with localized metadata,
  structured data, common conversions, calculation notes and internal links.
- Expanded public display support to 25 currencies and removed ambiguous,
  repetitive symbol-name-code labels from the pricing currency selector.
- Replaced launch-stage and administrator-facing public copy with current
  product, data-source, privacy and guide content.
- Removed unfinished public routes from navigation and indexing, and preserved
  the legacy methodology URL with a permanent redirect.
- Added regression coverage for currency conversion, locale defaults, menu
  interaction, public copy quality, hidden routes and sitemap behavior.

## 2.3.2 - 2026-07-24

- Fixed false production deployment failures caused by `head` closing the
  verified-backup pipeline early while Bash `pipefail` was enabled.
- Applied the safe backup-selection pattern to both the upgrade and
  post-deployment health scripts and added regression coverage.

## 2.3.1 - 2026-07-24

- Added a permanent host redirect from `www.geosub.org` to the canonical
  `https://geosub.org` origin while preserving the requested path.
- Submitted the production sitemap to Google Search Console; Google accepted
  487 public URLs and confirmed the representative ChatGPT Plus plan page is
  eligible for indexing with valid Dataset structured data.
- Added regression coverage for the canonical host redirect so legacy `www`
  URLs cannot return duplicate or soft-404 pages again.

## 2.3.0 - 2026-07-24

- Added stable, indexable plan URLs for every published AI and streaming
  subscription across all twelve public locales.
- Added permanent redirects from legacy product and `?plan=` URLs so existing
  links consolidate into one canonical plan page without losing traffic.
- Expanded canonical, `hreflang`, Open Graph, Twitter and structured-data URLs
  to identify the selected subscription plan rather than only its parent
  product.
- Rebuilt the dynamic sitemap around published plans and their real data
  modification dates, removing query-string and duplicate product URLs.
- Added localized search-intent titles and descriptions that use each plan's
  live region count, lowest reviewed price and lowest-price region.
- Standardized public paths without trailing slashes and made the site root a
  permanent redirect to the canonical Chinese homepage.
- Added regression coverage for stable plan routing, locale alternates,
  dynamic SEO copy and sitemap behavior.

## 2.2.1 - 2026-07-24

- Fixed the admin Google Analytics settings flow so malformed input returns a
  clear inline error instead of crashing the Next.js page.
- Added automatic extraction of GA4 Measurement IDs and Google Tag Manager
  Container IDs from pasted Google setup code while preserving strict ID
  validation before settings are stored.

## 2.2.0 - 2026-07-24

- Added Traditional Chinese as the twelfth public locale, including localized
  navigation, pricing lists, product details, regional tables, purchasing
  power, tax and risk notes, sharing, trust pages and locale-aware SEO routes.
- Expanded the public display-currency system from eight to seventeen
  currencies, adding HKD, SGD, AUD, CAD, MYR, IDR, THB, PHP and VND alongside
  unambiguous regional symbols and appropriate decimal formatting.
- Reworked the currency selector into a compact responsive layout with a
  two-column desktop menu and a bounded, scrollable narrow-screen menu.
- Expanded the production exchange-rate contract from 35 to 36 required quote
  currencies by adding HKD across local checks, Linux timers, deployment
  validation and Windows maintenance scripts.
- Unified scheduled and HTTP exchange-rate synchronization so currencies
  omitted by the primary central-bank source are filled from the configured
  fallback provider rather than remaining unavailable.
- Completed source-encoding, TypeScript, ESLint, 209-test and 115-route
  production-build validation, plus browser verification of all newly exposed
  currencies and symbols.

## 2.1.0 - 2026-07-23

- Expanded GeoSub from Chinese and English to eleven active public locales:
  Chinese, English, Japanese, Korean, Spanish, Turkish, Arabic, French,
  Italian, German and Portuguese, including a complete RTL document shell for
  Arabic.
- Consolidated AI and streaming list and detail routes onto shared,
  database-backed components with typed locale dictionaries for navigation,
  pricing conclusions, regional tables, purchasing-power views, tax and risk
  notes, share cards, empty states and public footer content.
- Added localized home, trust, methodology and pricing pages with native
  number, currency, date and country formatting while preserving official
  product and subscription plan names.
- Expanded localized SEO metadata, canonical URLs, structured data, sitemap
  coverage and analytics route recognition; pricing `hreflang` links now derive
  automatically from the active locale registry.
- Added the active application version to the authenticated admin navigation
  so operators can confirm which release is running without server access.
- Added compile-time localization contracts, source-encoding checks and
  regression coverage that reject missing locale copy, Chinese leakage,
  malformed RTL behavior and partial language-route registration.
- Completed browser acceptance across 66 desktop and 33 mobile localized
  routes without 404 pages, replacement characters, horizontal overflow,
  clipped headings or foreign-script leakage.
- Completed the full local release gate with 10/10 registered migrations,
  35/35 fresh exchange rates, persistent logos for all eight published
  products, full-product price-quality checks, 207 tests and a 114-route
  production build.
- Normalized HBO Max to three canonical monthly plans and persisted its
  official artwork; ambiguous legacy observations remain isolated from
  published prices for automatic re-evaluation.

## 2.0.0 - 2026-07-22

- Rebuilt GeoSub around one database-driven catalog for AI and streaming subscriptions, with seven reviewed launch products, canonical plan definitions, category-correct navigation, and synchronized Chinese and English public pages.
- Reworked App Store collection into a product-level automated pipeline with durable progress, scheduled refresh layers, stability review, regional availability checks, bounded retries, stale-run recovery, and automatic isolation of hard anomalies.
- Unified price freshness semantics across collection dates, exchange-rate dates, plan review dates, and page update dates; added full-catalog gates for stale prices, sub-dollar conversions, peer outliers, duplicate plans, tax coverage, and superseded evidence.
- Added operational admin views for product data quality, collection diagnosis, review outcomes, system task health, article lifecycle, navigation, event analytics, Google Analytics configuration, and single-administrator password management.
- Completed public mobile and desktop UI consistency, official cached product artwork, category-specific sidebars, localized purchasing-power and tax/risk content, interactive maps, share cards, and accessible dropdown behavior.
- Expanded SEO and publishing support with localized guides, metadata, canonical and alternate URLs, structured data, dynamic sitemap coverage, robots policy, and production guards for unfinished sections.
- Hardened ARM64 deployment with verified database backups, immutable migration tracking, service health checks, persistent logo synchronization, deployment evidence, failure recovery, and explicit rollback without implicit database restoration.

## 1.0.6 - 2026-07-18

- Automatically ignored legacy Manus Pro non-primary tier observations that predated plan-level price selection, retaining their evidence while preventing stability approval.
- Added deployment and regression guards for the legacy tier cleanup migration.

## 1.0.5 - 2026-07-18

- Added a default 3% exchange-rate tolerance around App Store plan sanity ranges so legitimate local prices are not blocked by small FX movements.
- Added a declarative lowest-valid-tier selection strategy for subscriptions advertised with a starting price, while preserving ambiguity blocking for ordinary plans.
- Reclassified existing Manus tier and Netflix Switzerland false positives back into the normal stability-review flow without publishing them directly.
- Repaired corrupted Disney+ Japanese, Korean, Simplified Chinese, and Traditional Chinese plan aliases so the shared product-plan rules remain valid UTF-8 JSON.

## 1.0.4 - 2026-07-18

- Prevented collector dry runs, including post-deploy startup checks, from changing job status, retry timing, counters, or run history.
- Added a regression guard so stale-price rechecks remain immediately due after a deployment dry run and can be consumed by the real collector service.

## 1.0.3 - 2026-07-18

- Added a 14-day App Store published-price freshness lifecycle that automatically queues focused country rechecks instead of leaving old prices live indefinitely.
- Required three successful focused refresh rounds before an unconfirmed price is moved from the public catalog into the review queue, while immediately hiding regions that App Store reports as unavailable.
- Added admin visibility, deployment migrations, quality gates, and regression coverage for queued freshness checks, retry progress, and stale-price quarantine.

## 1.0.2 - 2026-07-18

- Fixed the production collector runner lock so systemd jobs use a service-owned runtime directory instead of colliding with a root-owned file in `/tmp`.
- Added collector failure-state and dry-run startup checks to deployment validation, preventing an active timer from masking a broken runner.
- Marked analytics aggregation, event retention, and database backup maintenance scripts executable in Git release metadata.

## 1.0.1 - 2026-07-18

- Added a visible admin navigation entry for Google Analytics settings, including GA4/GTM configuration status and explicit save confirmation.
- Kept analytics configuration ID-only, authenticated, and automatically injected on public pages without allowing arbitrary script input.
- Centralized public locale registration and client-side locale synchronization so header, footer, plan controls, metadata language, and document language update correctly during Chinese/English route changes.
- Completed runtime translation audits for the English AI listing, ChatGPT detail, Netflix streaming detail, purchasing-power section, and footer.

## 1.0.0 - 2026-07-18

- Established the first production release baseline for bilingual AI and streaming subscription price comparison, backed by reviewed App Store regional prices, current exchange rates, tax notes, risk signals, maps, purchasing-power views, and share cards.
- Completed the product-level collection and automatic review workflow with durable run progress, stale-run recovery, product identity checks, anomaly quarantine, freshness gates, and database-backed price refreshes.
- Added operational admin coverage for data quality, collection diagnosis, articles, navigation, analytics, event retention, login throttling, backups, deployment health, and Google Analytics settings.
- Synchronized Chinese and English public navigation, product detail behavior, official cached product artwork, dynamic sitemap entries, metadata, canonical URLs, and production security headers.
- Defined one shared launch-scope policy so unfinished rankings, software, gaming, gift-card, VPN, CMS-test, and tracking-test pages remain available for local development but return 404 and stay out of search indexes in production.
- Verified the release with source-encoding, type, lint, automated test, price-quality, database-function, and production-build gates before publication.

## 0.3.0-beta.23 - 2026-07-17

- Changed cached official product images from inset logos to full-bleed, cover-fitted artwork inside the shared rounded icon frame.
- Preserved the built-in fallback mark only while the official image is pending or unavailable, giving product navigation an App Store-style icon treatment.

## 0.3.0-beta.22 - 2026-07-16

- Removed the product-logo opacity transition so loaded official logos appear immediately and cannot remain visually suspended at zero opacity in background or cached-page states.
- Added a regression guard that keeps logo visibility independent from CSS transition scheduling.

## 0.3.0-beta.21 - 2026-07-16

- Made cached official logos visible as soon as their decoded dimensions are available, even while the browser completion flag is still settling after hydration.
- Strengthened the regression test so successful cached-image dimensions take precedence over completion-state failure handling.

## 0.3.0-beta.20 - 2026-07-16

- Fixed official product logos remaining invisible when the browser loaded a cached image before React hydration attached its load handler.
- Added a regression guard for cached-image readiness while preserving the built-in fallback during pending or failed downloads.

## 0.3.0-beta.19 - 2026-07-16

- Preserved database-only streaming categories on product detail pages so Disney+, Netflix, and future streaming products receive the streaming product overview and URLs.
- Replaced browser-side third-party logo hotlinks with a GeoSub API that discovers high-confidence official-site icons and stores validated image files in persistent server storage.
- Kept built-in brand marks visible while a cached logo loads or when an official download fails, eliminating broken-image placeholders.
- Added deployment and post-deploy checks for the persistent product-logo directory.

## 0.3.0-beta.18 - 2026-07-16

- Normalized Disney+ App Store prices into Standard with Ads, Standard, and Premium monthly tiers across localized storefront labels.
- Preserved non-Latin plan names during matching and folded accented Latin labels before alias comparison.
- Excluded explicit annual, one-time Premier Access, and non-US US-only purchases before they can create public plans.
- Added a data migration that consolidates valid Disney+ evidence and archives the fallback-generated duplicate plans.
- Fixed unified-repository upgrades so backend and frontend symlink directories no longer need their own `.git` folders.
- Registered the Disney+ repair as a required core migration and post-deploy health check.

## 0.3.0-beta.17 - 2026-07-16

- Replaced hard-coded price-quality product lists with automatic discovery of every active App Store collector product.
- Added global release and post-deploy gates for product collection freshness, published coverage, sub-dollar prices, median outliers, stale prices, and unrefreshed exact-local observations.
- Automatically quarantined legacy published App Store prices that are extreme against the same plan's peer-region median.
- Completed a full App Store collection and auto-review pass for ChatGPT, Claude, Disney+, Gemini, Grok, Manus, and Netflix.

## 0.3.0-beta.16 - 2026-07-16

- Allowed an exact, non-anomalous App Store local price to refresh its USD conversion and review date without being blocked by normal exchange-rate movement.
- Kept genuine local-price changes and known decimal parsing anomalies on the normal stability-review path.

## 0.3.0-beta.15 - 2026-07-16

- Refreshed published App Store rows when a newer trusted observation confirms the same local price, keeping review dates and FX conversions current without creating duplicate prices.
- Scoped public freshness labels to the active plan and included trusted matching observations when resolving the displayed FX date.
- Serialized collector launches and added App Store product identity checks to prevent concurrent jobs from crossing product arguments.

## 0.3.0-beta.14 - 2026-07-16

- Made public AI and streaming pricing pages dynamically read current database prices and exchange-rate metadata instead of retaining build-time snapshots.
- Hardened product-level collection progress, queued/running reconciliation, review diagnosis, and stale-price guidance so operators can follow automatic collection without reviewing every observation manually.
- Expanded release gates for published-price outliers, stale App Store data, tax coverage, source encoding, SEO, locale consistency, and public interaction regressions.
- Synchronized Chinese and English public pages, category-specific navigation, plan labels, sharing cards, mobile dropdown behavior, expandable region tables, and compact UI radius rules.
- Tightened official-logo synchronization, article archive/trash workflows, analytics settings validation, affordability refresh scope, and App Store-only public pricing policy.

## 0.3.0-beta.13 - 2026-07-10

- Added a product-level action panel to the data diagnosis page with direct actions for one-product collection, review filtering, collector task filtering, and product source editing.
- Added source-edit access from the diagnosis conclusion area so missing App Store task issues can be resolved without leaving the product context.

## 0.3.0-beta.12 - 2026-07-09

- Added data-diagnosis shortcuts from the review queue, review run history, collector product list, collector run history, and App Store availability table.
- Included product slugs in collector-run rows so failed or running collection records can link directly to the product diagnosis page.

## 0.3.0-beta.11 - 2026-07-09

- Added product-level data quality diagnosis pages at `/admin/data-quality/[slug]`.
- Connected data-quality overview rows to the diagnosis page so operators can inspect plan coverage, common-country gaps, pending review reasons, availability, and recent collector outcomes per product.
- Reused existing review reason copy and collector run timeline summaries to keep product diagnosis aligned with the review center and collector center.

## 0.3.0-beta.10 - 2026-07-09

- Added collector-run outcome summaries that attribute each run to newly written price observations, pending/approved/rejected/ignored outcomes, anomalies, and published prices.
- Displayed the outcome summary beside collector timelines in the review center and collector center so operators can see what a manual collection actually produced.
- Kept run attribution migration-free by using product, source, and a bounded run-time window compatible with existing server data.

## 0.3.0-beta.9 - 2026-07-09

- Added a four-step collector run timeline covering run record creation, script startup, collection result writeback, and review handoff.
- Displayed the collector timeline in the review center and collector center so operators can see whether a manual collection actually started, is still waiting, succeeded, skipped, or failed.
- Added unit coverage for queued, spawned, succeeded, and spawn-failed collector run timeline states.

## 0.3.0-beta.8 - 2026-07-09

- Tightened admin collection queue detection so product-level App Store collection is not blocked by unrelated official-page or pricing-page jobs.
- Reused the manual collection progress button on the collector center product action, giving operators immediate progress feedback before redirecting to run history.
- Scoped data-quality queue, running, and latest-run signals to App Store jobs so product health reflects the pricing collector instead of unrelated sources.
- Added unit coverage for App Store queued/running state classification.

## 0.3.0-beta.7 - 2026-07-09

- Added Prisma coverage for collector job run history so admin collection pages no longer depend on fragile raw SQL for that table.
- Switched the admin collector-run history query to typed Prisma reads while preserving product filtering, source labels, runner state, and elapsed-time display.
- Added a source encoding gate to prevent replacement characters or mojibake from entering release builds.

## 0.3.0-beta.6 - 2026-07-09

- Added an explicit compatibility entry for the previously applied affordability migration whose stored checksum differed only by historical line-ending bytes.

## 0.3.0-beta.5 - 2026-07-09

- Normalized SQL migration checksums in the Linux deployment script so CRLF/LF line-ending drift does not block safe upgrades.
- Kept compatibility with existing migration rows that were recorded with legacy raw or CRLF checksums.

## 0.3.0-beta.4 - 2026-07-09

- Added an admin data-quality overview that groups collection, review, anomaly, freshness, and published-price health by product.
- Added per-product collection actions from the data-quality page so operators can collect one service without scanning the full review backlog.
- Refined collection queue interpretation so stale priority flags do not appear as active progress after a later run has already completed.
- Added the data-quality entry to the admin sidebar and tightened manual collection progress copy.
- Verified locally with typecheck, lint, tests, production build, and a browser load of `/admin/data-quality`.

## 0.3.0-beta.3 - 2026-07-08

- Reworked the admin collection center around product-level actions, clearer queue states, and grouped collection/review feedback.
- Added durable collection run polling so manual collection progress remains visible after a request is queued or running.
- Hardened collection execution by reconciling stale running jobs, tightening queued-count semantics, and reducing repeated work for recently collected products.
- Added collection-run history API/query helpers and supporting admin indexes for faster review and collection pages.
- Added price-quality preflight checks for exchange-rate freshness, published price anomalies, pending review backlog, and stuck collector jobs.
- Improved Linux ARM deployment scripts with exchange-rate sync installation, post-deploy checks, SQL migration coverage, and safer collector execution.
- Migrated Next.js middleware to proxy, removed tracked local scan artifacts, and added repository hygiene checks for release publishing.

## 0.3.0-beta.2 - 2026-07-07

- Added admin system health checks for database, exchange rates, collector status, review backlog, content, and runtime configuration.
- Added product-level collection pipeline view with system recommendations, per-product collection actions, pending anomaly summaries, and database-down fallback messaging.
- Optimized admin product and price pages with aggregate queries, focused pagination, and supporting database indexes for large price datasets.
- Added local preflight tooling for code checks, database checks, Docker/PostgreSQL status, and clearer release-check coverage.
- Improved sitemap fallback logging so local builds without a database generate static routes cleanly.
- Ignored stale pnpm workspace files because this project currently uses npm and package-lock for release builds.

## 0.3.0-beta.1 - 2026-07-02

- Added release preparation workflow with synchronized VERSION/package versions, release checks, GitHub publishing helper, and Linux ARM64 upgrade script.
- Added server upgrade safeguards: database backup, SQL migration application, web build, systemd refresh, smoke check, service restart, and deployed version history.
- Upgraded App Store collection with common-country coverage, CN/HK exclusion, daily light patrol, weekly full scan, anomaly rechecks, and manual progress visibility.
- Hardened price quality checks for minor-unit, currency, repeated modal-price, plan identity, and external price-difference evidence.
- Added automated price-review improvements for App Store stability, Gemini collection, Gemini Advanced-to-Pro handling, and Claude Max range handling.
- Expanded country tax profiles, tax confidence labels, tax sync tooling, and frontend tax/risk explanations for common App Store markets.
- Improved admin pricing review with package-column grouping, clearer pending/review history views, and collector status feedback.
- Added SEO and content publishing foundations, including guide/article surfaces, metadata, sitemap/robots entries, and admin article workflows.
- Upgraded navigation management for header/footer menus, language/location/status controls, display reconciliation, and published footer navigation.
- Added AI tool rankings with GeoSub Quality Score v0.1, benchmark-informed scoring pillars, model/tool coverage, and ranking visualization pages.
- Split AI subscription pricing and streaming subscription pricing into separate public pages and navigation entries.
- Hid early-stage ranking, software, gaming, gift-card, and VPN links from launch navigation until content/data coverage is ready.
- Added Google Analytics / Google Tag Manager settings in the admin panel with frontend script injection.
- Expanded AI ranking coverage backlog and brand icon fallbacks for additional mainstream AI, image, video, audio, and open-model tools while keeping the ranking page noindex and under review.

## 0.2.0 - 2026-07-02

- Added price evidence scoring and review-center quality overview.
- Added App Store modal-price consensus handling for repeated in-page prices.
- Added layered price collection scheduling: daily light patrol, weekly full scan, and anomaly rechecks.
- Added exchange-rate-first price accuracy maintenance entrypoint.
- Added OpenTheRank external difference probe as alert-only evidence.
