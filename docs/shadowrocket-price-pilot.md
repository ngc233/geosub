# Shadowrocket 一次性购买比价

2026-12-19 · 阶段 A 为 Feature L2，阶段 B 为 Architecture L3 · 仅隔离开发与验证

## 需求和范围

在软件目录中比较 Shadowrocket（小火箭）的 App Store 客户端一次性购买价。展示本地标价、采集日期、参考汇率、极值和港美差额。仅这款应用的单个规格在默认 39 个商店外增加香港。大陆商店的 404 仅描述核对当次结果。价格结论下方复用独立标识的 IP 自检和合作位，不改变价格排名、其他产品的计费或地区范围。

## 索引和呈现

每种语言只推荐总览，子页自指、允许跟随链接、禁止收录且不参与套餐推广。无语言前缀的列表入口永久跳转中文列表。中英文总览沿用公共质量门槛。FAQ、元数据和结构化数据共用审核后的当次地区集合。除通用自检和合作入口外，页面仅介绍客户端标价、证据和比较方法。

共享订阅画布受 V4、V5 滚动回退契约保护。仅在现有软件路由命中本产品及指定规格时使用单次购买视图，复用公开商品、汇率、货币切换、地区排序、站内链接及埋点。无需扩大任何批准指纹。切换测试库须隔离 Next 数据缓存。后续若需回退到不支持本体价的版本，须先通过现有产品生命周期流程撤下该条目，确认缓存、列表及站点地图同步后再回退程序，保留原始报价和审核记录。

## 数据和边界

产品 shadowrocket，套餐 shadowrocket-one-time，平台 ios，周期 one_time。只读取 Apple 产品 932747118 的应用报价，核对商店、开发者、货币、金额与证据。采集失败、变更身份、缺汇率及无报价均不得替换成零或其他商店的价格。正常样本经受控审核后才能进入正式读模型。禁止自动上架或开采集任务。演示数据仅可进入可丢弃的本地测试库。无生产数据迁移、无对外投放、无发布。

## 验收与回退

检查安全拒绝路径、待审隔离、重复运行、折算与美区价差，跨页核对一次购买文案及月年订阅回归。用实际路由验证中英文、桌面与 390 像素、明暗模式、焦点、溢出、来源、规范网址及索引资格。运行相关测试、类型、静态检查、构建。关闭临时进程即可撤销演示。未来真实建档、发布、生产写入和索引提交各自按项目流程另行确认。

## 阶段 A 的生产上架设计依据

**此处记录 PR #224 合并时的缺口，阶段 B 的执行约束见下文。** [本体价采集器](../geosub-backend/scripts/collect-shadowrocket-prices.mjs)的 CLI 只做 dry-run，`stageShadowrocketOffer` 和[预览脚本](../ai-price-site/scripts/preview-shadowrocket.mjs)均限定本机临时库 `geosub_collector_test_shadowrocket`。阶段 A 缺少生产建档、待审写入和买断价发布放行的衔接。上线前须在独立变更中实现、审查并演练这些操作。保留本机硬锁，禁止改连接串复用预览脚本、导入测试报价或直接写正式价。

### 1. 确认授权、备份和建档范围

1. 按[工作流](WORKFLOW.md)、[数据政策](DATA_POLICY.md)和[发布规范](RELEASE.md)记录候选提交、目标环境、批次号、操作人和审批依据。取得产品负责人对本次生产建档及待审写入的单独 L3 批准，明确允许写入的表、数量和回退点。先核实备份可恢复，保存变更前该产品、规格、SEO、价格、观测和任务状态。公开发布、部署、启用任务、索引提交及数据库恢复分别按授权范围办理。
2. 使用经审查的无任务建档事务。普通后台 [createProductAction](../ai-price-site/app/admin/products/actions.ts) 发现 App 后会配置采集任务，首批不能直接使用。按 slug 查询并锁定已有记录，身份冲突立即停止。仅缺失时新建 `shadowrocket`（software、draft、Shadow Launch Technology Limited、官方 App ID 932747118）、唯一规格 `shadowrocket-one-time`（one_time、review）和中英文总览 SEO（review）。复用已审核本地图标。核对产品归属、官方入口、两种语言自指地址和既有 `apple-app-store` 来源（app_store、A、active）。记录实际 ID 和审计记录，确认该产品无采集任务、无公开价格。已有发布记录时停止首发流程，转为另行评审的更新操作。

### 2. 当批采集与待审入库

1. 从[规格范围](../ai-price-site/lib/software-purchase-scope.ts)调用 `purchaseStorefronts(paidApp.slug, paidApp.plan)`。保存当批地区清单并与获批范围逐项比较。须为默认 39 区加 HK，共 40 个不同的受支持店面，含 US，不含 CN。不得修改全局默认范围。可将清单用逗号连接后，在仓库根目录运行以下只读预检，要求 `dry_run=40`、`failed=0`。

   ```sh
   node geosub-backend/scripts/collect-shadowrocket-prices.mjs --country-codes "$COUNTRY_CODES"
   ```

2. 后续获批的生产导入器须重新采集并留存当批原始响应、最终 URL、采集时间和 SHA-256。复用 `parseShadowrocketOffer` 核对店面、canonical、应用、开发者 ID 687237009 和唯一的 `SoftwareApplication.offers` 本体标价。核对当地币种（HK 为 HKD，AR、KE 使用 USD）和正数金额。使用同批有效的 `latest_exchange_rates` 美元基准快照，非美元报价按本币金额除以每美元本币数折算，保留汇率值、来源及日期。缺价、重定向、证据冲突或汇率不合格时停止放行，查明异常后整批重新取证。
3. 以最小权限、参数化事务将核验结果写入 `price_observations`。重新校验目标库和四个外键（产品、规格、地区、来源），按店面加锁并去重，拒绝旧样本回放。固定 `ios`、`list_price`、来源级别 A、`status=pending`、`anomaly_flag=true`。金额、货币、折算值、来源 URL、观测时间和置信度来自实际证据与受审规则。在 `raw_payload` 保存 `review_only=true`、原因、解析版本、身份快照、内容哈希及汇率依据。记录批次与观测 ID 的对应关系。重试前先查回执，重复样本不得产生第二条待审记录。
4. 按批次 ID 清单与 40 区做双向差集核对，每区一条有效待审观测、无重复、无额外地区。确认没有新增正式价或采集任务。保存脱敏计数、失败原因与证据摘要。任何差异均保留草稿并停止发布。

### 3. 人工核验、发布和回退

1. 复核人逐区比对身份、原币、时间、折算、US 基准、HK 地区和异常原因，记录证据引用、操作者、理由和时间。依数据政策先用真实地区证据确定一次性购买价合理区间，独立评审解除规格的 `review_only` 限制。保留原始观测的待审标记历史。[现有规格检查](../ai-price-site/scripts/check-product-plan-specs.cjs)依赖月价区间及 App Store 任务，不可将买断价伪作月价、虚设采集任务或降低门槛。未完成专用放行衔接时停在待审。
2. 取得该批次正式价格提升与上架批准后，具备管理权限的审核人按观测 ID 先核准 US，再处理其余 39 区。[审核中心的人工覆盖](../ai-price-site/app/admin/review/ObservationReviewActions.tsx)仅限有独立结算证据的条目。仅有公开标价或重复抓取时不得使用该操作。证据不足的条目继续待审，错误条目驳回补采，未齐 40 区不得首发。
3. 遵循[现有审核服务](../ai-price-site/lib/admin-price-review.ts)的事务与审计约束，在受控批次中调用 `approve_price_observation`，逐条对账审核日志、`approved` 观测和返回的正式价格 ID。该操作会立即写入 `region_prices`，期间产品与规格应保持未公开。回执异常先查已提交记录和派生刷新结果，避免重复批准。确认恰好 40 个目标地区均为 `published` 且 `verified`，平台及价格类型一致，所有美区基准、价差和采集时间可追溯。
4. 由获批发布操作在同一事务内依次提升产品、规格及两条 SEO 的状态，保留[规格发布前置校验](../ai-price-site/app/admin/plans/actions.ts)和操作审计。提交后刷新公开价格、导航与站点地图缓存。复验价格及目录质量、`check:logos`、`check:seo`、`check:sitemap` 和产品质量报告。核对中英总览、子页、列表、FAQ 与 JSON-LD 的覆盖数、港美价及极值，仅两张总览进入 sitemap。确认其他产品和任务未变，交独立审核人验收，并记录下一次更新责任人及复核时间。仍未开通定时采集时，按新鲜度要求另行安排受控复采。
5. 事务未提交时回滚该事务。部分审核已提交时保持产品隐藏，逐条核对并保留历史。公开后发现异常，按获批回退方案先撤下入口、刷新缓存并验证列表与 sitemap 已移除，再按需回退应用。数据纠正或备份恢复另行批准，不删除观测、历史或审计记录。

## 阶段 B · 单人复核、在线复采与回退

**状态**　生产待独立审查、可验证备份及负责人明确批准。本节是技术方案，不构成审批。仅适用于 Shadowrocket 受控首发、在线刷新和重新上架。沿用既有数据结构，无 schema 迁移，不更改内购别名目录、其他产品的任务要求、价格政策、索引资格或已批准的版本指纹。官网订阅、内购与应用本体的证据不能互用。

### 选择与不变项

- 本体价不进入内购采集器。使用[买断范围](../ai-price-site/lib/software-purchase-scope.ts)的唯一产品、规格、官方身份和 39 加 HK 店面清单。初始 40 店面原币按当时 USD 汇率折算约 2.672165–4.152408 美元。拟将首发合理区间向外取整到半美元，即 2.50–4.50 美元，含端点。区间需在 L3 单中独立签收。超出区间保留待审，严禁自动调宽或用历史价格覆盖。
- [受控命令](../ai-price-site/scripts/shadowrocket-intake.mjs)只接受显式目标、回环端口、库名、登录名、批次、活动 owner UUID、理由及逐操作确认。由同一位活动 owner 逐步核验，同一数据库登录可完成全程。受控终端从 task.env 校验目标和凭据，连接 geosub-postgres 的标准本机回环端口，使用已有 geosub_admin。CLI 只从 SHADOWROCKET_DB_PASSWORD 获取口令，不从 DATABASE_URL 推断目标。签批记录和受控终端保证身份映射，CLI 不认证外部签名。缺少必要身份、权限或内部失效凭据时停止。
- Node 22.18 以上的 22.x，在发行根下使用 `node --experimental-strip-types ai-price-site/scripts/shadowrocket-intake.mjs ACTION --target TARGET --database DATABASE --port PORT --user LOGIN --actor UUID --batch BATCH --reason REASON --confirm TARGET/DATABASE/PORT/ACTION/BATCH`。批次格式为 SR-八位日期-四至四十八位大写字母数字或连字符。仅 local 允许演练库 geosub_collector_test_shadowrocket_b。演示脚本仍锁定原独立预览库。切勿复用演练数据或演练账号。
- 单次命令持有会话互斥锁。写事务按全局审核锁、目录/观测锁及店面锁检查并发。网络取证在两个短事务之间进行，第二次事务重新核对目标。任何异常回滚整个当前步骤。拒绝旧批次、跨批次重放、重复店面、身份不符或摘要漂移。提交结果未知时先用只读 SQL 核对当前批回执，禁止盲重发。

### 批次流程

审核操作须显式给出 `--approval-id APR-...`、`--digest` 和 `--ids`。审批号在 APR- 后使用 4 至 64 位大写字母、数字或连字符，第一位不能为连字符。核准和生效必须使用同一审批号。审计记录保留操作人、数据库登录、理由、批次及相应摘要、审批号。每批单独获批，任何历史批次均不得重新采集或复用。

| 动作 | 额外输入 | 提交后验收 |
|---|---|---|
| init | 仅首发 | 只补缺失的草稿、待审规格和中英总览 SEO，核对 active A 级 App Store 来源及任务为零，审计绑定实际 ID |
| stage | --archive 全新绝对目录 | 无其他未结批次。重新采集全 40 区，留存原文 gzip、manifest.json、SHA-256 和整批摘要。仅写 40 条 pending 与审计，线上价格不变 |
| inspect | 无 | 首次生成复核底稿并写一次 inspect_shadowrocket 回执，再读不重复写。逐项核对原币、FX、身份、采集时间、原文 SHA-256、整批 digest 和观测 ID |
| approve-us | 审核参数，1 个 US ID | 草稿先提升 US。在线仅登记美区授权，旧 40 条继续公开 |
| approve-rest | 审核参数，除 US 外的 39 个 ID | 草稿仅提升其余 39 条，入口仍隐藏。在线必须先有 US 授权，再同事务先提升 US、后提升其余 39 条，核对价格、刷新派生数据并写 refresh_shadowrocket，保持公开 |
| publish | 审核参数，全 40 个 ID | 首发及重新上架同事务更新产品、规格、中英 SEO，刷新派生数据，写发布审计并核验。在线刷新已在上一步生效 |
| hide | 最新生效批次及 --approval-id | 允许独立撤回批准。同事务撤下四个公开状态，正式价转 review，保留全部记录。重新上架从新批次 stage 开始 |
| cancel | 未发布批次的 digest、全部 40 个 ID 和撤销审批号 | 解决超时或复核不通过。拒绝仍待审的观测，草稿已提升行保留为 review，不改在线正式价。若已在复采期间紧急下架，先取消旧复采，再以新批次重来 |

- [审核](../ai-price-site/lib/shadowrocket-review.mts)调用原 approve_price_observation。SQL 054 会在新增或更新时提升规格，草稿两次审批均在同事务内恢复本规格 review，在线刷新不更改目录状态。后台禁止单条批准、拒绝或忽略本应用观测，也不得用人工结算覆盖或自动任务替代。
- [质量检查](../ai-price-site/scripts/shadowrocket-quality.mts)只核对当前生效批次。按最新发布、刷新或撤回回执定位，逐区关联精确批次、观测、正式价、审批号和 US 顺序。SQL 065 的审核备注等生命周期字段与原始事实分离。历史、已取消和待审批次不能替代当前证据。非 USD 取同一 SQL 快照的 latest_exchange_rates，USD 固定单位换算。审核时 FX 和报价均不得超过 18 小时。后续门禁按入库时刻复核历史 FX，另保留全站 FX 门禁。
- 以最早店面观测时间起算，建议第 6 天前申请并完成下一批，第 7 天复查，最迟 8 天到期前完成刷新或获批撤回。只做 stage 或 US 授权不会延长有效期。工具允许过期后按新批次补救，不放宽 8 天或其他更严格的门禁。无自动排程和续期授权。
- 发布前在受控终端只读检查 task.env 是否配置 GEOSUB_INTERNAL_REVALIDATE_TOKEN。若缺失，获批后在主配置安全生成 32 字节随机值并保存为 64 位 hex，通过标准发布传递给任务与 Web。发布、在线刷新或撤回后，向受限回环 POST /api/internal/revalidate/shadowrocket，使用内部令牌，无请求体和参数。SQL 060 未覆盖软件，必须核验实际中英文列表、总览、子页、读模型与 sitemap，不能仅凭 204 判断收敛。
- 在独立 Linux 测试库对三次生效分别运行完整 preflight:full，另验后端测试和 V4/V5。生产数据操作、配置、标准发布、搜索引擎通知及恢复须在单独批准的明确边界内执行。
