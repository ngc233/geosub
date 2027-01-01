# GeoSub 批准登记表

## 登记说明

本表“历史授权”部分登记已核对的 11 条历史授权，来源限于 `DATA_POLICY.md` 与 `SEO_POLICY.md`。历史记录不等于本次新授权，全部初始为“待追认”；追认由产品负责人逐条确认后另开 PR 更新。

“原话”统一记为“历史记录，原话缺失”，不将政策中的转述冒充用户原话。“日期”采用原文记载的授权日期，不以 Git 提交日期替代。“关联提交”指引入该政策授权记录的提交；查不到时写“未找到”。已查询这些提交的 GitHub 关联 PR，均未找到，因此“关联 PR”统一写“未找到”。

“范围”保留原文的前提与限制；“不包括”再次逐字摘录相关排除及保留边界，重复内容不构成新增授权。英文原文不翻译，段落间仅用换行分隔。登记中的历史范围扩展与取代关系沿用原文，不将历史例外扩展为其他操作的许可。

未来审批要求与授权边界不单独编号或登记。两份政策的编号及 `[REQ]` / `[BND]` 标记留待第⑤项；其中 SEO_POLICY.md 原第 149 行仅作为 Pro 200 记录的边界原文引用，不新增历史授权条目。

2026-11-04 产品负责人阅读 Claude 整理的 11 条历史授权通俗说明后答复：「全部确认」。追认只确认这些历史授权确实发生过，范围仍以原文为准，不构成新的或更大的授权。

## 历史授权

| 编号 | 日期 | 原话 | 范围 | 不包括 | 关联 PR | 追认状态 | 关联提交 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| APR-H-0001 | 2026-10-18 | 历史记录，原话缺失 | 2026-10-18 用户明确批准扩展至 Canva Pro/Business 与 Notion Plus 的已核实月付 App Store 条目：仅精确匹配带月付身份的名称，套餐保持 review、观测异常待审，产品保持草稿；年付、素材包、旧 Teams 及周期不明的 Notion Business 不纳入映射。不得据此发布产品或价格。 | 年付、素材包、旧 Teams 及周期不明的 Notion Business 不纳入映射。不得据此发布产品或价格。 | 未找到 | 已追认（2026-11-04） | [`99e6c0653fabd0a6843990b27ba85066306b8c32`](https://github.com/ngc233/geosub/commit/99e6c0653fabd0a6843990b27ba85066306b8c32) |
| APR-H-0002 | 2026-10-22 | 历史记录，原话缺失 | 用户批准先选公开价格清楚的产品打通自动闭环、异常隔离和恢复，不依赖逐条人工审核。本例外仅覆盖 Spotify 美国官网 Individual / Family 的明确月付后续正价，平台固定 Web、货币 USD，与 iOS 正式价格完全分开。必须保留官方页面结构化套餐 ID、地区、明确周期和来源 hash。<br>来源专属规则 `spotify-us-monthly-stability-v1`：最新三个独立同价样本跨度至少 24 小时、相邻至少 6 小时、最老不超过 7 天、最新不超过 48 小时；相对现有 Web 价格变化超过 30% 时改需五个稳定样本跨度至少 72 小时。缺失或异常证据阻断当前序列，后续正常样本满足条件后自动恢复。首次产品发布必须整组目标套餐通过。异常不创建人工必审队列、不删除历史有效价格，重试不凑稳定样本。不改变 App Store 默认规则、其他 Web 试点状态、税费/付款可用性口径、中文 Plus 实验或现有索引质量门槛。 | 异常不创建人工必审队列、不删除历史有效价格，重试不凑稳定样本。不改变 App Store 默认规则、其他 Web 试点状态、税费/付款可用性口径、中文 Plus 实验或现有索引质量门槛。 | 未找到 | 已追认（2026-11-04） | [`b2de8edf3e91a3a19c428424e6cfd61cbe7b9543`](https://github.com/ngc233/geosub/commit/b2de8edf3e91a3a19c428424e6cfd61cbe7b9543) |
| APR-H-0003 | 2026-10-25 | 历史记录，原话缺失 | 用户批准扩展 Spotify 官网价格的地区覆盖。上述美国限定由来源专属规则 `spotify-regional-monthly-stability-v2` 取代；首批允许美国、尼日利亚、英国、澳大利亚的官网 Individual / Family 月付后续正价，分别按官方页面地区、货币、套餐 ID 和周期独立核验。仍需三个同价独立样本跨至少 24 小时、相邻至少 6 小时；价格相对既有地区价变动超过 30% 时需至少五个样本跨 72 小时。非美元地区还必须有两日内有效汇率与已发布的美国同套餐基准，缺任一项不得发布。来源仍固定 Web，不与 App Store 价格混合；失败保留最后有效价。增加地区不自动批准生产采集、回填、推送或部署。 | 非美元地区还必须有两日内有效汇率与已发布的美国同套餐基准，缺任一项不得发布。来源仍固定 Web，不与 App Store 价格混合；失败保留最后有效价。增加地区不自动批准生产采集、回填、推送或部署。 | 未找到 | 已追认（2026-11-04） | [`3971ff2b04cfe082c16f5985924fb1885b13b143`](https://github.com/ngc233/geosub/commit/3971ff2b04cfe082c16f5985924fb1885b13b143) |
| APR-H-0004 | 2026-10-25 | 历史记录，原话缺失 | 同日用户进一步明确批准尽量覆盖官网地区，并在自检通过后推送部署。范围扩展为 `spotify-official-markets.json` 审核清单中的 179 地区、353 个现有套餐地区组合；5 个 Standard／Platinum 地区保留排除原因，5 个无 Family 地区只采 Individual。官网实际计费币种与国家默认币种分别保存；不把美元官网价按当地货币解释，不改写既有国家默认币种。Family 固定六人整组月费，不混入四人版本。缺少的 21 个国家目录条目与 Spotify 唯一任务在备份后的幂等配置事务内补齐。既有采样、汇率、美国基准、异常隔离与平台规则不变；本次授权不包括人工绕过审核或伪造历史样本。 | 范围扩展为 `spotify-official-markets.json` 审核清单中的 179 地区、353 个现有套餐地区组合；5 个 Standard／Platinum 地区保留排除原因，5 个无 Family 地区只采 Individual。官网实际计费币种与国家默认币种分别保存；不把美元官网价按当地货币解释，不改写既有国家默认币种。Family 固定六人整组月费，不混入四人版本。<br>既有采样、汇率、美国基准、异常隔离与平台规则不变；本次授权不包括人工绕过审核或伪造历史样本。 | 未找到 | 已追认（2026-11-04） | [`bc67f1e4b99afb05c0ede8e4e5ed5111d8210b19`](https://github.com/ngc233/geosub/commit/bc67f1e4b99afb05c0ede8e4e5ed5111d8210b19) |
| APR-H-0005 | 2026-10-25 | 历史记录，原话缺失 | 同日用户进一步明确批准补齐其余 5 地区并单独建立 Standard／Platinum，自检后推送部署。范围现为 184 地区、363 个套餐地区组合。Standard（单账号）与 Platinum（最多 3 名同住成员，整组月费）按独立官方 ID、人数、币种、周期与月付正价核验，学生和一次性付费不映射；注册先置 review，仍由真实跨 24 小时样本和有效汇率自动发布。只有这两个美国未销售的区域套餐允许美国基准与差价为 NULL，不借用其他套餐、不编造美国价格、不将未知记为 0%。Individual／Family 的美国基准要求不变。这是新增套餐所需的明确来源规则，不改变其他来源、平台、默认统计或索引政策。 | Standard（单账号）与 Platinum（最多 3 名同住成员，整组月费）按独立官方 ID、人数、币种、周期与月付正价核验，学生和一次性付费不映射；注册先置 review，仍由真实跨 24 小时样本和有效汇率自动发布。只有这两个美国未销售的区域套餐允许美国基准与差价为 NULL，不借用其他套餐、不编造美国价格、不将未知记为 0%。Individual／Family 的美国基准要求不变。这是新增套餐所需的明确来源规则，不改变其他来源、平台、默认统计或索引政策。 | 未找到 | 已追认（2026-11-04） | [`7ec49b5e6790ca8b66a9696192c74014760636c5`](https://github.com/ngc233/geosub/commit/7ec49b5e6790ca8b66a9696192c74014760636c5) |
| APR-H-0006 | 2026-10-25 | 历史记录，原话缺失 | User explicitly authorized the existing five-market Apple Music pilot to collect, automatically review and publish, followed by deployment after verification. Rule `apple-music-monthly-stability-v1` covers only US/BR/TR/JP/DE Individual/Family/Student regular monthly official Web prices. Exact localized plan-tile IDs, headings, monthly currency/amount, final country URL and page locale must agree; trial, FAQ and Apple One prices are excluded. The new v2 parser's real independent samples must satisfy the same three-sample/24-hour, six-hour spacing, freshness, large-change five-sample/72-hour and FX/US-baseline gates as Spotify. All three plans must pass for a market. Legacy v1 pending samples remain evidence only and cannot qualify. Product publication, report refresh and cache invalidation use the existing canonical Web dataset. Failure isolates evidence and later stable samples recover automatically. No iOS, other-source or index-promotion policy changes. | Exact localized plan-tile IDs, headings, monthly currency/amount, final country URL and page locale must agree; trial, FAQ and Apple One prices are excluded.<br>Legacy v1 pending samples remain evidence only and cannot qualify.<br>No iOS, other-source or index-promotion policy changes. | 未找到 | 已追认（2026-11-04） | [`39147da527de3d59e2fda4014414a61b8acb1bf7`](https://github.com/ngc233/geosub/commit/39147da527de3d59e2fda4014414a61b8acb1bf7) |
| APR-H-0007 | 2026-10-25 | 历史记录，原话缺失 | Later the same day the user explicitly expanded coverage to every available Apple Music region and requested collection and publication throughout that scope. The reviewed `apple-music-official-markets.json` inventory accounts for all 172 markets on Apple's media-services availability page and 458 actual monthly plan-market combinations: Individual/Family everywhere, Student in 114 markets. This supersedes the five-market coverage limit and the assumption that every market offers all three plans. A market's actual offered plan group must pass atomically; missing Student offers are not invented. The original five markets retain their HTML evidence identity and sample history. Additional markets use Apple's anonymous Web renewal-offers response with exact reviewed storefront header, canonical product ID/type, renewal period P1M, regular renewal price, currency marker and response hash; the country-facing public URL and actual JSON evidence URL are distinct and retained. Explicit Web charge currency prevails over national/default or App Store currency (including Iceland's explicit US$ Web offer). No App Store observations are borrowed. All stability, freshness, FX and US-baseline requirements remain unchanged; production configuration retains the task, existing evidence and collection schedule. No additional authorization step is required for this already approved Apple Music expansion and its standard verified deployment. | A market's actual offered plan group must pass atomically; missing Student offers are not invented.<br>Explicit Web charge currency prevails over national/default or App Store currency (including Iceland's explicit US$ Web offer). No App Store observations are borrowed. All stability, freshness, FX and US-baseline requirements remain unchanged; production configuration retains the task, existing evidence and collection schedule. | 未找到 | 已追认（2026-11-04） | [`1e8f844647ee8dce98afbdedb9840b8c5a0f6b17`](https://github.com/ngc233/geosub/commit/1e8f844647ee8dce98afbdedb9840b8c5a0f6b17) |
| APR-H-0008 | 2026-09-08 | 历史记录，原话缺失 | 用户批准先完善 X Premium 内容并保持当前索引状态。代码级显式索引待审核登记仅覆盖 x-premium，优先于质量分数和 observe/enforce 模式：所有语言的该产品概览和套餐保持 noindex/follow，所有该产品 sitemap 路由排除；即便人为加入套餐推广名单也不能绕过。质量评分照常计算，不伪造低分。其他产品、预算与推广名单不变。解除待审核必须另行批准并核对容量及真实页面，不启用数据库 observe-only 生命周期决策。 | 代码级显式索引待审核登记仅覆盖 x-premium，优先于质量分数和 observe/enforce 模式：所有语言的该产品概览和套餐保持 noindex/follow，所有该产品 sitemap 路由排除；即便人为加入套餐推广名单也不能绕过。质量评分照常计算，不伪造低分。其他产品、预算与推广名单不变。解除待审核必须另行批准并核对容量及真实页面，不启用数据库 observe-only 生命周期决策。 | 未找到 | 已追认（2026-11-04） | [`a7320f65b1c757bf4f82dc96edb01bcbee068c6d`](https://github.com/ngc233/geosub/commit/a7320f65b1c757bf4f82dc96edb01bcbee068c6d) |
| APR-H-0009 | 2026-10-09 | 历史记录，原话缺失 | 用户明确批准将 en-chatgpt-pro-5x-2026-08-25 标记为 interrupted：官方套餐身份变化和采集错配干扰观察，不判定胜负。停止该页实验元数据覆盖与活动锁，允许必要套餐事实纠正，保留原URL、canonical及索引策略。中文Plus实验继续冻结；本次不得改变其共享正文或相关链接。中止不是统计验收成功，也不授权生产价格批量提升。 | 中文Plus实验继续冻结；本次不得改变其共享正文或相关链接。中止不是统计验收成功，也不授权生产价格批量提升。 | 未找到 | 已追认（2026-11-04） | [`1657232626a2d379f8340f21c8a033c480bfe1bd`](https://github.com/ngc233/geosub/commit/1657232626a2d379f8340f21c8a033c480bfe1bd) |
| APR-H-0010 | 2026-10-09 | 历史记录，原话缺失 | 经用户批准，Go/Plus/Pro100/Pro200分别保持go/plus/pro-5x/pro路径；Pro500使用pro-500新身份。新增套餐最初为review，不创建发布价格，不加入推广名单或sitemap。已有URL和canonical不迁移。Pro100/200的数据库显示名称更新须单独执行受控数据步骤；中文Plus的实验标题、摘要、核心正文及链接路径继续冻结。 | 新增套餐最初为review，不创建发布价格，不加入推广名单或sitemap。已有URL和canonical不迁移。Pro100/200的数据库显示名称更新须单独执行受控数据步骤；中文Plus的实验标题、摘要、核心正文及链接路径继续冻结。 | 未找到 | 已追认（2026-11-04） | [`1657232626a2d379f8340f21c8a033c480bfe1bd`](https://github.com/ngc233/geosub/commit/1657232626a2d379f8340f21c8a033c480bfe1bd) |
| APR-H-0011 | 2026-10-11 | 历史记录，原话缺失 | 用户批准纠正 Pro 200 中英文 bestFor 中的“个人套餐最高额度”描述，改为适合需要比 Pro 100 更多包含用量的高频用户。这一共享字段会同步改变中文 Plus 页的 Pro 200 相关套餐卡片，属于限定范围的事实纠正；中文 Plus 实验锁仍有效，标题、摘要、H1、Plus 自身正文、URL、canonical、robots 和链接路径不变。<br>本地修正不代表已上线。实际部署时记录生效时间，并将其作为 zh-chatgpt-plus 实验的内容干扰分界；跨越该时间的指标不得仅归因于原标题实验，不据此宣布实验胜负。本例外不授权其他文案调整、实验解冻或生产数据变更。 | 中文 Plus 实验锁仍有效，标题、摘要、H1、Plus 自身正文、URL、canonical、robots 和链接路径不变。<br>本地修正不代表已上线。实际部署时记录生效时间，并将其作为 zh-chatgpt-plus 实验的内容干扰分界；跨越该时间的指标不得仅归因于原标题实验，不据此宣布实验胜负。本例外不授权其他文案调整、实验解冻或生产数据变更。 | 未找到 | 已追认（2026-11-04） | [`c10809c7fb54d7b8f60c675a1eff0916e94b07a6`](https://github.com/ngc233/geosub/commit/c10809c7fb54d7b8f60c675a1eff0916e94b07a6) |

## 原文定位

以下链接固定在登记时的 main 提交 `14f8fbe96cddba33f919dc4396e2ce4c6e71c128`，便于后续补编号后继续核对原文。

| 编号 | 历史事项 | 原文 |
| --- | --- | --- |
| APR-H-0001 | Canva / Notion review_only 扩展 | [docs/DATA_POLICY.md:130](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L130) |
| APR-H-0002 | Spotify 美国官网自动发布 | [docs/DATA_POLICY.md:134](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L134-L136) |
| APR-H-0003 | Spotify 首批四地区 | [docs/DATA_POLICY.md:140](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L140) |
| APR-H-0004 | Spotify 179 地区 | [docs/DATA_POLICY.md:142](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L142) |
| APR-H-0005 | Spotify 184 地区与 Standard / Platinum | [docs/DATA_POLICY.md:144](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L144) |
| APR-H-0006 | Apple Music 五市场 | [docs/DATA_POLICY.md:148](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L148) |
| APR-H-0007 | Apple Music 172 市场 | [docs/DATA_POLICY.md:150](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/DATA_POLICY.md#L150) |
| APR-H-0008 | X Premium 内容与索引分离 | [docs/SEO_POLICY.md:135](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/SEO_POLICY.md#L135) |
| APR-H-0009 | ChatGPT Pro 实验中止 | [docs/SEO_POLICY.md:139](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/SEO_POLICY.md#L139) |
| APR-H-0010 | ChatGPT 套餐 URL 登记 | [docs/SEO_POLICY.md:143](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/SEO_POLICY.md#L143) |
| APR-H-0011 | Pro 200 事实纠正例外 | [docs/SEO_POLICY.md:147](https://github.com/ngc233/geosub/blob/14f8fbe96cddba33f919dc4396e2ce4c6e71c128/docs/SEO_POLICY.md#L147-L149) |

## 当期明确批准

### 2026-11-23 中文 ChatGPT Plus 的 Bing SEO 实验解锁

产品负责人在收到官方站长后台的结算结果后明确答复「批准解锁」。本次批准适用于 `/zh/ai-pricing/chatgpt/plus` 的 `zh-chatgpt-plus-bing-2026-08-25` 实验锁。

Bing 首七日获得 2,271 次曝光，主窗口取得 271 次点击、6,155 次曝光，CTR 达到 4.40%，平均排名从基线的 6.66 改善至 5.66。[实验结算记录](../ai-price-site/docs/seo/2026-08-25-bing-chatgpt-plus-metadata-experiment.md)记载了观察窗口和干扰日期。

现有价格意图标题、摘要、首屏说明和页面模板继续使用。V8、GitHub 推送与生产发布仍由产品负责人分别决定。批准日期记录产品决定，生产生效时间以实际发布回执为准。

### 2026-11-06 礼品卡教程合规下线：Plus 页脚一次性例外

2026-11-06 产品负责人批准：因合规下线礼品卡教程，Plus 页页脚同步移除该链接，属于 SEO_POLICY 第 9 节的一次性例外。

- 来源：产品负责人在本轮开发会话中的明确裁定，原话：“只移除 Plus 页页脚里的‘礼品卡教程’链接，Plus 的标题、描述、正文和其他内链全部不变。”
- 理由：教程下线是合规要求，优先于观察期的内链冻结；全站共用页脚同步移除，避免留下指向 404 的入口，不是 Plus 页单独改内容。
- 唯一允许的 Plus 变更：页脚中指向 `/zh/guides/gift-card-guide` 的“礼品卡教程”链接。title、description、H1、正文、其余链接文本/顺序/href/rel、URL、canonical、hreflang、robots、价格与结构化数据均不变，实验锁不解除。
- 实现 PR：[礼品卡教程下线 #45](https://github.com/ngc233/geosub/pull/45)。合并前必须提供 Plus 页全部链接前后差异，证明仅少这一条。
- 实验记录：`ai-price-site/docs/seo/2026-08-25-bing-chatgpt-plus-metadata-experiment.md`，记录批准日期及实际部署后的生效时间；以后分析数据须考虑这次内链干扰。
- 状态：产品负责人已明确批准（2026-11-06），不是待追认的历史转述。此登记不代表已经部署，不授权生产部署、生产数据写入、其他内容变更或实验解冻。

### 2026-11-06 DATA-1 最小权限生产只读账号

2026-11-06 产品负责人批准创建生产只读账号 geosub_readonly，用于数据统计；可随时由产品负责人决定删除。

- 来源：产品负责人在本轮会话中明确批准新建账号，以下为该次操作的限制，不是长期生产变更许可。
- 只允许显式授予本数据库 CONNECT、所需 schema 的 USAGE，以及 DATA-1 实际读取的六张表 SELECT：`public.products`、`public.plans`、`public.countries`、`public.region_prices`、`public.price_observations`、`public.exchange_rates`。不得额外授予其他表权限、正式表写入、正式 schema 建表或改权限能力。
- 账号设置：`default_transaction_read_only=on`、`statement_timeout=30s`、`CONNECTION LIMIT 2`。密码在服务器随机生成，只保存在服务器权限 600 的环境变量文件中，不输出到聊天、日志或 PR，不进仓库。
- 建立后验证正式表 INSERT/UPDATE/DELETE 均失败、能读取所需表、不能读取未授权表；临时表能建属于预期。仅将无密码的结果写入任务记录。
- 同日后续裁定接受两项从 PUBLIC 获得的残留权限：本连接内的临时表创建，以及 `public.price_dataset_versions` 的 SELECT。“为避免影响全库，产品负责人决定不收紧 PUBLIC 授权”。数据库及表的 PUBLIC ACL 均保持不变；这两项例外不允许写入正式表或扩展到其他业务表。
- 现有账号权限一律不改。创建本账号是唯一允许的生产变更；之后通过该账号执行一次 DATA-1 统计，只返回汇总，不导出生产明细、不导入测试库、不迁移、不修改缓存。
- 本登记与实现按受保护文件规则单独提交。候选清单须交 Claude 和产品负责人审核，产品负责人确认代表套餐后再开 DATA-1 正式 PR。本条登记不表示账号已经建立或统计已经执行，也不授权变更 PUBLIC 既有 ACL。

### 2026-11-06 采集失败诊断：只读账号单表授权

2026-11-06 产品负责人批准 geosub_readonly 增加 collector_job_runs 的只读权限，用于排查采集失败。

- 来源：产品负责人在本轮会话中的明确裁定；仅允许向 `geosub_readonly` 增加 `SELECT ON public.collector_job_runs`，不授予写入权限，不改 PUBLIC 授权，不增加其他表权限，不修改采集程序。
- 验收：使用该账号实际读取目标表，验证 INSERT/UPDATE/DELETE 均失败、未授权的 `collector_jobs` 仍不可读；同时核对目标表无任何非 SELECT 权限。验证使用只读事务、零行写入语句及回滚，不改变正式数据。
- 数据边界：报错文本在服务器先去除 URL 查询参数、令牌、密钥、Cookie、邮箱和 IP，再分类汇总；只带回失败原因类别、条数及涉及的产品/地区，不带回原始日志或原始载荷。
- 本条登记按受保护文件规则独立提交。权限验证和诊断结果与 2.27.1 功能修复分开汇报。本次批准不授权其他生产变更、采集、回填、部署或扩大访问范围。

### 2026-12-05 Sitemap 预算上调至 500（192 → 500）

2026-12-05 产品负责人结合 Google Search Console 与 Bing Webmaster Tools 巡检结果，明确批准将 Sitemap 总预算由 `192` 上调至 `500`（`productPlanPages=300`、`countryPages=6`、`countryHubPages=30`、`guideDetailPages=100`、`currencyPairPages=30`），在既有 191 条生产基线上放行 `2.43.0` 新增的 5 个页面。

- 来源：产品负责人在本轮开发会话中的明确批准（先确认 `500`，审核执行方案后答复「开干」）。
- 放行范围：仅恢复具名的 5 个已上线页面（`/zh/ip-check`、`/en/ip-check`、`/zh/guides/claude-ban-ip`、`/zh/guides/chatgpt-downgrade`、`/zh/guides/cross-region-ip`），合计 196 条；不放开 10 个 staged 语言的 `noindex` 限制，不改变产品质量门禁、X Premium 待审状态或 LKG 校验规则。
- 实施与发布约束：本 PR（PR 1）仅包含受保护政策文档更新，不改动代码或线上状态；代码、回归测试、发布门禁与 `2.43.1` 版本通过后续 PR 2 完成；生产前置回退至 `2.42.0`（窗口内上述 5 页会短暂下线）、升级 `2.43.1` 及 Bing IndexNow 推送均需分别取得产品负责人明确批准。

### 2026-12-09 X Premium 解除索引待审核

2026-12-09 产品负责人批准解除 x-premium 的代码级索引待审核，取代 APR-H-0008 中“保持当前索引状态”的部分。

- 来源：产品负责人在本轮会话中的明确裁定，原话：“不退回，然后x放行”。其中“不退回”指 Grand Theft Auto VI 保持当前发布状态，本条不涉及该产品的任何变更。
- 范围：删除 `isProductIndexReleaseHeld` 中对 x-premium 的登记，使其按现有质量门禁、中英文索引范围和套餐推广名单处理。质量为可收录时，中英文概览进入 sitemap，套餐页仍需进入推广名单。
- 不包括：其他产品的索引状态、sitemap 预算上限、推广名单、评分规则、冻结实验、生产数据写入、推送、部署及 IndexNow 提交。
- 状态：已批准并在本地实现。此登记不代表已经部署，生产生效时间以实际发布回执为准。

### 2026-12-09 线上数据库备份本机留存（追认）

内容任务执行时，执行方在没有事先单独批准的情况下，把 2026-12-09T18:49:25Z 的线上 PostgreSQL 备份复制到本机私有目录 `~/Library/Application Support/GeoSub/Backups/geosub_app_20261209T184925Z`，并在本机隔离恢复，用于读取套餐 slug、计算质量分数和比较 sitemap 输出。

- 来源：产品负责人事后裁定，原话：“备份留着”。
- 范围：追认这一次复制，并同意保留这份备份，供本机只读分析使用。
- 不包括：以后再次从生产环境拉取备份、上传或共享备份、把备份或其中任何数据放进仓库，以及任何生产环境的恢复或写入。以后拉取须事先单独批准。

### 2026-12-09 cross-spawn 定向升级

2026-12-09 产品负责人批准将 cross-spawn 安全修复并入 2.44.4（`APR-2026-12-09-CROSS-SPAWN-7-1-1`）。

- 产品负责人原话为“批准，单独一个提交并入 2.44.4”。
- 范围仅限将 `ai-price-site/package-lock.json` 中的 cross-spawn 由 7.0.6 更新至 7.1.1，用于修复 CVE-2026-137199、CVE-2026-137198 和 CVE-2026-137197。
- 本条不包括修改 `package.json`、升级直接依赖、更新其他包或后端依赖，也不授权推送或部署。

### 2026-12-09 ChatGPT Pro 500 规格对齐

2026-12-09 产品负责人确认 ChatGPT Pro 500 的已发布状态是有意为之（`APR-2026-12-09-CHATGPT-PRO-500-SPEC`）。

- 产品负责人原话为“是我有意发布的，改代码规格去匹配线上”。
- 范围仅限调整 `product-plan-specs.json` 中 `chatgpt/pro-500` 的审核限制，沿用现有字段使规格与已发布状态一致。本条取代 APR-H-0010 中“新增套餐最初为 review”对 Pro 500 的约束。
- 本条不包括其他套餐、套餐推广名单、sitemap 规则或数据库写入。

### 2026-12-09 Gemini Ultra 套餐显示名规格对齐

2026-12-09 产品负责人确认保留 Gemini Ultra 套餐显示名的规格对齐提交。

- 产品负责人原话为“确认保留这笔规格对齐提交  路线 A”。
- Google One 套餐对照表列出 Ultra 的 5x 和 20x 两档。Google One 帮助中心明确列出 Google AI Ultra 5x (20 TB of storage) 与 Google AI Ultra 20x (30 TB of storage) 的对应关系。[Google One 套餐对照表](https://one.google.com/about/google-ai-plans/) · [Google One 帮助中心](https://support.google.com/googleone/answer/16476748?hl=en-GB)
- 范围仅限 `geosub-backend/data/product-plan-specs.json` 的两个 `name` 字段，将 `gemini/ultra-20tb` 的显示名改为 `Google AI Ultra (5x / 20 TB)`，将 `gemini/ultra` 的显示名改为 `Google AI Ultra (20x / 30 TB)`。

### 2026-12-10 软件收录、双语元数据、Web 主平台评分与站内搜索

- 产品负责人原话为“按推荐方案做”。
- 批准范围为按前台实际生效的中英文元数据评估基础 SEO、将达标软件产品中英文概览和软件目录纳入 sitemap、按单一主计费平台计算 SEO 质量分、将软件纳入站内搜索并修正路径归属，以及补齐有官方依据的 HeyGen 双语决策文案。 [REQ]
- 本条范围不包括更改 sitemap 预算、套餐推广名单、生产数据写入、合并 PR、部署或提交 IndexNow。 [BND]

### 2026-12-10 Web 低价门禁、Apple Music 与五款软件文案并入 2.44.7

- 产品负责人原话为“(Recommended) 一并补进 2.44.7 一次发版（补 Spotify/Apple Music 极端价口径+文案+巴西解析，再补 1Password 等 5 个 90 分软件文案，合计约 +34 条 URL）”。
- 批准范围为校准通过多样本稳定性门禁的纯 Web 低价区评分，补充 Apple Music 中英文套餐文案，兼容巴西官网的 `/mês` 月费后缀，并将 1Password、Goodnotes、Strava、VSCO 和 Dropbox 有官方依据的双语套餐文案纳入 2.44.7。 [REQ]
- 本条范围不包括 App Store 异常价格阈值、Apple Music 解析器版本号、生产数据写入、合并 PR、部署或提交 IndexNow。 [BND]

### 2026-12-10 Web 高价阈值校准及拆分双 PR

- 产品负责人原话为“(Recommended) 把纯 Web 高端上限从 3.5x 微调到 4.0x 放行 Spotify（+34 条 URL），然后直接拆双 PR 推送”。
- 批准范围仅限将纯 Web 的高端异常阈值由套餐中位数的 `3.5x` 调至 `4.0x`，以容纳丹麦 Spotify Family 的官方含税月费 `DKK 229`。按受保护文件隔离规则推送政策与发布两个新分支到 `origin`，各建一个指向 `main` 的 PR，并查询 GitHub Checks。 [REQ]
- 本条范围不包括 App Store 价格门禁、合并 PR、生产网站或采集器部署、生产数据写入或提交 IndexNow。 [BND]

### 2026-12-12 中文 ChatGPT Plus 主动终止 V8 分流并统一至 PlanCanvasPage

- 产品负责人在 2026-12-12 会话中的原话为“批准单独开一个 V8 任务把它也统一到 PlanCanvasPage，我觉得还得给我门目前线上的风格定一个名字，以后以这个为准”。
- 2026-11-23 批准在 `/zh/ai-pricing/chatgpt/plus` 开展站内 50/50 首屏地区查价实验 [`zh-plus-region-entry-v8`](../ai-price-site/docs/seo/zh-plus-region-entry-v8.md)。首次生产分组时间以对应发布回执为准。2026-12-12 产品负责人按产品决策主动终止分流，未判定胜负（`no_conclusion`）。 [REQ]
- 停止新增实验分组，恢复该路由的标准 `page_view` 访问统计。用户同意统计时，每次有效访问只记录一次，拒绝时不记录。 [REQ]
- 将历史冻结的旧模板和视觉外壳切换至 GeoSub Canvas，使用 `PlanCanvasPage` 和统一顶底栏。保留 2026-11-23 已结算解锁的 Bing 价格意图标题、描述摘要、H1 与首屏核心价格承诺。 [REQ]
- 按 [PRODUCT.md](PRODUCT.md) 与 [SEO_POLICY.md 第 1 节](SEO_POLICY.md#1-原则) 的单一事实来源原则，取消该路径在事实层跳过默认计费平台过滤的特判。每个套餐先用 `getDefaultPlanRegions` 选取单一默认计费平台的地区数据，首屏统计、套餐切换键帽、地区价格表、价格分布图、购买力工时及 `Dataset`、`FAQPage` 结构化数据均使用该套餐的同一份数据。 [REQ]
- 不得将 V8 登记为任一版本统计显著胜出或实验验收成功。保留原 URL、自引用 canonical、hreflang 和 robots `index, follow`，不改变 sitemap 预算、套餐推广名单或其他产品的模板边界。 [BND]
- `UI-04A` 仅登记政策，不改前台实现。代码切换、统计恢复、回退指纹配对及实验文档归档由后续独立 PR `UI-04B` 执行。生产生效时间以实际发布回执为准。本次不授权生产数据库写入、自动合并 PR、生产部署或提交 IndexNow。 [BND]

### 2026-12-18 繁体中文（台湾向）首批六款 AI 套餐按路径白名单开放索引

- 2026-12-18 会话中，产品负责人对 Gemini 独立审核方案的原话为“批准”。 [REQ]
- 全站默认主动索引语言仍为 `zh` 与 `en`，不整体开放 `/zh-tw/`。统一策略层按规范路径精确匹配 `zh-tw` 静态白名单，不新增数据库表或后台管理开关。 [REQ]
- 批准范围仅限以下六个套餐页。各页满足 [SEO 政策规定的运行时条件](SEO_POLICY.md#2026-12-18-繁体中文台湾向首批六款-ai-套餐按路径白名单开放索引)时，才允许 `index, follow`、纳入 `sitemap.xml`，并与等价且可索引的 `zh-CN`、`en-US` 页面建立双向对称的 `hreflang`。 [REQ]
  1. `/zh-tw/ai-pricing/chatgpt/go`
  2. `/zh-tw/ai-pricing/chatgpt/plus`
  3. `/zh-tw/ai-pricing/claude/pro`
  4. `/zh-tw/ai-pricing/gemini/pro`
  5. `/zh-tw/ai-pricing/perplexity/pro`
  6. `/zh-tw/ai-pricing/perplexity/max`
- 其余任何 `/zh-tw/` 页面均不在本次范围内，包括首页、分类列表、5 个产品概览、其余 12 个套餐、地区页、国家目录、指南和工具等。 [BND]
- Sitemap 预算维持全站 `500` 条、产品概览与套餐合计 `300` 条。不修改数据库套餐名称或生产数据，不重构后台 SEO 面板 UI。 [BND]
- 本次政策登记不自动授权推送 GitHub、合并 PR、生产部署或提交 IndexNow。 [BND]

### 2026-12-29 四页 CTR 实验登记

产品负责人在批次 2 任务单中批准四项[定点 CTR 实验登记](SEO_POLICY.md#2026-12-29-四页-ctr-实验登记)及后续 PR 2B 的实现准备（`APR-2026-12-29-CTR-EXPERIMENTS`）。每项独立结算，范围按引擎和规范路径精确匹配。 [REQ]

| 引擎 | 规范路径 | 实验 ID |
| --- | --- | --- |
| Google | `/en/ai-pricing/chatgpt/plus` | `en-chatgpt-plus-google-2026-12-29` |
| Google | `/en/ai-pricing/grok/super` | `en-grok-super-google-2026-12-29` |
| Bing | `/zh/ai-pricing/chatgpt/pro` | `zh-chatgpt-pro-bing-2026-12-29` |
| Bing | `/zh/ai-pricing/gemini/pro` | `zh-gemini-pro-bing-2026-12-29` |

- PR 2A 仅登记政策、批准范围与实验锁。自测通过后可提交、推送 `policy/seo-ctr-experiments-2027-01` 并创建 PR 2A，交 Gemini 独立终审，由产品负责人决定合并。 [BND]
- 本次不启动 PR 2B，不改页面或价格口径。后续实验只允许将标题、描述和与之同口径的首屏摘要作为一个变量。保留中文 ChatGPT Plus 的已解锁状态。观察结束须逐页结算并由产品负责人明确批准解冻。 [REQ]
- 除 PR 2A 外，不授权推送或建 PR。本次不授权合并任何 PR、生产部署、全站模板推广或 IndexNow 提交。 [BND]

### 2026-12-29 四页 CTR 实验锁激活

PR 2B（#265）已合并，默认计费平台筛选已与活动锁解耦。产品负责人批准 PR 2C 将[上表四项实验](#2026-12-29-四页-ctr-实验登记)从 `registered` 切换为 `active`（`APR-2026-12-29-CTR-LOCKS-ACTIVATION`）。实验 ID、引擎、规范路径、冻结字段及[观察和解冻条件](SEO_POLICY.md#变量保护与结算)均不变。 [REQ]

- 仅修改 `ai-price-site/lib/seo-experiment-locks.ts`、`docs/SEO_POLICY.md` 和 `docs/APPROVALS.md`。自测通过后可提交、推送 `policy/activate-seo-ctr-locks-2027-01` 并创建 PR 2C，待 CI 通过后交 Gemini 独立终审，由产品负责人决定合并。 [BND]
- 本次不授权合并、创建发布 PR、生产部署、全站推广或 IndexNow 提交。活动锁启用日不作观察起点，按实际部署和逐页重抓时间结算，解冻须另获产品负责人明确批准。 [BND]

### 2026-12-30 批次 3 抓取减负与分批放行

产品负责人在 PR 3A 任务单中批准[批次 3 政策及分组撤回方案](SEO_POLICY.md#2026-12-30-批次-3-抓取减负与分批放行)（`APR-2026-12-30-SEO-BATCH3`）。沿用 2026-10-31 分批扩量纪律，保持现有质量门槛和全部预算上限。 [REQ]

- 仅为 `/reports/{locale}/{slug}-global-pricing.pdf` 成功响应增加 `X-Robots-Tag: noindex, nofollow`，保持下载、缓存和 `ETag` 不变。仅为 `PriceHistoryPage.tsx`、`PriceHistoryRadarClient.tsx`、`CountryCanvasPricing.tsx` 中可点击的 `/{locale}/price-records/{uuid}` 证据链接加 `rel="nofollow"`。不改变 V4/V5 回退指纹。 [REQ]
- 两个产品盘点均为 100/100、双语完整度 2/2，无额外在售套餐。`seoPlanSitemapProductSlugs` 默认名单仅增加 `github-copilot`（Pro、Max、Pro Plus，+6）与 `spotify`（Individual、Standard、Family、Platinum，+8）。保留后台名单优先权，不含后台推广操作或其他套餐。 [REQ]
- 先修正墨西哥中文 H1 中位数取整为 `0%` 时“贵 0% 以上”的歧义，保留真实数据口径，重新通过原质量门槛（盘点为 47 个产品、99 个组合、96 个美国可比组合）后，方可开放 `/zh/countries/mexico` 和 `/en/countries/mexico` 索引并入图。两页独立于原四国与目录。全量通过时预计全站 352 → 368 / 500，产品 244 → 258 / 300，国家 10 → 12 / 30。 [REQ]
- 暂缓 `gamma`、`quillbot`、`viggle`、`capcut` 的套餐、价格历史目录及 ChatGPT、Gemini、Claude 详情页、Codex 与 Antigravity 两个重置工具页的扩量，需求与独立 SEO 质量达标后另行审批。 [BND]
- 主动索引仍限 `zh`、`en` 和原 6 条 `zh-tw` 试点。[批次 2 四页](#2026-12-29-四页-ctr-实验登记)所有字段、HTML、内链、结构化数据、Sitemap 条目及 `active` 锁状态不变。套餐页共享组件链接与 `BreadcrumbList` 须等到 2027-01-14 且批次 2 完成结算、产品负责人明确解冻后再评估。 [BND]
- 记录实际部署生效时间，在 GSC 与 Bing 分别观察 14–21 天，逐条追踪新增 16 条 URL（套餐 14、墨西哥有条件放行 2）的收录与点击，分别核对 PDF 和 UUID 证据页抓取降幅。若 canonical 错误、内容薄弱或数据证据异常，暂停并撤回受影响组的名单或恢复先前版本。 [REQ]
- 本次仅可修改 `docs/SEO_POLICY.md` 与 `docs/APPROVALS.md`。自测通过后可提交、推送 `policy/seo-batch3-crawl-and-promotion` 并创建 PR 3A，待 CI 通过后交 Gemini 独立终审，由产品负责人决定合并。仅在 PR 3A 合并后可启动 PR 3B 的本地实现准备。 [BND]
- 不授权 PR 3B 提交、推送或建 PR，不授权合并任何 PR、生产部署、生产数据写入或 IndexNow 提交。 [BND]

### 2026-12-31 Kimi 美区 Plus iOS 准入条件

产品负责人批准阶段 C 登记[美区 Plus 准入条件](DATA_POLICY.md#2026-12-31-kimi-美区-plus-ios-准入条件)（`APR-2026-12-31-KIMI-US-PLUS-IOS`）。确认 App ID `6826112518`（`NOVASCENT PRIVATE LIMITED`，`com.moonshot.kimichat-oversea`）为 Kimi 官方海外 iOS 来源。原应用 `6474233312` 的 Moderato、Allegretto、Allegro、Vivace 四档历史身份、价格及核验日期保持不变。 [REQ]

- 仅限 `US` 商店、`ios` 平台的两个独立新套餐。`ios-plus` 对应 `Plus`（`monthly`，USD 19.00），`ios-plus-yearly` 对应 `Plus Annual Plan`（`yearly`，USD 180.99）。金额仅作核验基线，不硬编码永久售价。其余 310 条候选严禁进入 `price_observations`。 [REQ]
- 2026-12-28 美区原生商店记录仅作周期映射证据，不得直接写回正式报价。标价真实性与新购资格分别核验。阶段 B 并行补证，不阻塞阶段 C。正式发布前若仍缺对应套餐的 Apple 系统新购确认页证据，资格保持 `unknown`，须先另案批准、实施并验证参考标价隔离，严禁进入新购比价排名。 [BND]
- 阶段 D 须在写库前按白名单分流。未获产品负责人单独批准发布前，必须阻止其他任务触发的全局自动审核发布新套餐报价。无法隔离时只保留候选。 [BND]
- 不授权借新套餐自动扩大 Kimi Sitemap 路由，继续遵守编辑质量和多地区覆盖门禁。缺价门禁 `published App Store products missing published prices` 归零前暂缓重发 2.56.6，归零后仍须另批。 [BND]
- 本次仅授权编写和自测 `docs/DATA_POLICY.md` 与 `docs/APPROVALS.md`。自测通过后可提交、推送 `policy/kimi-us-plus-ios-admission` 并创建阶段 C 政策 PR，待 CI 通过后交 Gemini 独立终审。未授权合并、启动阶段 D、操作生产数据库、发布报价、部署或执行 IndexNow。 [BND]

### 2027-01-01 Kimi 美区 Plus iOS 新购补证与有条件放行

产品负责人依据[美区 Plus 准入条件](DATA_POLICY.md#2026-12-31-kimi-美区-plus-ios-准入条件)，在阶段 F1 登记阶段 B 补证结论，并批准下述有条件放行（`APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE`）。范围仅限 Kimi 海外版（App ID `6826112518`）的 `US` 商店、`ios` 平台和以下两档。 [REQ]

- **阶段 B 补证**。2027-01-01，产品负责人使用无 Kimi 历史订阅的美区 Apple ID，在真机 Apple 系统订阅确认页分别核实 `ios-plus`（Plus，USD 19.00/月）和 `ios-plus-yearly`（Plus Annual Plan，USD 180.99/年）。两次均在确认页取消，未付款。Gemini 已独立核验两张截图。 [REQ]
- 确认页仅证明该账户可进入对应套餐的新购确认流程，不代表已成交或所有账户均可新购。不得记录个人 Apple ID 邮箱，不得从截图或历史候选生成或回填正式报价。 [BND]
- **放行条件**。仅在另行获批的阶段 F2 代码合入且独立采集器升级至包含该代码的版本后，方可对上述两档解除 `kimi_publication_hold`。只有升级后自然采集的合格新样本可计入。每档须独立取得 3 条去重后的合格样本，按既有 App Store 常规稳定性审核规则通过后，方可发布该档正式报价。 [REQ]
- 其余 310 条候选继续隔离，不得写入 `price_observations`。现有 4 条 `ignored` 隔离观测保持原状，不参与审核计数。旧应用 `6474233312` 的 Moderato、Allegretto、Allegro、Vivace 四档及 156 条历史价格记录保持原状，不跨应用更新核验日期。不自动扩大 Kimi Sitemap。 [BND]
- **F1 执行边界**。本阶段仅授权修改 `docs/APPROVALS.md`、自测、提交、推送和创建 PR，待 CI 通过后交产品负责人与 Gemini 终审。不授权合并 PR、启动 F2 编码、操作生产数据库、解除隔离、发布报价、升级采集器、部署网站或执行 IndexNow。 [BND]
