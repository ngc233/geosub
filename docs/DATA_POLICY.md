# GeoSub 数据政策

状态：v2.10 规范基线  
生效日期：2026-08-25

## 1. 目标

GeoSub 的公开数据必须可追溯到明确来源、计费平台、地区、套餐、价格类型、采集时间和汇率基准。数据完整性优先于页面填充率。

## 2. canonical 数据链路

公开页面、地图、价格表、报告和 SEO 元数据必须从同一 canonical dataset 派生：

```text
官方或受控采集来源
  -> price_observations
  -> 自动/人工复核与质量状态
  -> published region_prices
  -> 公开读模型
  -> 页面、报告、SEO 与结构化数据
```

不得从当前 DOM、截图、营销文案或搜索摘要反向生成正式数据。

## 3. 核心实体与必备字段

### 3.1 产品与套餐

必须明确：产品、品牌、分类、套餐、计费周期、套餐状态、官方入口和数据来源范围。

相似名称的套餐不能仅靠显示名称区分；slug 和 canonical plan spec 是稳定身份。

### 3.2 地区价格

公开价格至少包含：

- 国家或地区代码。
- 当地数值和货币。
- 折算美元价格。
- 计费平台和计费周期。
- 来源名称或来源入口。
- 价格采集时间与汇率日期。
- 发布状态与数据质量。

税费、风险、购买条件和复核时间在有数据时附加，但不能代替上述价格身份。

## 4. 计费平台口径

- App Store、Web、Google Play 和其他平台是不同数据范围，不能静默混合。
- 当前价格页默认平台优先顺序与界面保持一致：App Store、Web、Google Play、全部诊断数据。
- 标题、最低价、最高价、基准价、覆盖地区数、地图、榜单和报告必须声明或继承同一平台范围。
- “全部”只能用于诊断或用户显式选择；不能作为默认统计口径制造更大覆盖数字。
- 分类卡和 SEO 摘要必须使用与目标落地页默认展示一致的平台口径。

## 5. 价格状态与质量

公开层只把符合发布策略的记录当作正式价格。状态至少区分：

- `verified`：证据和重复样本满足自动或受控复核要求。
- `estimated`：可解释估算，但不能与正式标价混淆。
- `pending_review`：等待核验，不参与正式极值和推荐。
- `stale`：超过允许新鲜度，不作为当前结论。
- `unknown`：数据不足。

页面不得把“有观测”写成“已核验”，不得为了完整列表把 pending 或 stale 混入正式排行。

## 6. 来源与证据

来源和 GeoSub 引用必须区分：

- **Source**：原始价格、汇率、税务或收入数据来自哪里。
- **Citation**：外部用户如何引用 GeoSub 整理后的数据集或报告。

来源状态应尽量具体到官方页面、App Store、受控提供方或人工整理。`Official website` 之类模糊描述不足以支持复杂数据结论。

不在公开前端展示长期依赖人工逐条核实、且没有可维护流程的字段。确需人工覆盖时必须记录独立证据、操作者、理由和时间，并保持例外属性。

## 7. 汇率

- 数据库保存价格对应的当地货币和折算时使用的汇率基准。
- 公开转换只使用可用且未过期的汇率。
- 缺失或过期时显示不可用或新鲜度警告，不使用硬编码回退汇率。
- 当前生产同步和过期门槛由运行环境及检查脚本控制；修改门槛属于数据政策变更。
- 页面必须区分价格采集日期、汇率基准日期和当前页面更新时间。

## 8. 税费与购买条件

- 税费说明是背景证据，不默认对 App Store 标价重复加税。
- 必须区分税费可信度、来源类型、处理方式和复核状态。
- 账号地区、付款方式、礼品卡和购买入口只有在有证据时显示为已确认。
- 未知条件显示未知或不展示，不得推断“可购买”“需要当地卡”等结论。

## 9. 购买力与巨无霸参照

- 收入负担和地区标价是两个不同维度。
- 收入数据只有在覆盖率、美国基准、指标有效性和新鲜度门槛全部通过时才发布。
- 当前完整性门槛包括至少 80% 价格地区覆盖和有效美国基准；具体实现以 `lib/affordability.ts` 为准。
- 巨无霸价格是生活化消费参照，不替代收入负担，也不直接给出购买建议。
- 没有当地巨无霸数据时明确显示缺失，不进行无依据插值；已批准的区域参照必须标注。 [BND]

## 10. 新鲜度与异常处理

- 价格、汇率、税务、收入和套餐复核分别保存时间，不合并成一个“更新时间”。
- 生产门禁拒绝过旧正式价格、极端异常价格和无效低价。
- 采集失败不得删除上一个有效正式价格；应保留最后成功值并显示其真实日期。
- 数据更新导致极值或覆盖数变化时，所有派生输出必须在同一版本中同步。

## 11. 报告与导出

报告至少包含产品、套餐、地区、当地价格、统一货币折算、相对基准、税费说明、来源、价格时间、汇率时间、生成时间和数据版本。

- PDF 服务引用和分享。
- CSV/JSON 服务机器处理。
- 各语言页面下载对应语言报告。
- 每个产品/套餐使用稳定 canonical report URL，避免为每次生成创建可索引重复 URL。

## 12. 数据变更门禁

以下操作必须单独审批并先有可验证备份：

- 生产 SQL、批量回填、数据删除或状态批量提升。
- 修改价格审核函数、异常阈值或汇率过期门槛。
- 改变默认计费平台或统计口径。
- 用新数据源替换现有正式来源。

本地空数据库、测试夹具或影子迁移结果不能作为生产数据异常的证据。

## 2026-10-09 待审核套餐登记

已确认身份但地区价格范围尚未核验的新套餐可以显式review_only登记。此时可以不填写价格合理区间，避免编造阈值；采集器必须保持套餐review、观测异常待审核，不能自动发布。目录检查必须拒绝review_only套餐处于published状态。解除review_only需真实地区证据、明确合理区间及受控发布，不能把未配置阈值当作自动通过。ChatGPT Pro500使用此流程。2026-10-18 用户明确批准扩展至 Canva Pro/Business 与 Notion Plus 的已核实月付 App Store 条目：仅精确匹配带月付身份的名称，套餐保持 review、观测异常待审，产品保持草稿；年付、素材包、旧 Teams 及周期不明的 Notion Business 不纳入映射。不得据此发布产品或价格。 [APR-H-0001]

## 2026-10-22 Spotify 官网自动发布

用户批准先选公开价格清楚的产品打通自动闭环、异常隔离和恢复，不依赖逐条人工审核。本例外仅覆盖 Spotify 美国官网 Individual / Family 的明确月付后续正价，平台固定 Web、货币 USD，与 iOS 正式价格完全分开。必须保留官方页面结构化套餐 ID、地区、明确周期和来源 hash。 [APR-H-0002]

来源专属规则 `spotify-us-monthly-stability-v1`：最新三个独立同价样本跨度至少 24 小时、相邻至少 6 小时、最老不超过 7 天、最新不超过 48 小时；相对现有 Web 价格变化超过 30% 时改需五个稳定样本跨度至少 72 小时。缺失或异常证据阻断当前序列，后续正常样本满足条件后自动恢复。首次产品发布必须整组目标套餐通过。异常不创建人工必审队列、不删除历史有效价格，重试不凑稳定样本。不改变 App Store 默认规则、其他 Web 试点状态、税费/付款可用性口径、中文 Plus 实验或现有索引质量门槛。

## 2026-10-25 Spotify 地区官网扩展

用户批准扩展 Spotify 官网价格的地区覆盖。上述美国限定由来源专属规则 `spotify-regional-monthly-stability-v2` 取代；首批允许美国、尼日利亚、英国、澳大利亚的官网 Individual / Family 月付后续正价，分别按官方页面地区、货币、套餐 ID 和周期独立核验。仍需三个同价独立样本跨至少 24 小时、相邻至少 6 小时；价格相对既有地区价变动超过 30% 时需至少五个样本跨 72 小时。非美元地区还必须有两日内有效汇率与已发布的美国同套餐基准，缺任一项不得发布。来源仍固定 Web，不与 App Store 价格混合；失败保留最后有效价。增加地区不自动批准生产采集、回填、推送或部署。 [APR-H-0003]

同日用户进一步明确批准尽量覆盖官网地区，并在自检通过后推送部署。范围扩展为 `spotify-official-markets.json` 审核清单中的 179 地区、353 个现有套餐地区组合；5 个 Standard／Platinum 地区保留排除原因，5 个无 Family 地区只采 Individual。官网实际计费币种与国家默认币种分别保存；不把美元官网价按当地货币解释，不改写既有国家默认币种。Family 固定六人整组月费，不混入四人版本。缺少的 21 个国家目录条目与 Spotify 唯一任务在备份后的幂等配置事务内补齐。既有采样、汇率、美国基准、异常隔离与平台规则不变；本次授权不包括人工绕过审核或伪造历史样本。 [APR-H-0004]

同日用户进一步明确批准补齐其余 5 地区并单独建立 Standard／Platinum，自检后推送部署。范围现为 184 地区、363 个套餐地区组合。Standard（单账号）与 Platinum（最多 3 名同住成员，整组月费）按独立官方 ID、人数、币种、周期与月付正价核验，学生和一次性付费不映射；注册先置 review，仍由真实跨 24 小时样本和有效汇率自动发布。只有这两个美国未销售的区域套餐允许美国基准与差价为 NULL，不借用其他套餐、不编造美国价格、不将未知记为 0%。Individual／Family 的美国基准要求不变。这是新增套餐所需的明确来源规则，不改变其他来源、平台、默认统计或索引政策。 [APR-H-0005]

## 2026-10-25 Apple Music official Web automation

User explicitly authorized the existing five-market Apple Music pilot to collect, automatically review and publish, followed by deployment after verification. Rule `apple-music-monthly-stability-v1` covers only US/BR/TR/JP/DE Individual/Family/Student regular monthly official Web prices. Exact localized plan-tile IDs, headings, monthly currency/amount, final country URL and page locale must agree; trial, FAQ and Apple One prices are excluded. The new v2 parser's real independent samples must satisfy the same three-sample/24-hour, six-hour spacing, freshness, large-change five-sample/72-hour and FX/US-baseline gates as Spotify. All three plans must pass for a market. Legacy v1 pending samples remain evidence only and cannot qualify. Product publication, report refresh and cache invalidation use the existing canonical Web dataset. Failure isolates evidence and later stable samples recover automatically. No iOS, other-source or index-promotion policy changes. [APR-H-0006]

Later the same day the user explicitly expanded coverage to every available Apple Music region and requested collection and publication throughout that scope. The reviewed `apple-music-official-markets.json` inventory accounts for all 172 markets on Apple's media-services availability page and 458 actual monthly plan-market combinations: Individual/Family everywhere, Student in 114 markets. This supersedes the five-market coverage limit and the assumption that every market offers all three plans. A market's actual offered plan group must pass atomically; missing Student offers are not invented. The original five markets retain their HTML evidence identity and sample history. Additional markets use Apple's anonymous Web renewal-offers response with exact reviewed storefront header, canonical product ID/type, renewal period P1M, regular renewal price, currency marker and response hash; the country-facing public URL and actual JSON evidence URL are distinct and retained. Explicit Web charge currency prevails over national/default or App Store currency (including Iceland's explicit US$ Web offer). No App Store observations are borrowed. All stability, freshness, FX and US-baseline requirements remain unchanged; production configuration retains the task, existing evidence and collection schedule. No additional authorization step is required for this already approved Apple Music expansion and its standard verified deployment. [APR-H-0007]

## 2026-12-31 Kimi 美区 Plus iOS 准入条件

产品负责人确认 [Kimi 海外 iOS 应用](https://apps.apple.com/us/app/kimi-your-personal-ai-agent/id6826112518)为官方来源。须同时核对 App ID `6826112518`、开发者 `NOVASCENT PRIVATE LIMITED`（`6825736926`）和 Bundle ID `com.moonshot.kimichat-oversea`。保留原应用 `6474233312` 的 Moderato、Allegretto、Allegro、Vivace 四档历史身份、价格和核验日期，不改名、不覆盖、不跨应用续鲜。 [REQ]

本次只登记美国商店（`US`）、`ios` 平台的两个独立新套餐。下表金额是核验基线，不得硬编码为永久售价。年费按整年金额核验，不得除以 12 作为月付报价。 [REQ]

| 套餐 slug | Apple 原始内购项 | 计费周期 | 美区核验基线 |
| --- | --- | --- | --- |
| `ios-plus` | `Plus` | `monthly` | USD 19.00 |
| `ios-plus-yearly` | `Plus Annual Plan` | `yearly` | USD 180.99 |

**分流与审核。** 阶段 D 须在写入 `price_observations` 前按应用身份、商店、平台、商品名、套餐和周期逐项核对白名单。39 区 312 条候选中，其余 310 条（其他 38 区全部 304 条及美区另 6 条）只留候选证据，严禁进入正式观测。不得把美区周期映射套用到其他商店。身份、周期或价格证据有冲突时保留待核。 [REQ]

即使命中白名单，也须按第 2、5、12 节核实合理价格区间、真实采集样本和审核结果。产品负责人单独批准相应套餐的正式报价发布前，审核链路必须阻止发布，包括其他任务触发的全局自动审核。仅跳过 Kimi 当轮审核不足以隔离风险。不能保证隔离时，继续只保存候选，不写入可被自动批准的观测。 [BND]

**标价与新购资格。** 2026-12-28 美区原生 App Store 核验仅作周期映射证据，禁止从截图或历史候选直接生成、回填正式报价。标价核实不代表可新购。阶段 B 按月付、年付分别补充 Apple 系统新购确认页证据。若发布前某档仍缺该证据，其新购资格保留为 `unknown`，须先另案批准、实施并验证参考标价隔离，方可作为参考标价发布。该档不得进入新购排名、极值或推荐，也不得通过报告、元数据或结构化数据作出可新购的承诺。 [BND]

**索引与发布边界。** 本批不授权借新套餐自动扩大 Kimi Sitemap 路由。继续执行[索引政策](SEO_POLICY.md)的编辑质量、多地区覆盖及预算门禁。缺价门禁 `published App Store products missing published prices` 归零前继续暂缓重发 2.56.6，归零后仍须另行审批。 [BND]

本次[阶段 C 批准登记](APPROVALS.md#2026-12-31-kimi-美区-plus-ios-准入条件)仅覆盖两份政策文件的编写、自测及通过后的提交、推送和建 PR。阶段 B 补证不阻塞本次登记。本次不授权合并、启动阶段 D、操作生产数据库、发布报价、部署或提交 IndexNow。 [BND]
