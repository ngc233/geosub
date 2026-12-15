# GeoSub Canvas 前台设计系统

中文简称「GeoSub 画布体系」。2026-12-12 修订，随本规范合入主分支生效。实现基线为 v2.47.0（`d629ebb`），后续核对以目标分支的实现为准。

GeoSub 的首屏应让用户快速确认套餐、计费平台、价格范围和更新时间。沿用现有的暖灰画布、白色面板、深墨主按钮和等宽数字。亮暗主题使用相同的信息层级，数据色留给需要辨认的差异。新增页面先选[现有模板](INFORMATION_ARCHITECTURE.md)，再组合共享组件。

本次修订替代旧版以 `--color-*` 为主的前台规范。**UI-00 只更新文档。** 下文把当前实现和后续验收要求分开，样式检查扩展、页面迁移和实验终止各自按[开发流程](WORKFLOW.md)执行。本规范不改变模板开关、实验状态、索引资格、价格来源或发布权限。

## 1. 先确认页面和组件边界

前台统一根类为 `.gs-public-unified`。顶栏、页脚或弹窗可以独立挂载该类。判断一页是否已迁移时，要检查正文实际渲染的组件及其祖先，不能只看顶栏。新公开页面和组件必须使用 Canvas，不新增豁免样式表。

| 范围 | 当前实现与迁移边界 |
| --- | --- |
| 首页、品类列表、产品概览 | `zh`、`en` 沿用现有画布。列表查 `PricingListPage`，概览查 `ProductCanvasOverview`。其他语言的旧列表和旧概览只做已批准的局部修复。 |
| 套餐详情 | `zh`、`en`、`zh-tw`、`ja`、`ko`、`es` 由 [usesPlanCanvas](../ai-price-site/lib/plan-canvas.ts) 判定。中文 ChatGPT Plus 仍为例外，须在 V8 单独决策及模板迁移完成后才可改记为已接入。 |
| 国家、价格证据、指南、数据来源与联系页 | 复用各自的公开模板。六种已统一语言的价格历史页均已引入 `public-auxiliary-evidence.css`。历史页和国家目录共用标题，但正文根类不同。 |
| 工具 | 汇率换算器、IP 检测、AI 套餐雷达复用前台控件和语义色。只覆盖实际存在的语言路由。 |
| 游戏 | 目录样式纳入 Canvas 检查目标。详情页 `app/zh/games/[slug]/game.css` 暂留独立边界。 |
| 管理界面 | `/admin` 由 `[data-admin-theme]` 控制，`/admin-login` 保留独立的浅色 Slate 界面。两者分别回归检验。 |

[公共外壳开关](../ai-price-site/lib/public-style-rollout.ts)和正文模板分开核对。已统一的语言共用 DOM 顺序、间距、组件和基础样式。文案、货币、日期通过类型化词典和格式化函数传入。不得用语言条件选择器复制布局。新增产品或套餐沿用现有模板，不能按单品另建一套控件。

## 2. 从语义 Token 取值

下文前端路径均相对 `ai-price-site/`。亮色、排版、布局、间距、圆角、阴影、动效和控件取自 [design-tokens.json](../ai-price-site/design/design-tokens.json)，系统暗色覆盖取自 [public-theme-compatibility.json](../ai-price-site/design/public-theme-compatibility.json)。仅通过[生成器](../ai-price-site/scripts/public-design-tokens.cjs)写入 [public-tokens.css](../ai-price-site/app/public-tokens.css)。

```sh
# 在仓库根目录进入前端项目，使用 Node.js 22
cd ai-price-site
# 仅在调整源 JSON 后重新生成
node scripts/public-design-tokens.cjs
# 日常检查只读，不重写产物
node scripts/public-design-tokens.cjs --check
```

公共样式按 `public-tokens.css`、`public-base.css`、`public-components.css`、`public-motion.css` 分工。业务样式和 TSX 引用语义变量，禁止新增裸色值、字面量字号、原始 Tailwind 色阶或页面私有色盘。旧变量只在兼容层映射到 `--gs-*`，新组件直接使用后者。不要把定义在子树的变量反向用于 `body`。全局背景和文字必须与画布一致，并检查短页面底部、滚动条槽位和吸顶区域。

前台跟随 `prefers-color-scheme`，不依赖 `.dark`。UI-01 在文档根设置与系统一致的 `color-scheme`，画布继承。检查后台显式亮暗选择、登录页输入框及弹窗，避免系统深色改变独立浅色页面的可读性。暗色缺陷先检查实际加载顺序、作用域、最终颜色和变量来源，再改动最小范围。

### 2.1 配色与合法背景

表中短名均带 `--gs-` 前缀。色值用于核对，代码以 JSON 为准。所有文字按实际前景与合成后的背景逐对检查，亮暗两态均须达到 4.5∶1。颜色之外，同时提供数字、符号、标签或语义状态。

| 角色 | Token 与亮色 / 暗色示例 | 用途和限制 |
| --- | --- | --- |
| 画布 | `page` · #F6F6F3 / #111315 | 页面、顶栏、嵌入结论框 |
| 面板和次级底槽 | `surface` · #FFFFFF / #1A1D20，`subtle` · #F0F0EC / #23272B | 卡片、弹窗和表单使用面板。表头、切换槽和提示底块使用次级底槽。 |
| 分隔与控件边界 | `border`、`border-strong` | 前者分隔内容，后者标识输入框和描边控件。键盘焦点另用 `focus`。 |
| 标题、正文、辅助字 | `text`、`text-secondary`、`text-muted` | 可配 `page`、`surface`、`subtle`。来源与日期仍须可读。 |
| 主操作 | 底 `text` · #15171A / #EDEEEF，字 `on-primary` | `--gs-text` 底与 `--gs-on-primary` 字用于小型主操作、标签，以及工具页首屏唯一的状态结论横幅。横幅须显式标记 `[data-gs-ui="verdict"]`，同一文件须在其后用 `@media (prefers-color-scheme: dark)` 将同一选择器的背景改为 `var(--gs-page)` 或 `var(--gs-surface)`。普通内容卡片和推广横幅禁止铺满深墨底。 |
| 低价、降价、低风险 | `low` · #4D7C0F / #A3E635 | 只配 `surface`、`page`。亮色分别约 4.99∶1、4.61∶1，配 `subtle` 仅 4.37∶1，禁止使用。 |
| 低价软标签 | `low-on-soft` | 配 `tag-low` 或 `accent-soft`，同时列出节省额或比例。 |
| 高价、涨价、高风险 | `high` · #C2410C / #FB923C | 配 `surface`、`page`、`subtle`。软标签用 `high-on-soft` 配 `high-soft`。 |
| 基准与缺失 | `baseline`、`text-muted` | 基准、无数据和待核验使用中性色，不能从空值推断价格方向。 |
| 中度提示与信息 | UI-02C 拟登记 `warn`、`info` | 仅配 `page`、`surface`。#B45309 配亮色 `subtle` 约 4.40∶1，禁用。 |
| 品牌点缀 | `accent`、`graphic`、`accent-border` | 限标志角点、导航线、标题下划线、地图脉冲和窄指示条。禁用作实心推广按钮或横幅。 |
| 对话框遮罩 | UI-01 拟登记 `scrim` | 亮色由 `effects` 生成，暗色由 `dark` 覆盖。暗色遮罩须压暗背景，禁止用浅色 `baseline` 混色。 |

独立传递信息的图形在实际背景上至少达到 3∶1。价格端点使用受检的 `bar-low`、`bar-high` 等图形色。IP 结论框以 `page` 为底，其中低风险和中度风险指示条在亮色下约为 2.85∶1 和 2.94∶1。仅当紧邻文字完整表达同一风险等级时，才可按 `CONTRAST_ALLOWLIST` 的 `redundant` 类别和 `visible-text` 支持条件登记具体用途。删掉文字的反例必须失败。豁免不扩展至正文、独立地图点或整套色盘。

### 2.2 字阶、布局与动效

| 项目 | 沿用的默认值 | 约束 |
| --- | --- | --- |
| 容器 | 主内容上限 1200px，文章上限 680px，桌面 / 移动内边距 24 / 16px | 区块间距默认 48 / 24px，卡片内边距默认 24 / 16px。模板已有专用 Token 时优先沿用。 |
| 排版 | 通用 H1 36 / 30px，H2 22px，卡片标题 18px，正文 16px，紧凑正文 15px，元信息 13px | 每页一个 H1，标题允许自然换行。首页、套餐和指南使用各自的标题字阶。 |
| 价格 | `font-price`、`numeric-variant`，价格行 16 / 15px | 金额与百分比使用 `tabular-nums`。保留币种、正负号、计费周期和平台。 |
| 表面 | 控件、卡片、面板圆角默认 12、16、20px，边框 1px | 普通卡片靠边框分层，悬停和浮层使用对应阴影变量，不改变命中区域。 |
| 交互 | 最小触控目标 44 × 44px，焦点环 3px，偏移 2px | 焦点可见，触控可达，不依赖悬停。异步操作在 100ms 内给出反馈。 |

动画、过渡、关键帧与变换集中在 `app/public-motion.css`，时长引用 `motion-fast`、`motion-base`、`motion-slow`（120 / 220 / 480ms）。`prefers-reduced-motion: reduce` 时关闭非必要动效。价格与表格行不做入场淡入。避免循环装饰、布局位移和遮挡。日期按语言显示，保留机器可读的 `time` 和 `dateTime`，缺失日期不推测。

## 3. 七类共享组件

### 3.1 按钮、卡片与合作推广

复用 `[data-gs-ui="button"]`，默认描边，主操作增加 `data-gs-variant="primary"`。弱操作使用文字链接，危险操作保留独立的确认和状态说明。同一视觉区域只保留一个指向同一目标的主要入口。可点击整卡内不得嵌套冲突链接。

`IpCheckPromoBanner` 和 IP 检测页合作区采用 `[data-gs-ui="card"]`、`surface`、`border` 和标准按钮，可用 `--gs-rule`（3px）作左侧细指示条。调整样式时保留 `PartnerTrackedLink`、`TrackedLink`、链接目标、UTM、事件名、按钮键、展示位置和原有的 `rel="sponsored noopener noreferrer"`。旧模板仍有调用时，先验证其局部作用域，不能靠把新样式塞入豁免文件避开检查。

### 3.2 输入与原生下拉框

标签与输入关联，错误和帮助文字能被读屏器识别。标准单选下拉框使用 `[data-gs-ui="select"]`，最小高度取 `--gs-control-height`，目标高度 44–48px。使用 `appearance: none` 及 WebKit 对应声明、零块向内边距、`padding-inline: var(--gs-space-12) var(--gs-space-36)` 和 1.25 行高，右侧保留一个垂直居中的语义色箭头。长地区名和币种代码须可辨识。

联系表单的 Canvas 下拉框不套会剥离边框的 `FieldFrame`。核对 `#contact-form` 跳转后首项未被吸顶导航遮住。汇率换算器已有可见外框和箭头，应检查原生选择层与展示层对齐，避免重复箭头。自定义币种弹窗不套原生下拉框规则。系统原生菜单按目标浏览器和操作系统实测。

### 3.3 搜索、对话框与抽屉

沿用 `PublicDialog` 和 `dialog.gs-dialog::backdrop`。打开时聚焦合理的初始控件，限制焦点与背景滚动，遮罩覆盖完整视口。支持 Escape、关闭按钮和点击遮罩退出，关闭后焦点返回触发器。移动端可复用底部抽屉。`PublicCurrencySelect` 使用按钮与 `role="listbox"`，单独验证选中项、方向键、确认、取消、焦点恢复和暗色遮罩。

### 3.4 导航、套餐切换与筛选胶囊

桌面主导航的 `.gs-nav-indicator` 保持 `bottom: var(--gs-space-10)`，服务端当前项下划线贴近文字。页面跳转使用链接与 `aria-current`，页内互斥面板使用选中状态和键盘切换。套餐概览入口与具体套餐分开。套餐名、价格、当前项和不可用原因均可读，长标签不得截掉价格。

`PublicMapCapsules` 的横向滚动局限于胶囊栏。隐藏粗滚动槽时保留触控横滑、键盘聚焦自动滚入视口及清晰的选中提示。不要给整页或所有数据表统一隐藏滚动条。

### 3.5 表格、价格行与宽内容

按本地价、折算价、基准差异、税费、来源和日期保持语义顺序。移动端优先信息卡或逐步展开。宽表只保留**一层**横向滚动容器。

| 场景 | 优先复用的滚动层 |
| --- | --- |
| 产品套餐对比矩阵 | `.gs-overflow-table-scroll` |
| 产品价格表 | `.gs-product-table-scroll` |
| 调价历史 | `.gs-history-tablewrap` |
| IP 指南宽表 | `.gs-ip-table-wrap` |

检查 Flex 或 Grid 内容轨道的最小尺寸，按需用 `min-width: 0` 或 `minmax(0, 1fr)` 允许收缩。超宽时仅该层 `overflow-x: auto`，实测能滑到末列。桌面能自然容纳时不强制滚动。禁止用整页裁切掩盖溢出。

### 3.6 地图、统计与异步状态

调价雷达的圆点、脉冲和事件气泡按当前筛选结果的最新事件定色。即使同国既涨又跌（`mixed`），也按 `latestEvent.direction` 将降价映射为 `low`，涨价映射为 `high`。带百分比的胶囊与事件对应，只展示总次数的徽章可用中性。无事件的监测点保留监测状态，不能推断成涨价。

组件分别检查默认、悬停、激活、焦点、禁用、加载、错误、空态和展开状态。加载、占位符 `—`、未知及不适用的字段不设置 `data-tone`。IP 重新检测不得显示上次时区告警，自定义查询不沿用本机时区结论。失败时给出可执行的下一步。

### 3.7 品牌标识与操作图标

`BrandIcon` 沿用[品牌资产登记](product-brand-asset-register.md)和已审核的本地资源。图片失败或缺失时依次使用可用的标准图标、可见的首字母徽标。前台装饰态保留可见字母并使用 `aria-hidden="true"` 避免重复朗读。传达独立信息时提供可访问名称。后台 `appearance="admin"` 保持原有行为。操作图标来自标准图标库，外链只放一个外链图标，不用字符模拟按钮。

## 4. 价格一致性是界面验收的一部分

先固定产品、套餐、周期、默认计费平台及可发布数据范围，再计算显示值。沿用 [getDefaultPlanRegions](../ai-price-site/lib/public-pricing-model.ts) 和 [getPricingPagePlan](../ai-price-site/lib/pricing-page-facts.ts)。不得手写第二套平台选择逻辑。适用的实验锁按 [SEO 政策](SEO_POLICY.md)处理。无合格价格时显示待核验或不可用，缺少美国价格时不得把其他地区标为美国。

**每个套餐切换项先取得该套餐自己的默认平台记录。** 用同一组记录计算 `minUsd`、美国参考价和 `hasDiscount`，无基准不显示折扣。不得跨平台直接对 `product.plans[].regions` 求极值。切换后，首屏说明、地区表、价格分布、购买力工时、调价说明、报告和结构化数据应与对应套餐保持同一口径。购买力仅选有有效收入证据的地区，另标覆盖范围。

中文 Plus 迁移时，用以下样本回归验证。同一月付套餐含 39 条 iOS 记录（每条 20 美元，含美国）和 10 条 Web 记录（每条 1 美元）。默认平台应为 iOS。首屏、表格和分布统计均应覆盖 39 个地区，最低价与切换项均为 20 美元，美国基准 20 美元，无折扣。核对 `Dataset.spatialCoverage` 的地区集合、`variableMeasured` 的平台、`dateModified` 的来源和 `FAQPage` 与可见问答的一致性。另测无价格、仅 Web、缺少美国基准和计划切换。样本不代表生产价格。

切换模板前后以同一数据快照对照标题、摘要、H1、首屏、URL、canonical、robots、hreflang 和 JSON-LD。历史混用修正导致的差异逐项列明交审。V8 决策与生效时间分开登记，归档以实际记录为准。若终止分流，检查已同意统计的每次有效访问恰好一条 `page_view`，拒绝时零条。验证迟同意、刷新、站内进出和实验字段清除。指纹文件变更按[发布规范](RELEASE.md)单独验证回退。

## 5. 样式检查与运行时变量

### 5.1 从当前清单迁移到完整检查

基线的 `STYLE_FILES` 登记 14 份。T-05A 登记后为 **18 份受检 + 4 份冻结豁免**。以下数量是迁移基线，新增已登记的合规样式后可以增长。先将相对 `app/` 的脚本路径归一到前端项目根，再递归核对 `app/`、`components/` 和 `public/`。出现未登记 CSS 时 `--check` 必须失败并报告路径。

| 分类 | 相对前端项目根的文件 |
| --- | --- |
| 4 份基础 | `app/public-tokens.css`、`app/public-base.css`、`app/public-components.css`、`app/public-motion.css` |
| 4 份地区与列表 | `app/public-country.css`、`app/public-country-index.css`、`app/public-product-country.css`、`app/public-listing.css` |
| 6 份辅助与兼容 | `app/public-auxiliary-article.css`、`app/public-auxiliary-contact.css`、`app/public-auxiliary-evidence.css`、`public/styles/v7-auxiliary-tools.css`、`public/styles/v7-auxiliary-states.css`、`app/en/public-english.css` |
| UI-02C 新纳入 3 份 | `app/public-ip-check.css`、`app/public-ai-plan-radar.css`、`app/zh/games/games.css` |
| T-05A 新纳入 1 份 | `app/public-quota-reset.css` |
| 仅限 4 份冻结豁免 | `app/globals.css`、`app/zh/games/[slug]/game.css`、`components/ManagedContent.module.css`、`components/PriceEvidencePages.module.css` |

豁免只针对既有路径的扫描分类，禁止借道加入新页面规则。逐个检查逗号分组中的选择器，首个类名必须精确匹配 `.gs-public-unified`。同元素用 `.gs-public-unified.gs-radar`，后代用 `.gs-public-unified .gs-radar-card`。拒绝 `.gs-public-unified-fake`。关键帧步骤不按元素选择器处理。除生成的 Token 外，不允许字面量颜色（含变量回退色）、字面量字号或非变量阴影。

### 5.2 明确区分设计变量与运行时值

UI-02C 检查每个 `var(--gs-*)` 引用，来源须为生成的 Token、受检样式中有效的局部声明，或下表逐名登记的运行时赋值。后者只传递组件状态和测量结果，禁止用前缀通配、任意回退值或无作用的占位声明绕过检查。

| 运行时变量 | 赋值组件 | 用途 |
| --- | --- | --- |
| `--gs-indicator-left`、`--gs-indicator-width` | `PublicHeader` | 当前导航项位置和宽度 |
| `--gs-count`、`--gs-selected`、`--gs-fraction` | `PublicControls` | 分段数量、选中索引和比例条 |
| `--gs-bubble-x`、`--gs-bubble-y`、`--gs-bubble-half-width`、`--gs-bubble-height` | `PublicWorldMapStage`、`HomepageMap` | 气泡锚点与边界测量 |
| `--gs-jelly-x`、`--gs-jelly-y`、`--gs-jelly-width`、`--gs-jelly-height`、`--gs-jelly-origin` | `PublicWorldMapStage`、`HomepageMap` | 胶囊选中层的位置、尺寸和变换原点 |
| `--gs-ranking-height` | `HomepagePricing` | 首页排行高度 |
| `--gs-product-plan-count`、`--gs-product-row-offset` | `ProductCanvasPricing` | 套餐列数与排序位移 |
| `--gs-plan-list-height` | `PlanCanvasPricing` | 套餐列表高度 |
| `--gs-country-list-height` | `CountryCanvasPricing` | 地区列表高度 |
| `--gs-guide-grid-height` | `GuideCards` | 指南网格高度 |
| `--gs-stagger` | `CountryCanvasPricing`、`GuideCards`、`DbAiPricingClient` | 错峰动效延迟 |

新增运行时变量须同步登记名称、组件、用途和赋值证据，验证测量前、测量后和减少动态效果三种状态。基线有 21 个已确认变量。`--gs-radius-md` 是错误引用，UI-01 改用 `--gs-radius-control`。`--gs-product-table-height` 只有 `auto` 回退，尚未确认赋值方。开启严格检查前核对该规则，按证据清理或补实，不列入豁免。若需修改清单以外的文件，先更新该批次范围。

[检查器测试](../ai-price-site/scripts/public-design-tokens.test.mts)须覆盖合法动态赋值、伪根类、未知变量、未登记文件、未通过对比度的文字及缺少文字支持的装饰条。新增前景或状态色必须在 `inspectContrastPolicy` 明列合法背景并校验两种主题。静态检查通过后仍需核对浏览器中的实际层叠与交互。

## 6. 新页面与组件的十项准入检查

1. 确认路由、现有模板、语言和用户任务，标出不可变的价格、SEO、统计与实验边界。
2. 复用画布根类、共享组件和同构语言布局，核对页面只有一个 H1。
3. 核对样式文件登记、变量来源、背景搭配和亮暗对比度。不给业务文件增加裸色或字号。
4. 检查首屏、切换器、明细和结构化数据的计费平台与价格一致，缺失、过期和待核验状态如实呈现。
5. 在桌面 1280×720、移动 390×844 各验亮色和暗色。修复前后记录关键节点的计算样式、边界和滚动尺寸，未复现的子项不盲改。
6. 验证 `document.documentElement.scrollWidth <= window.innerWidth`，检查窄列、长标签、横滑末列、锚点与吸顶遮挡。
7. 实测 Tab、Enter、Space、方向键、Escape、焦点返回、触控和减少动态效果，检查图标与表单的可访问名称。
8. 测试适用的加载、错误、空态、展开、重试和图片失败，检查控制台、滚动锁和布局跳动。
9. 比对外链属性与追踪参数，使用隔离测试核对授权统计，禁止通过真实广告点击制造验收记录。
10. 按[测试矩阵](TESTING.md)执行相关门禁并报告已验证、仅核对源码和未验证项。样式改动运行 Token 检查和 `npm run preflight:code`。涉及路由模板或页面结构再单列 `npm run check:sitemap`、`npm run check:country-pages`。文档单独变更只检查链接、格式、文件范围和受保护文件隔离。
