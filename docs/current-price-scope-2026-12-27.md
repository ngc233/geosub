# 当前地区价与参考标价的边界

2026-12-27 · Architecture L2 · B2/B3 轻量 RFC · 基线 `799308a`

## 目标与约束

同一时刻、同一渠道和计费周期的价格，在列表、详情、搜索和报告中的准入条件应一致。2026-12-27 巡检共见 6,926 条正式地区价，其中 10 条核价超过 14 天。正式价仍可能是旧档续费价、附加项或存在规格冲突。上述数字是巡检截面，不能当作新版本验收结果。

本次只调整公开读取、文案及测试。正式价格、历史观测、审核流程、采集任务、数据库、套餐标识、公开路径和收录策略保持原状。普通价格的采集恢复由原审批流程决定。

## 判断及输出

1. 仅使用已发布的产品、套餐与地区价。先按既有规则选择正式渠道，同档当前结果为空时保留空态。原币、美元值、质量、置信度、标价类型和核价时间参与判断。缺少核价时间、时间在未来、质量不合格、非正价或置信度低于 80 时不输出该条价格。
2. 当前比较只接收同类标价。对旧档、新购受限、需基础订阅、周期存疑、促销、人数或容量冲突执行下表规则。参考区仅展示原始地区、币种、金额、渠道、核价日期和原因。缺少资格证据时，后续同名同价采集不能自行解除限制。
3. 普通地区自正式核价时间起滚动 14 天，到达边界仍可用，超过即退出当前比较。更严的发布配置优先。Shadowrocket 的 40 个店面按同批最早时间执行 8 天上限，保留原整批审核与质量检查。过期不能用网页生成、其他地区、权益复核或汇率日期续期。
4. 月、周、年、季、终身与买断分别解释。总览优先比较月付。没有月付且存在多个不同周期时，只比较各档内部价格。没有美国基准就不输出对美差额。各入口原有汇率、覆盖率和代表档规则继续生效。地区月价源另外要求近期同价核验和可追溯的 App Store 证据，汇率缺失时可保留本币参考。
5. `current-price-eligibility.ts` 管理判定。详情和报告在 `pricing-detail-adapter.ts` 投影，详情缓存命中后再次投影。总览、结构化数据、分享和搜索使用同一份可比地区数据。目录与首页统计在精简前判断，国家页、地图与相关月付汇总另保留原渠道限制。参考区与可排序表分开，空结果保留原链接与说明。

## 按地区和档位的临时条件

以下范围按 2026-12-27 巡检材料登记，首轮复核日为 **2027-01-03**，之后每周复核。逾期仍无证据时保留限制并列入人工复核。恢复要附同地区、渠道、身份、周期、规格及新购条件的证据，删除或缩小对应条件后重跑回归。新档及新渠道须按独立身份审核。

|记录范围|判断及复核依据|
|---|---|
|Kimi iOS 四个旧档在巡检的 39 个地区|原应用链接不可用，保留原价和日期。核对[原应用](https://apps.apple.com/us/app/id6474233312)、[国内版本](https://apps.apple.com/cn/app/kimi/id6474233312)和[官方套餐](https://www.kimi.com/help/membership/membership-pricing)，不能跨应用继承|
|You.com iOS Pro 月、年档|按[官方说明](https://support.you.com/kb/s/article/Changes-to-You-Chat-Subscriptions)仅供续费参考，复核新购与取消后的资格|
|Goodnotes iOS AI Pass|按[官方套餐条件](https://support.goodnotes.com/hc/en-us/articles/13808767840015-Compare-Goodnotes-Plans-and-Features)视为附加项，单独核基础订阅与共享资格|
|ReelShort Subscription 和 DramaBox Membership 的 iOS 月付记录|[ReelShort 西班牙](https://apps.apple.com/es/app/reelshort-miniseries-ya/id1636235979)存在周付冲突，[DramaBox 美国](https://apps.apple.com/us/app/dramabox-stream-drama-shorts/id6445905219)有泛称多价。逐地区确认实际周期，禁止直接改算周价|
|Boomplay Premium 肯尼亚 iOS|[商店](https://apps.apple.com/ke/app/boomplay-music-live-stream/id1437251983)有优惠及正价。优惠条件和续费价待核|
|Gemini Plus 加拿大 iOS|[商店](https://apps.apple.com/ca/app/google-gemini/id6477489729)内购标题的容量与对照地区不同，需核实际权益|
|Crunchyroll Ultimate Fan iOS|[官方支持名单](https://help.crunchyroll.com/article/what-are-the-available-membership-options)只列 13 国。其余市场的内购标价供查阅，智利等地区先确认当地新购条件，其他档不受影响|
|Spotify Family 官网 IL、MY、RO、EC、PE|依据当日逐市场复核，四人基础价退出六人组。参见[当地套餐说明](https://www.spotify.com/my-en/family/)及[帮助页](https://support.spotify.com/my-en/article/family-plan/)。HU、PT、SK、CR、DO 的六人条目继续按原口径核查|
|Manus Basic、Plus，Netflix Basic，Runway Unlimited，Suno Basic|以现有 editorial 的 legacy 记录为准，双语目录一致性由测试约束。当前价格为空也不能让历史档补位|

## 环境、缓存与验收

- PostgreSQL 会话须为 UTC。当前 Prisma PostgreSQL 适配器在非 UTC 会话会把带偏移的时间按 UTC 解释。CI 可用 `PGOPTIONS='-c timezone=UTC'` 启动测试进程，并对比 `current_setting('TimeZone')`、`extract(epoch from last_checked_at)` 和 Prisma 时间戳。实测同一条本地样本在 Asia/Singapore 会话偏移 8 小时，在 UTC 会话与 epoch 一致。部署前必须验证实际读取会话，不能放宽未来时间校验。
- 价格缓存更新命名空间，保留现有标签。目录与首页在最早截止后重新查询。搜索内存及磁盘缓存使用价格与已纳入换算的汇率截止时间，在剩余时间不足以覆盖共享缓存周期时关闭共享。PDF 在渲染结束后再核对时限，按剩余时间缩短缓存，渲染过程中失效则返回不可缓存的 503。没有可比行时不提供空报告。
- 已签发的静态 HTML、CDN 和浏览器副本无法由读取函数即时撤回。公共比价 HTML 既有共享缓存为 5 分钟，可再后台刷新 10 分钟。首页、列表和其他静态输出另有各自再生成周期。上线与回退时需按已授权的发布流程刷新对应标签和边缘副本，检查首次和命中缓存后的实际页面。共享缓存未收敛前不得声称在过期一刻即全网同步。
- 本地测试覆盖恰好到期与过期一毫秒、缺日期、未来时间、未通过审核、缺基准、整档空态、旧档回流、渠道隔离、临时限制、最新证据恢复、40 店面整批过期、18 小时汇率失效、PDF 与搜索。不做生产写入。版本指纹和整站验收由合并候选复核。
- 发布复核时以同一时点逐地区比对变化，特别关注最低价、人数、周期、资格、空态、报告及历史链接。若发现错排、旧价回流、跨平台替补或导出不一致，应暂停扩围，保留必要限制或暂停受影响输出，再按原发布流程回退并清理相应缓存。
