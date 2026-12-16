# GeoSub 产品开发规范索引

本目录中的规范是 GeoSub v2.11 小团队开发基线。开始修改前，根据任务风险和范围阅读相应文件。

v2.11 更新的是团队工作流与核心治理规则，不要求为了统一编号而重写没有变化的领域规范。仍标记 v2.10 的设计、SEO、数据和信息架构文件代表其最后审阅版本，在被明确修订前继续有效。

## 项目宪法与专项细则

2026 年 12 月 16 日起，新增和修改功能都要兼顾全站一致性与单人维护成本。先读[项目宪法](governance/CONSTITUTION.md)，再用[七项验收清单](governance/CHECKLIST.md)判断影响范围，从[细则目录与示例](governance/00-index.md)选读相关章节。小改动无需逐章填表，已有功能随相关变更核对。

## 核心规范

- [WORKFLOW.md](WORKFLOW.md)：小团队角色、风险分级、文档要求、授权边界和默认工作流。
- [PRODUCT.md](PRODUCT.md)：产品定位、用户、边界、工作分类和版本策略。
- [INFORMATION_ARCHITECTURE.md](INFORMATION_ARCHITECTURE.md)：页面类型、区块职责、导航和响应式架构。
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)：颜色、排版、组件、状态、移动端和暗色规则。
- [SEO_POLICY.md](SEO_POLICY.md)：索引、URL、元数据、结构化数据、sitemap 和实验规则。
- [DATA_POLICY.md](DATA_POLICY.md)：价格、平台、来源、汇率、税费、购买力、报告和数据变更。
- [ENGINEERING_RULES.md](ENGINEERING_RULES.md)：范围、组件、数据访问、安全、提交和完成定义。
- [TESTING.md](TESTING.md)：自动化、浏览器、数据、SEO、可访问性和性能测试矩阵。
- [RELEASE.md](RELEASE.md)：版本、推送、生产升级、线上核验和回退。

## 支撑规范与登记表

- [后台信息架构与视觉统一](rfc-admin-information-architecture-2026-10-28.md)：第 11 节记录当前视觉优先决定、统一标准、验证与后续工作流范围。

- [六模块现状核对与实施清单](geosub-six-modules-current-state-and-backlog-2026-10-26.md)：基于 2.21.1 源码的归属盘点、既有能力与差距、五批依赖及验收，以及第一批本地字段契约/生命周期边界实施记录；不替代现行政策。

- [operator-release-observation.md](operator-release-observation.md)：发布连接隔离、防休眠、持久状态查询与分阶段只读探测。

- [product-brand-asset-register.md](product-brand-asset-register.md)：品牌素材来源、授权证据、复审周期和发布门禁登记。
- [rfc-growth-intelligence-api-v1-2026-08-30.md](rfc-growth-intelligence-api-v1-2026-08-30.md)：只读流量增长情报 API、日报/周报门禁、机器身份、隐私和分阶段上线方案。
- [growth-bing-shadow-adapter.md](growth-bing-shadow-adapter.md)：Bing shadow 采集与周报转换说明。
- [growth-google-shadow-adapter.md](growth-google-shadow-adapter.md)：Google Search Console shadow 采集与周报转换说明。
- [rfc-seo-index-lifecycle-and-sitemap-resilience-2026-08-31.md](rfc-seo-index-lifecycle-and-sitemap-resilience-2026-08-31.md)：页面级 SEO 状态、observe-only 历史、sitemap LKG 例外、实验冻结与分阶段上线边界。

## 使用顺序

按根目录 [AGENTS.md](../AGENTS.md) 阅读通用规则。专项细则与下列现行规范配套使用，验收深度沿用原有风险分级。

- UI：`INFORMATION_ARCHITECTURE.md`、`DESIGN_SYSTEM.md`、`TESTING.md`。
- SEO：`SEO_POLICY.md`、`DATA_POLICY.md`、`TESTING.md`。
- 数据：`DATA_POLICY.md`、`TESTING.md`、`RELEASE.md`。
- 新功能：L1 写简短任务说明，L2/L3 写与风险相称的 PRD，再读所有受影响规范。
- 架构或发布：L2/L3 写与风险相称的 RFC，并读 `ENGINEERING_RULES.md`、`TESTING.md`、`RELEASE.md`。

## 文档层级

这些文件定义当前规范。带日期的审计、实验和实施记录是证据，不自动成为长期政策。历史交接和路线图可能包含过期状态；发生冲突时以当前代码、生产事实和本规范为准，并显式记录需要更新的旧文档。

## 变更规则

- 规范变更必须单独提交或在明确的 Architecture PR 中完成。
- 修改规范时说明原因、影响、迁移和生效日期。
- 代码与规范冲突时，不得静默选择其一；先确认是代码缺陷还是规范需要修订。
