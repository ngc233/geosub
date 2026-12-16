# 03 界面与设计系统

GeoSub 专项细则正式版 v1.0　经项目负责人批准，自 2026 年 12 月 16 日起生效。

## 现行基准　先认页面，再选组件

公开站沿用 **GeoSub Canvas 画布体系**。浅色用暖灰画布、白色面板和深墨色主按钮，深色跟随系统，保持相同的信息层级。价格数字等宽对齐，首屏让用户看清套餐、计费平台、价格范围和更新时间。

- **新公开页**检查正文是否在 `.gs-public-unified` 下。顶栏已统一，不能据此判断正文也已迁移。品类列表参考 `PricingListPage`，产品概览参考 `ProductCanvasOverview`，套餐详情先核对路由实际使用的模板。新增产品复用模板，多语言共用布局。中文 ChatGPT Plus 已纳入 [Canvas 路由测试](https://github.com/ngc233/geosub/blob/0f861be2b169f749ad602cb49ae97adc0e3713c5/ai-price-site/lib/plan-canvas.test.mts#L9-L16)，旧文档列出的例外与当前实现有差异。
- **管理后台**使用 `[data-admin-theme]` 和 `AdminSegmentedControl` 等后台组件。浅灰底、轻阴影卡片、蓝色选中态。桌面和手机页标题分别为 24、20 px，字重 600。正文 14 px，卡片和控件圆角分别为 16、8 px。登录页保留独立浅色样式。

## 前台样式速查

以下为默认值，成对尺寸按桌面、手机排列。模板有专用变量时优先沿用。代码引用 `--gs-*`，表中色值只供核对。修改源文件 `design/design-tokens.json` 与相应暗色配置后由生成器更新 CSS，不手改生成文件，不给单页自建色盘。

| 项目 | 现行标准 |
| --- | --- |
| 画布与面板 | `--gs-page` 浅色 #F6F6F3、暗色 #111315。 `--gs-surface` 浅色 #FFFFFF、暗色 #1A1D20。 |
| 主操作与数据色 | 主按钮底色用 `--gs-text`，文字用 `--gs-on-primary`。低价用 `--gs-low`，只配画布或面板。高价用 `--gs-high`。同时写明方向与数值，缺失值用中性色。 |
| 字阶 | 通用 H1 36 / 30 px，每页一个。H2 22 px，正文 16 px。价格行 16 / 15 px，使用 `--gs-font-price` 与 `--gs-numeric-variant`。 |
| 布局 | 内容限宽 1200 px，文章 680 px。页面与卡片内边距 24 / 16 px，区块间距 48 / 24 px。控件、卡片、面板圆角依次为 12、16、20 px。 |
| 动效与反馈 | `--gs-motion-fast`、`--gs-motion-base`、`--gs-motion-slow` 三档分别为 120、220、480 ms。价格行不淡入。系统要求减少动态效果时关闭非必要动画。异步操作须在 100 ms 内反馈。 |

## 用地区价格明细验收

以补充税费说明为例，沿用 `PlanCanvasPricing` 的地区行和 `PublicDisclosure` 展开区。默认保留本地价、折算价、差异和税费摘要，展开查看来源与日期。缺失税费显示待核验，不能按零税费计算。手机优先逐行展开，宽表只留一层横向滚动，能滑到末列，整页不得横向溢出。

受影响页面在 1280×720 和 390×844 各查系统明暗两态。后台按实际支持的主题检查，独立登录页在两种系统设置下均应保持浅色。改共享组件须抽查代表页。

正文对比度至少 4.5∶1，独立传意图形至少 3∶1。触控目标至少 44×44 px，焦点环宽 3 px、偏移 2 px。复用已验证的组件且配色、背景与尺寸不变时，沿用测量证据，仍核对实际显示。用键盘和触控检查展开、收起、长文本和金额，覆盖适用的悬停、激活、禁用、加载、空态和错误重试。

## 仓库依据

GeoSub v2.50.1，前端路径相对 `ai-price-site/`。

[前台组件与模板边界](https://github.com/ngc233/geosub/blob/0f861be2b169f749ad602cb49ae97adc0e3713c5/docs/DESIGN_SYSTEM.md#L9-L119)　[实际样式变量](https://github.com/ngc233/geosub/blob/0f861be2b169f749ad602cb49ae97adc0e3713c5/ai-price-site/app/public-tokens.css#L3-L221)　[后台视觉与控件](https://github.com/ngc233/geosub/blob/0f861be2b169f749ad602cb49ae97adc0e3713c5/docs/rfc-admin-information-architecture-2026-10-28.md#L152-L180)　[地区价格行](https://github.com/ngc233/geosub/blob/0f861be2b169f749ad602cb49ae97adc0e3713c5/ai-price-site/components/PlanCanvasPricing.tsx#L611-L711)　[界面验收](https://github.com/ngc233/geosub/blob/0f861be2b169f749ad602cb49ae97adc0e3713c5/docs/DESIGN_SYSTEM.md#L171-L180)
