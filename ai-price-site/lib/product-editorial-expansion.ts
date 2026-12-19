import type { ProductEditorialContent } from "./product-editorial-content";
import type { SiteLocale } from "./site-locale";
import { shadowrocketApp, shadowrocketMetadata } from "./shadowrocket-metadata.ts";

type EditorialExpansion = Record<string, ProductEditorialContent>;

const zh: EditorialExpansion = {
  "apple-music": {
    summary:
      "本页比较 Apple Music 官网（Web）公布的月度续订价格，按个人、家庭和学生套餐分别列出。个人版供单人收听，家庭版通过家人共享供最多六位成员使用。学生版仅覆盖 Apple 官方公布该档位的市场，订阅时须验证学生资格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Apple 官方套餐说明",
    plans: {
      individual: {
        bestFor:
          "适合使用自己的 Apple 账户收听音乐、管理歌单并获取个性化推荐的个人用户。",
        difference:
          "个人版提供完整曲库和无广告收听。一份订阅覆盖一位用户，可在兼容设备或网页播放器使用。",
        sourceUrl: "https://www.apple.com/apple-music/",
      },
      family: {
        bestFor:
          "适合多人共享一份月度订阅，同时希望分开保存歌单、收藏和个性化推荐的家庭。",
        difference:
          "通过 Apple 家人共享可供最多六位成员使用。每位成员拥有独立的音乐资料库和个性化推荐。",
        sourceUrl: "https://support.apple.com/en-us/109339",
      },
      student: {
        bestFor:
          "适合在符合条件的高校就读、能验证学生资格且所在市场提供该套餐的学生。",
        difference:
          "学生版以优惠月费提供个人版的音乐权益，享受学生价最多 48 个月，期间需按要求重新验证资格。",
        availabilityNote:
          "学生资格结束、优惠期满或未按时重新验证后，订阅将按个人版价格续订。",
        sourceUrl: "https://support.apple.com/en-us/106008",
      },
    },
  },
  captions: {
    summary:
      "Captions 是面向短视频与社交内容的 AI 创作工具，覆盖字幕、翻译、配音和自动剪辑。App Store 内的套餐名称可能与官网当前的 Lite、Pro、Max 或 Scale 分层不同，因此本页按实际可购买的应用内套餐比较，不把不同平台的名称强行等同。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Captions 官方套餐说明",
    plans: {
      basic: {
        bestFor:
          "主要需要自动字幕、基础视频处理和轻量 AI 创作，希望先控制月费的个人用户。",
        difference:
          "Basic 是较低价的 App Store 入口层，通常比 Max 提供更少的高级模型、自动剪辑能力和生成额度。",
        availabilityNote:
          "Basic 属于应用内显示名称，官网套餐命名和权益可能不同；付款前应以当前账号内的功能清单为准。",
        sourceUrl: "https://help.captions.ai/docs/subscriptions",
      },
      max: {
        bestFor:
          "频繁制作社交视频，需要 AI Edit、更多生成模型或更高处理额度的创作者。",
        difference:
          "Max 面向更高频的 AI 视频工作流，通常解锁更广的模型与自动编辑能力，并提高生成和处理额度。",
        availabilityNote:
          "模型、额度和并发能力可能随平台与版本调整，请以应用内 Max 权益页为准。",
        sourceUrl: "https://help.captions.ai/docs/subscriptions",
      },
    },
  },
  crunchyroll: {
    summary:
      "Crunchyroll 付费层主要按同时观看设备数、离线下载和附加会员权益区分。Fan 适合单人串流，Mega Fan 增加多设备和离线功能，Ultimate Fan 则面向设备更多的家庭，但仅在部分市场提供。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Crunchyroll 官方会员说明",
    plans: {
      fan: {
        bestFor:
          "主要在一台设备观看动画，不需要离线下载或多人同时观看的个人用户。",
        difference:
          "Fan 提供无广告观看与完整会员片库，但通常只支持一台设备同时串流，也不含离线下载。",
        sourceUrl:
          "https://help.crunchyroll.com/hc/en-us/articles/19133832775956-Why-can-t-I-stream-on-multiple-devices-at-the-same-time",
      },
      "mega-fan": {
        bestFor:
          "需要手机离线下载、跨设备观看，或与家人共享更多同时串流名额的用户。",
        difference:
          "Mega Fan 通常支持四台设备同时观看，并加入离线下载和 Crunchyroll Game Vault 等权益。",
        sourceUrl:
          "https://help.crunchyroll.com/hc/en-us/articles/19133832775956-Why-can-t-I-stream-on-multiple-devices-at-the-same-time",
      },
      "ultimate-fan": {
        bestFor:
          "设备较多、需要最多同时串流名额，并重视商店或会员附加权益的重度用户。",
        difference:
          "Ultimate Fan 通常把同时串流提高到六台，并增加更高等级的会员权益。",
        availabilityNote:
          "Ultimate Fan 目前主要面向美国市场；其他地区可能只提供 Fan 与 Mega Fan。",
        sourceUrl:
          "https://help.crunchyroll.com/hc/en-us/articles/19133832775956-Why-can-t-I-stream-on-multiple-devices-at-the-same-time",
      },
    },
  },
  deezer: {
    summary:
      "Deezer 个人付费套餐提供无广告音乐、离线播放和高音质功能。Premium 面向单个账号，Family 则为同一家庭提供多个独立账号；地区价格、试用和年付选项可能不同。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Deezer 官方套餐说明",
    plans: {
      premium: {
        bestFor:
          "只需要一个个人音乐账号，希望无广告、离线收听并使用高音质播放的用户。",
        difference:
          "Premium 服务一个独立账号；如果多位家庭成员需要各自的收藏与推荐，应考虑 Family。",
        sourceUrl: "https://www.deezer.com/en/offers",
      },
      family: {
        bestFor:
          "希望最多六位家庭成员分别保留歌单、收藏、收听记录和个性化推荐的家庭用户。",
        difference:
          "Family 将 Premium 的核心音乐权益扩展到最多六个独立账号，而不是共享同一个播放档案。",
        availabilityNote:
          "家庭资格、价格、试用与年付选项因国家和结算平台而异。",
        sourceUrl: "https://www.deezer.com/en/offers",
      },
    },
  },
  "kling-ai": {
    summary:
      "Kling AI 是 AI 视频与图像生成工具。付费层通常按月度积分、任务队列、并发能力和高级生成权限区分；这些额度更新较快，因此 GeoSub 只比较可核验的订阅价格，不把某一时点的积分写成长期固定权益。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Kling AI 官方会员页",
    plans: {
      standard: {
        bestFor:
          "偶尔生成短视频或图片，希望以较低预算体验付费队列与更多创作额度的个人用户。",
        difference:
          "Standard 是付费入门层，月度积分、并发和优先级通常低于 Pro 与 Premier。",
        availabilityNote:
          "实际积分、模型和任务优先级会调整，请以登录后的会员页为准。",
        sourceUrl: "https://app.klingai.com/global/",
      },
      pro: {
        bestFor:
          "持续制作 AI 视频，需要比 Standard 更多月度额度和更顺畅工作流的创作者。",
        difference:
          "Pro 位于中间层，通常提高月度积分和生产能力，同时保持低于 Premier 的价格。",
        availabilityNote:
          "实际积分、模型和任务优先级会调整，请以登录后的会员页为准。",
        sourceUrl: "https://app.klingai.com/global/",
      },
      premier: {
        bestFor:
          "生成量较高、重视并发和任务优先级，并把 Kling AI 用于稳定生产的专业用户。",
        difference:
          "Premier 是个人订阅中的高额度层，主要价值在更大的创作容量和更高的任务处理能力。",
        availabilityNote:
          "实际积分、模型和任务优先级会调整，请以登录后的会员页为准。",
        sourceUrl: "https://app.klingai.com/global/",
      },
    },
  },
  kimi: {
    summary:
      "Kimi 是月之暗面推出的 AI 助手，覆盖对话、文档处理、深度研究、演示文稿和编程等任务。GeoSub 在这里比较 Apple App Store 可核验的 Moderato、Allegretto、Allegro 与 Vivace 周期性月度订阅；Kimi 官网与 App Store 的套餐名单可能不同，因此不把 Web 端权益直接套用到应用内购。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Kimi 官方套餐或 App Store 说明",
    plans: {
      moderato: {
        bestFor:
          "希望从 Kimi 较低价的周期性 App Store 会员开始，并主要用于日常对话、文档和轻量研究的个人用户。",
        difference:
          "在 GeoSub 当前 App Store 数据中，Moderato 是四个周期性月度档位的最低价层；Kimi 官网将同名档位定位为效率升级。",
        availabilityNote:
          "官网与 App Store 的套餐名单并不完全一致，实际额度和功能应以付款前的应用内权益页为准。",
        sourceUrl: "https://www.kimi.com/help/membership/membership-pricing",
      },
      allegretto: {
        bestFor:
          "更频繁使用 Kimi 处理专业研究、并行 Agent 或编程任务，并愿意为更高使用容量付费的个人用户。",
        difference:
          "Kimi 官网将 Allegretto 定位为专业档，并公开说明其额度和 Agent 能力高于 Moderato；应用内购的具体权益仍需单独核对。",
        availabilityNote:
          "GeoSub 比较的是 App Store 标价，不保证官网与应用内同名套餐在每个地区都具备完全相同的权益。",
        sourceUrl: "https://www.kimi.com/help/membership/membership-pricing",
      },
      allegro: {
        bestFor:
          "高频使用 Kimi 的研究、Agent、文档和编程能力，并需要更大额度或更强并行能力的重度个人用户。",
        difference:
          "Kimi 官网将 Allegro 定位为全能高阶档，公开权益高于 Allegretto；GeoSub 只确认 App Store 价格，不把动态额度写成固定承诺。",
        availabilityNote:
          "额度按实际用量消耗且可能调整，订阅前应在当前账号的应用内套餐页确认功能、限制和续费价格。",
        sourceUrl: "https://www.kimi.com/help/membership/membership-pricing",
      },
      vivace: {
        bestFor:
          "仅适合在 App Store 订阅页仍能看到 Vivace，并已确认其当期权益确实符合高强度使用需求的用户。",
        difference:
          "Vivace 是 GeoSub 当前 App Store 周期性月度套餐中的最高价层，但 Kimi 现行公开帮助中心未提供它的权益对照，因此不能推断固定额度或功能。",
        availabilityNote:
          "Vivace 可能是渠道或历史差异套餐；若应用内没有清晰列出权益，不应只因价格更高就假定功能更多。",
        sourceUrl:
          "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
      },
    },
  },
  "leonardo-ai": {
    summary:
      "Leonardo AI 是图像与视频生成平台。个人付费层主要按 Fast Tokens、并发生成、私密创作和 Relaxed Generation 权益区分，适合从日常视觉创作到高频专业生产的不同用户。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Leonardo AI 官方价格",
    plans: {
      essential: {
        bestFor:
          "需要私密生成和稳定月度额度，但创作频率仍以个人项目为主的用户。",
        difference:
          "Essential 是个人付费入门层，提供较低的 Fast Tokens 和并发数量，适合可预测的轻中度使用。",
        sourceUrl: "https://leonardo.ai/pricing",
      },
      premium: {
        bestFor:
          "持续制作图片、需要更多并发任务，并希望在快速额度外继续使用宽松图像生成的创作者。",
        difference:
          "Premium 明显提高 Fast Tokens 与并发能力，并加入 Relaxed Image Generation，适合更连续的生产。",
        sourceUrl: "https://leonardo.ai/pricing",
      },
      ultimate: {
        bestFor:
          "同时生产大量图片和视频，需要最高个人额度、更多并发与宽松生成能力的专业用户。",
        difference:
          "Ultimate 是最高个人层，提供最大的 Fast Tokens、并发能力，并扩展宽松图像与视频生成。",
        sourceUrl: "https://leonardo.ai/pricing",
      },
    },
  },
  podimo: {
    summary:
      "Podimo 提供独家播客、有声书和开放 RSS 节目。Premium 与 Premium Plus 的核心差异通常是每月可收听有声书的额度，但套餐名称和具体小时数会随国家变化。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Podimo 官方订阅说明",
    plans: {
      premium: {
        bestFor:
          "以独家播客为主、偶尔收听有声书，同时希望控制每月订阅支出的用户。",
        difference:
          "Premium 通常包含完整播客权益和较低的有声书月度额度，低于 Premium Plus。",
        availabilityNote:
          "有声书小时数、试用和套餐名称因国家而异，请以当地 Podimo 结算页为准。",
        sourceUrl:
          "https://support.podimo.com/hc/en-001/articles/35005460459025-Subscription-types",
      },
      "premium-plus": {
        bestFor:
          "经常收听有声书，需要比 Premium 更高月度收听额度的重度用户。",
        difference:
          "Premium Plus 保留播客权益，并通常提供更高的有声书月度额度。",
        availabilityNote:
          "有声书小时数、试用和套餐名称因国家而异，请以当地 Podimo 结算页为准。",
        sourceUrl:
          "https://support.podimo.com/hc/en-001/articles/35005460459025-Subscription-types",
      },
    },
  },
  poe: {
    summary:
      "Poe 将多个公司的 AI 模型与社区机器人集中在一个界面中。付费层主要按计算点数和可用容量区分，具体模型消耗会变化，因此选择时应同时看月费、点数和自己常用模型的成本。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Poe 官方购买说明",
    plans: {
      basic: {
        bestFor:
          "希望用一个账号轻量尝试多个 AI 模型，并且日常计算点消耗较低的用户。",
        difference:
          "Basic 是较低容量的付费入口，重点是以较低月费获得更多计算点，而不是固定无限使用某个模型。",
        availabilityNote:
          "点数额度、模型单次成本和平台可售套餐会变化，请以 Poe 当前购买页为准。",
        sourceUrl:
          "https://help.poe.com/hc/en-us/articles/19945140063636-Poe-Purchases-FAQs",
      },
      plus: {
        bestFor:
          "频繁使用高成本模型、长上下文或媒体生成，需要更高计算点容量的用户。",
        difference:
          "Plus 提供比 Basic 更高的使用容量，适合研究、编程和媒体生成等消耗较大的工作流。",
        availabilityNote:
          "点数额度、模型单次成本和平台可售套餐会变化，请以 Poe 当前购买页为准。",
        sourceUrl:
          "https://help.poe.com/hc/en-us/articles/19945140063636-Poe-Purchases-FAQs",
      },
    },
  },
  viki: {
    summary:
      "Rakuten Viki 主要提供亚洲电视剧与综艺。Standard 面向单人高清观看，Plus 提高画质和同时串流数量，并为部分内容提供离线下载；具体片库受地区授权影响。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Viki 官方套餐说明",
    plans: {
      standard: {
        bestFor:
          "主要由一人观看、720p 已足够，不需要多设备同时播放或离线下载的用户。",
        difference:
          "Standard 提供无广告会员片库和最高 720p，通常只支持一台设备同时串流。",
        availabilityNote:
          "节目授权和可观看地区会变化，购买会员不代表所有内容在当地可用。",
        sourceUrl:
          "https://support.viki.com/hc/en-us/articles/115011439408-What-Are-the-Viki-Pass-Plans-Available",
      },
      plus: {
        bestFor:
          "希望 1080p、更适合家庭的多设备同时观看，以及部分内容离线下载的用户。",
        difference:
          "Plus 通常把画质提高到 1080p、支持四台设备同时串流，并加入部分内容的离线下载。",
        availabilityNote:
          "Plus、离线下载和具体节目可能只在部分地区提供。",
        sourceUrl:
          "https://support.viki.com/hc/en-us/articles/115011439408-What-Are-the-Viki-Pass-Plans-Available",
      },
    },
  },
  "youtube-premium": {
    summary:
      "YouTube 的付费层分为价格更低的 Premium Lite，以及包含完整无广告、后台播放、下载和 YouTube Music Premium 的个人与家庭套餐。Lite 的广告和功能范围不同，不能视为完整 Premium 的低价复制。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 YouTube 官方会员说明",
    plans: {
      lite: {
        bestFor:
          "主要观看普通长视频，希望减少广告，并不需要 YouTube Music Premium 的用户。",
        difference:
          "Premium Lite 为多数非音乐视频提供较少广告，并逐步支持后台播放和下载；音乐、Shorts、搜索与浏览位置仍可能出现广告。",
        availabilityNote:
          "Lite 只在部分国家提供，功能上线进度也可能因账号和地区不同。",
        sourceUrl:
          "https://support.google.com/youtube/answer/15968883?hl=en-EN",
      },
      individual: {
        bestFor:
          "需要完整无广告体验、后台播放、离线下载和 YouTube Music Premium 的单个用户。",
        difference:
          "Individual 提供一个账号的完整 Premium 权益，比 Lite 覆盖更多内容类型并包含 Music Premium。",
        sourceUrl: "https://support.google.com/youtube/answer/6308116?hl=en",
      },
      family: {
        bestFor:
          "同住家庭中有多位成员需要各自的 YouTube Premium 与 Music Premium 账号。",
        difference:
          "Family 将完整 Premium 权益扩展给家庭管理员之外最多五位同住成员，并保留各自账号与推荐。",
        availabilityNote:
          "成员必须符合当地年龄和同一家庭住址要求，Google 会定期验证家庭资格。",
        sourceUrl:
          "https://support.google.com/youtube/answer/7507349?hl=en-EN",
      },
    },
  },
  canva: {
    summary:
      "Canva 是用于制作演示文稿、海报和社交媒体图片的在线设计工具。Pro 与 Business 主要差在 AI 工具额度和品牌管理功能，后者还提供广告表现分析。本页按地区比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Canva 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "独立制作海报、演示文稿或社交媒体图片，希望使用付费模板和设计素材的个人创作者。",
        difference:
          "Pro 面向单人使用，提供付费模板、编辑工具与 AI 功能，AI 使用额度低于 Business。",
        sourceUrl: "https://www.canva.com/pricing/",
      },
      business: {
        bestFor:
          "独立经营品牌或制作推广素材，需要查看广告表现并更频繁使用 AI 设计功能的个人用户。",
        difference:
          "在 Pro 的模板和素材基础上，Business 提高 AI 使用额度，扩展品牌管理功能，并提供广告表现分析。",
        sourceUrl: "https://www.canva.com/pricing/",
      },
    },
  },
  notion: {
    summary:
      "Notion 把笔记、项目文档和数据库放在一个工作区，适合管理个人资料与项目。Plus 相对免费版提高单个附件的上传上限，也延长页面历史保留时间。本页按地区比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Notion 官方套餐说明",
    plans: {
      plus: {
        bestFor:
          "用 Notion 管理个人项目或资料库，经常上传图片、视频和文档，或需要恢复旧版页面的用户。",
        difference:
          "相较于免费版，Plus 将单个文件的上传上限从 5 MB 提高到 5 GB，页面历史从 7 天延长至 30 天。",
        sourceUrl: "https://www.notion.com/pricing",
      },
    },
  },
  capcut: {
    summary:
      "CapCut 是用来剪辑视频、制作字幕和套用模板的编辑工具。Standard 与 Pro 的主要差异在于付费权益适用的设备和可用的进阶剪辑工具。本页按地区比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 CapCut 官方套餐说明",
    plans: {
      standard: {
        bestFor:
          "主要用手机完成短视频剪辑和发布，希望在移动端使用订阅权益的个人创作者。",
        difference:
          "Standard 的订阅权益主要面向手机应用。CapCut 将电脑端的会员功能列入 Pro。",
        sourceUrl:
          "https://www.capcut.com/help/valid-devices-for-standard-subscription",
      },
      pro: {
        bestFor:
          "在手机和电脑之间切换剪辑同一项目，需要在电脑端继续使用会员工具的创作者。",
        difference:
          "Pro 将会员权益扩展到电脑端，并提供进阶编辑工具，适合在多台设备上继续处理项目。",
        sourceUrl:
          "https://www.capcut.com/help/valid-devices-for-standard-subscription",
      },
    },
  },
  "adobe-lightroom": {
    summary:
      "Adobe Lightroom 是用于整理照片和编辑影像的工具，移动端付费功能包括蒙版、修复与照片同步。本页比较 Apple App Store 中可核验的个人应用内订阅价格，其中两档 Lightroom Premium 主要按云存储容量区分。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Adobe Lightroom 官方套餐说明",
    plans: {
      "premium-40gb": {
        bestFor:
          "主要用手机或平板修图，只需要在云端保留小型图库或近期拍摄项目的用户。",
        difference:
          "这是两档应用内 Premium 中容量较小的一档，提供 40 GB 云存储，适合只同步少量原片。",
        sourceUrl:
          "https://apps.apple.com/us/app/lightroom-photo-editor-video/id878783582",
      },
      "premium-100gb": {
        bestFor:
          "频繁导入照片或编辑 RAW 原片，希望在多台移动设备之间同步较大图库的用户。",
        difference:
          "这档应用内订阅提供 100 GB 云存储，可以保存和同步更多待编辑的原片。",
        sourceUrl:
          "https://apps.apple.com/us/app/lightroom-photo-editor-video/id878783582",
      },
    },
  },
  "microsoft-copilot": {
    summary:
      "Microsoft Copilot 是用于问答、写作和分析资料的个人 AI 助手，也可在 Microsoft 365 应用内协助处理文件。本页比较 App Store 中可核验的个人订阅价格。Personal 与 Premium 主要按 AI 使用上限和可用的高级 Copilot 功能区分。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Microsoft 官方套餐说明",
    plans: {
      personal: {
        bestFor:
          "经常用 Word 起草个人文档或在 PowerPoint 整理演示，需要在现有办公流程里使用 Copilot 的单人用户。",
        difference:
          "Microsoft 365 Personal 在办公应用内提供 Copilot 功能，人工智能使用额度低于 Premium。",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
      premium: {
        bestFor:
          "需要频繁用 Copilot 分析复杂资料、研究问题，或在办公应用里反复处理长文档和演示文稿的个人用户。",
        difference:
          "Microsoft 365 Premium 提高 Copilot 使用上限，并增加仅向订阅者本人开放的高级 AI 功能。",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
    },
  },
  "character-ai": {
    summary:
      "Character.AI 是与虚拟角色聊天、即兴扮演和创作故事的 AI 应用。付费档位主要按高级聊天样式的消息额度、对话记忆工具和广告展示方式区分。本页按地区比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Character.AI 官方套餐说明",
    plans: {
      plus: {
        bestFor:
          "经常与角色进行长对话或延续故事情节，希望持续使用高级聊天样式和完整记忆工具的用户。",
        difference:
          "高级聊天样式没有每日消息配额，套餐还提供无广告体验和完整的对话记忆工具。Lite 的高级样式设有每日消息配额。",
        sourceUrl:
          "https://support.character.ai/hc/en-us/articles/56173313531675-About-c-ai-lite",
      },
    },
  },
  "le-chat": {
    summary:
      "Le Chat 现称 Vibe，是 Mistral 用于问答、资料研究、内容创作和编程的 AI 助手。个人付费 Pro 主要提高消息和网页搜索额度，并扩展内容生成能力。本页比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Mistral 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "经常用助手搜索资料、整理研究结果或起草报告，需要比免费版更多消息与搜索额度的个人用户。",
        difference:
          "相较于免费版，Pro 提供更多消息和网页搜索次数、响应速度更快，并支持生成电子表格和演示文稿。",
        sourceUrl: "https://mistral.ai/pricing/",
      },
    },
  },
  runwayml: {
    summary:
      "Runway 是用来生成图像、视频和音频的创作工具。Standard 与 Pro 主要按月度生成积分区分，历史套餐 Unlimited 还有低速生成模式。本页按地区比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Runway 官方套餐说明",
    plans: {
      standard: {
        bestFor:
          "以制作短片样稿或尝试图像生成效果为主，所需月度积分较少的个人创作者。",
        difference:
          "Standard 是入门付费层，每月提供 625 点积分，可用于生成图像、视频或音频。",
        sourceUrl:
          "https://help.runwayml.com/hc/en-us/articles/15124877443219-How-do-credits-work",
      },
      pro: {
        bestFor:
          "经常迭代画面、生成片段或搭配音频，需要更多月度生成积分的个人创作者。",
        difference:
          "Pro 的每月积分增至 2,250 点，订阅所含的未用积分在计费日到期。",
        sourceUrl:
          "https://help.runwayml.com/hc/en-us/articles/15124877443219-How-do-credits-work",
      },
      unlimited: {
        bestFor:
          "仍在使用旧订阅，习惯在较慢的生成队列中反复尝试创作方向的用户。",
        difference:
          "Unlimited 在月度积分之外提供低速的 Explore 模式，可用于反复生成和比较创作方案。",
        availabilityNote:
          "Runway 自 2026 年 6 月 1 日起停止发售 Unlimited，并自 2026 年 12 月 1 日起分批将现有订户转到 Max。",
        indexingStatus: "legacy",
        sourceUrl:
          "https://help.runwayml.com/hc/en-us/articles/52068047744019-Unlimited-plan-is-switching-to-Max",
      },
    },
  },
  "f1-tv": {
    summary:
      "F1 TV 是 Formula 1 的官方赛事串流服务，提供赛事直播、实时计时和赛后回放。Access 侧重计时数据和回放，Pro 增加赛道环节直播与车载画面。本页按地区比较 Apple App Store 中可核验的个人应用内订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 F1 TV 官方套餐说明",
    plans: {
      access: {
        bestFor:
          "主要在赛后观看完整回放，比赛期间想用实时计时数据跟进赛况的车迷。",
        difference:
          "Access 提供实时计时和赛事回放，回放范围因地区而异。Pro 增加赛道直播和车载画面。",
        sourceUrl:
          "https://www.formula1.com/en/latest/article/f1-tv-launches-new-f1-tv-premium-subnoscription-tier.46ULoJHnve3zgO0pmiKzrF",
      },
      pro: {
        bestFor:
          "希望实时观看大奖赛、排位赛和练习赛，并在比赛中关注车手视角的车迷。",
        difference:
          "Pro 增加各赛道环节的无广告直播，观看时可切换到车手车载画面或收听车队无线电。",
        availabilityNote:
          "F1 TV Pro 只在指定国家和地区提供。",
        sourceUrl:
          "https://www.formula1.com/en/latest/article/f1-tv-launches-new-f1-tv-premium-subnoscription-tier.46ULoJHnve3zgO0pmiKzrF",
      },
    },
  },
  soundcloud: {
    summary:
      "SoundCloud 是音乐串流平台，收录独立音乐人与唱片公司的作品。听众付费层主要按曲库范围和音质区分，Go+ 提供完整曲库访问和高音质播放。本页按地区比较 Apple App Store 中可核验的个人听众订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 SoundCloud 官方套餐说明",
    plans: {
      "go-plus": {
        bestFor:
          "经常在 SoundCloud 发现新音乐，希望完整播放付费曲目、离线听歌并获得高音质的听众。",
        difference:
          "Go+ 保留 Go 的无广告和离线播放权益，还开放完整曲库及高音质播放。",
        sourceUrl:
          "https://help.soundcloud.com/hc/en-us/articles/360051072534-Choosing-the-Right-Subscription",
      },
    },
  },
  "microsoft-365": {
    summary:
      "Microsoft 365 将 Word、Excel、PowerPoint 等办公应用与 OneDrive 云存储组合成订阅。面向个人和家庭的付费档位主要按存储容量、可用人数、办公应用和 Copilot 权益区分。本页比较各地区 App Store 中面向个人和家庭的订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Microsoft 365 官方套餐说明",
    plans: {
      basic: {
        bestFor:
          "主要用 OneDrive 保存照片和文件、希望获得无广告 Outlook 邮箱体验的单个用户。",
        difference:
          "Basic 为一个用户提供 100 GB 的 OneDrive 云存储，并为符合条件的 Outlook 邮箱去除广告。",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/p/microsoft-365-basic/cfq7ttc0ktxs",
      },
      family: {
        bestFor:
          "希望家里多位成员分别使用 Word、Excel 等办公工具，并各自保存文件的家庭。",
        difference:
          "Family 可供最多六人使用，每人各有 1 TB 的 OneDrive 云存储。Copilot 的订阅权益由订阅者本人使用。",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
      personal: {
        bestFor:
          "独自使用 Word 写文档、用 Excel 管理表格，并希望在多个设备上存取文件的用户。",
        difference:
          "Personal 为一个人提供 1 TB 的 OneDrive 云存储、Word 和 Excel 等桌面应用以及套餐内的 Copilot 功能。",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
      premium: {
        bestFor:
          "经常借助 Copilot 研究资料或分析数据，同时需要使用 Microsoft 365 办公应用的订阅者。",
        difference:
          "Premium 在 Family 权益基础上，为订阅者本人提高 Copilot 使用额度，并加入高级研究和数据分析功能。",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
    },
  },
  notability: {
    summary:
      "Notability 是用于手写笔记、批注 PDF 和录音的笔记应用。个人付费档位主要按录音转写方式、自动摘要、测验和闪卡等学习工具区分。本页比较各地区 App Store 可核验的个人订阅价格，并标明计费周期。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Notability 官方套餐说明",
    plans: {
      "plus-yearly": {
        bestFor:
          "长期使用同一个笔记应用整理课堂录音和手写笔记，希望按年续订并在课后复习的用户。",
        difference:
          "Plus 按年计费，提供录音结束后的自动转写、手写转文字，以及有使用额度的笔记摘要功能。",
        sourceUrl:
          "https://support.gingerlabs.com/en-us/articles/16300172-notability-subscription-faq",
      },
      pro: {
        bestFor:
          "经常在课堂或会议中录音，希望现场看到文字转写，并把笔记转为测验和闪卡的用户。",
        difference:
          "这个 Pro 档位按月计费，在 Plus 基础上提供实时录音转写、笔记问答，以及不限次数的测验和闪卡。",
        sourceUrl: "https://www.notability.com/pricing",
      },
    },
  },
  todoist: {
    summary:
      "Todoist 是一款待办事项管理工具，可用来组织个人项目、安排任务日期和设置提醒。Pro 扩展个人项目容量，并提供日历布局、自定义提醒等规划工具。本页比较各地区 App Store 的个人 Pro 订阅价格，按月付和年付展示。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Todoist 官方套餐说明",
    plans: {
      "pro-monthly": {
        bestFor:
          "希望一个月一个月续订，并在日历中安排近期工作、学习任务或个人待办事项的用户。",
        difference:
          "这是按月计费的 Pro，与年付档位共用同一套功能，包含日历布局和自定义任务提醒。",
        sourceUrl: "https://www.todoist.com/pricing",
      },
      "pro-yearly": {
        bestFor:
          "已经用 Todoist 长期管理多个个人项目，准备全年使用并希望一年续订一次的用户。",
        difference:
          "年付 Pro 一年续订一次，提供与月付相同的功能，包括最多 300 个个人项目和任务时长设置。",
        sourceUrl: "https://www.todoist.com/pricing",
      },
    },
  },
  grammarly: {
    summary:
      "Grammarly 是提供语法、措辞和语气建议的英文写作工具。App Store 上的个人 Premium 订阅加入整句改写、语气建议、查重和生成式人工智能功能。页面按地区比较同一档位的月付和年付订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Grammarly 官方套餐说明",
    plans: {
      monthly: {
        bestFor:
          "近期需要集中修改英文邮件、报告或课程作业，希望按月订阅并使用整句改写建议的用户。",
        difference:
          "月付按月续订，提供与年付相同的个人 Premium 权益，包括整句改写和语气建议。",
        sourceUrl:
          "https://support.grammarly.com/hc/en-us/articles/33347704601613-Updating-the-Grammarly-Premium-plan-to-the-Grammarly-Pro-plan",
      },
      yearly: {
        bestFor:
          "长期用英文撰写邮件、文档或报告，经常使用语气建议和查重功能并偏好每年续订一次的用户。",
        difference:
          "年付每年续订一次，功能与月付 Premium 相同，包括查重和每月 1,000 次生成式人工智能提示。",
        sourceUrl:
          "https://support.grammarly.com/hc/en-us/articles/33347704601613-Updating-the-Grammarly-Premium-plan-to-the-Grammarly-Pro-plan",
      },
    },
  },
  heygen: {
    summary:
      "HeyGen 是一款 AI 数字人视频制作和翻译工具，可以把脚本做成带配音的数字人视频，也可以将已有视频翻译成其他语言。本页比较各地区通过 App Store 购买的个人订阅价格。比较套餐时可以看单条成片时长、导出分辨率和每月积分，Creator 和 Pro 1000 的单条时长上限相同，Pro 1000 提供更高的导出分辨率和更多积分。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 HeyGen 官方套餐说明",
    plans: {
      creator: {
        bestFor:
          "定期制作数字人讲解短片或翻译少量已有视频，通常以全高清分辨率发布内容的个人创作者。",
        difference:
          "月付 Creator 每月含 600 积分，支持单条最长 30 分钟的视频和 1080p 导出。",
        sourceUrl:
          "https://help.heygen.com/en/articles/10207693-how-to-get-started-with-heygen-for-mobile",
      },
      "pro-1000": {
        bestFor:
          "需要导出 4K 视频，或制作和翻译视频时经常用完 Creator 月度积分的个人创作者。",
        difference:
          "Pro 1000 每月含 1,000 积分，支持 4K 导出，单条视频时长上限仍为 30 分钟。",
        sourceUrl:
          "https://help.heygen.com/en/articles/10207693-how-to-get-started-with-heygen-for-mobile",
      },
      "pro-1500": {
        bestFor:
          "同一个月内要分批制作多条数字人视频，或翻译多个版本并需要较大积分余量的创作者。",
        difference:
          "App Store 将 Pro 1500 列为独立月付档，每月含 1,500 积分，比 Pro 1000 多 500 积分。",
        sourceUrl:
          "https://apps.apple.com/us/app/ai-avatar-generator-heygen/id6711356409",
      },
    },
  },
  "pollo-ai": {
    summary:
      "Pollo AI 是一款从文字、图片或参考视频生成短片和图像的创作工具，可用于制作社交视频、故事片段和设计素材。本页比较 App Store 个人订阅价格，月付 Lite 和 Pro 主要按生成额度区分，也有按周计费的 Premium 套餐。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Pollo AI 官方套餐说明",
    plans: {
      lite: {
        bestFor:
          "平时以生成少量图片或短片为主，需要一份固定月度额度来制作个人素材的创作者。",
        difference:
          "Lite 是按月计费的入门付费档，生成积分额度比 Pro 小，适合使用频率较低的项目。",
        sourceUrl: "https://pollo.ai/hub/deevid-ai-vs-pollo-ai",
      },
      pro: {
        bestFor:
          "经常根据同一组素材制作多版视频或图片，需要增加生成量的个人创作者。",
        difference:
          "Pro 是月付的较高档位，提供更大的生成积分额度，也支持比 Lite 更多的并行任务。",
        sourceUrl: "https://pollo.ai/hub/deevid-ai-vs-pollo-ai",
      },
      "weekly-premium": {
        bestFor:
          "计划在一周左右集中制作个人短片或配图，希望按周支付订阅费用的创作者。",
        difference:
          "Weekly Premium 以周为计费周期，App Store 把它与按月计费的 Lite 和 Pro 分开列出。",
        sourceUrl:
          "https://apps.apple.com/us/app/pollo-ai-ai-video-image/id6740024098",
      },
    },
  },
  "invideo-ai": {
    summary:
      "invideo AI 是一款结合 AI 视频生成和时间线剪辑的工具，可根据脚本或自有素材制作带配音的视频。Plus、Max 和 Generative 的主要差别是每月生成积分的额度。本页对比 App Store 个人订阅价格，方便按预期出片频率选择套餐。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 invideo AI 官方套餐说明",
    plans: {
      generative: {
        bestFor:
          "正在制作多场景短片，需要为同一镜头反复生成素材、挑选合适版本的个人创作者。",
        difference:
          "Generative 的每月生成积分多于 Max，适合短片制作中镜头较多、反复试做的工作量。",
        sourceUrl:
          "https://invideo.io/faq/which-invideo-pricing-plan-is-best-for-ai-video-creators/",
      },
      max: {
        bestFor:
          "定期发布短视频，需要在同一个月内完成素材生成和多次修改的个人创作者。",
        difference:
          "Max 的每月积分高于 Plus，给经常制作短内容的创作者留出更多生成和修改素材的余量。",
        sourceUrl:
          "https://invideo.io/faq/which-invideo-pricing-plan-is-best-for-ai-video-creators/",
      },
      plus: {
        bestFor:
          "刚开始尝试把脚本做成视频，或每月只制作少量单条短片的个人创作者。",
        difference:
          "Plus 是三档中每月生成积分较少的一档，适合试做单个镜头或完成轻量短视频项目。",
        sourceUrl:
          "https://invideo.io/faq/which-invideo-pricing-plan-is-best-for-ai-video-creators/",
      },
    },
  },
  anghami: {
    summary:
      "Anghami 是提供阿拉伯音乐和播客的串流平台，付费档位主要按可使用会员权益的账号数量区分。Plus 适用一个账号，Family 让同住家人分别保留自己的音乐库和推荐。本页比较通过 App Store 购买的个人及家庭订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Anghami 官方套餐说明",
    plans: {
      family: {
        bestFor:
          "同住家人都想使用会员功能，同时分别保留自己的歌单、收藏和音乐推荐。",
        difference:
          "Family 在一个订阅中最多包含六个独立的 Plus 账号，供同一住址的家庭成员使用。",
        sourceUrl:
          "https://support.anghami.com/hc/en-us/articles/360000567548-Anghami-Family-Plan-Subscription-Guide",
      },
      plus: {
        bestFor:
          "用自己的账号听歌，通勤或外出时希望提前下载曲目，也不希望播放被广告打断。",
        difference:
          "Plus 仅适用于一个账号，提供无广告听歌、下载曲目离线播放和查看歌词等权益。",
        sourceUrl:
          "https://support.anghami.com/hc/en-us/articles/360000567168-Overview-of-Anghami-Subscription-Plans",
      },
    },
  },
  mubi: {
    summary:
      "MUBI 是由编辑选片的电影串流服务，片单涵盖知名导演与新锐创作者的作品。常规串流会员有月付和年付，主要区别是续费周期。这里比较各地区 App Store 的个人月付订阅价格，供按月使用选片和下载功能的观众参考。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 MUBI 官方套餐说明",
    plans: {
      monthly: {
        bestFor:
          "想从策展片单发现不同地区和年代的电影，并希望按月决定是否续订的观众。",
        difference:
          "这档会员按月续订，可在线观看策展片库，也能通过 iPhone 或 iPad 应用下载影片离线观看。",
        sourceUrl:
          "https://apps.apple.com/us/app/mubi-stream-great-cinema/id626148774",
      },
    },
  },
  dramabox: {
    summary:
      "DramaBox 是以连载短剧为主的流媒体服务，提供都市情感、家庭故事等不同题材，适合用手机分段追剧。Membership 以订阅周期提供剧集观看权限。本页比较各地区 Apple App Store 可核验的个人订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 DramaBox 官方套餐说明",
    plans: {
      membership: {
        bestFor:
          "同时追看多部剧情短剧，希望用同一个会员订阅观看不同系列的个人观众。",
        difference:
          "Membership 提供订阅期内多部短剧的观看权限，通过 Apple 购买时可在账户设置管理续订。",
        sourceUrl:
          "https://apps.apple.com/us/app/dramabox-stream-drama-shorts/id6445905219",
      },
    },
  },
  boomplay: {
    summary:
      "Boomplay 是可串流音乐和播客的应用，收录非洲流行音乐等曲风，并提供专辑和策划歌单。个人订阅与免费收听的差别主要在播放广告、离线下载和订阅者专属歌单。本页比较 App Store 个人月度订阅在各地区的价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Boomplay 官方套餐说明",
    plans: {
      premium: {
        bestFor:
          "常用 Boomplay 听专辑或歌单，希望播放不中断，也会在没网时收听已下载音乐的听众。",
        difference:
          "月度订阅提供音乐无广告播放、不限量的离线音乐下载，以及仅订阅者可用的精选歌单。",
        sourceUrl:
          "https://apps.apple.com/us/app/boomplay-music-live-stream/id1437251983",
      },
    },
  },
  goodshort: {
    summary:
      "GoodShort 提供原创短剧和小说改编短片，片库覆盖现代爱情、校园故事等题材，便于在零碎时间观看。这里比较按周续订的 Weekly VIP，以各地区 Apple App Store 可核验的个人订阅价格为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 GoodShort 官方套餐说明",
    plans: {
      "weekly-vip": {
        bestFor:
          "常在通勤或等候时观看小说改编短剧，希望按周安排会员订阅的个人观众。",
        difference:
          "Weekly VIP 采用一周一个计费周期，会员通过 Apple 账户续订，自动续订可在订阅设置中关闭。",
        sourceUrl:
          "https://apps.apple.com/us/app/goodshort-short-dramas-hub/id6448176203",
      },
    },
  },
  reelshort: {
    summary:
      "ReelShort 是以原创竖屏迷你剧为主的流媒体应用，单集较短，涵盖爱情故事和逆袭题材。Subscription 是按订阅期付费的观看方式。本页比较各地区 Apple App Store 可核验的个人订阅价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 ReelShort 官方套餐说明",
    plans: {
      subscription: {
        bestFor:
          "喜欢在手机上连续观看竖屏迷你剧，并希望用 Apple 账户管理续订的个人观众。",
        difference:
          "Subscription 以订阅期提供剧集访问。通过 App Store 确认订阅后，Apple 账户负责扣款，可在账户订阅设置取消续订。",
        sourceUrl:
          "https://apps.apple.com/us/app/reelshort-stream-drama-tv/id1636235979",
      },
    },
  },
  "1password": {
    summary:
      "1Password 用来保存密码、通行密钥和其他登录资料，并可在多台设备上自动填写。本页比较 Apple App Store 应用内的个人月付和家庭年付订阅价格。两档的主要区别是使用人数和共享保险库：个人档为一个人使用，家庭档让每位成员保有自己的私人保险库，并可共同使用共享保险库。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 1Password 官方套餐说明",
    plans: {
      "individual-monthly": {
        bestFor:
          "一个人管理自己的登录资料，经常在手机、电脑与浏览器之间切换，需要自动填写账号和密码的用户。",
        difference:
          "个人档按月续订，供一个人使用，可在不同设备上同步资料，保存并自动填写密码、通行密钥和其他凭据。",
        sourceUrl:
          "https://apps.apple.com/us/app/1password-password-manager/id1511601750",
      },
      "family-yearly": {
        bestFor:
          "想和家人共享部分资料，例如家庭网络密码，同时希望每个人的私人登录资料仍各自保存的用户。",
        difference:
          "家庭档按年续订，可供最多五人使用。每位成员有独立的私人保险库，并可在共享保险库里存放大家都需要使用的资料。",
        sourceUrl:
          "https://support.1password.com/explore/families/",
      },
    },
  },
  goodnotes: {
    summary:
      "Goodnotes 是一款手写笔记和文档批注工具，可用于课程笔记、手写草稿和整理 PDF。本页比较各地区 Apple App Store 个人应用内订阅价格。Essential 和 Pro 都按年续订，Essential 适合以笔记和整理为主的使用方式，Pro 则增加更丰富的协作功能和会议转写工具。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Goodnotes 官方套餐说明",
    plans: {
      "essential-yearly": {
        bestFor:
          "主要自己写手写笔记、做课堂记录或批注 PDF，希望持续整理多个笔记本和文件夹的个人用户。",
        difference:
          "Essential 按年续订，支持不限数量的笔记本和文件夹、跨平台同步，以及通过公开链接分享文档。",
        sourceUrl:
          "https://support.goodnotes.com/hc/en-us/articles/13808767840015-Compare-Goodnotes-Plans-and-Features",
      },
      "pro-yearly": {
        bestFor:
          "经常与别人一起编辑笔记，或希望在会议过程中转写讨论内容并跟进实时摘要的个人用户。",
        difference:
          "Pro 按年续订，在 Essential 的基础上加入私密链接分享、实时协作，以及带实时摘要的云端会议转写。",
        sourceUrl:
          "https://support.goodnotes.com/hc/en-us/articles/13808767840015-Compare-Goodnotes-Plans-and-Features",
      },
    },
  },
  strava: {
    summary:
      "Strava 是用于记录跑步、骑行等活动的运动应用，也提供路线规划和训练数据分析。本页比较各地区 Apple App Store 应用内的个人月付和家庭年付订阅价格。个人订阅给一个账号解锁订阅功能，家庭年付可由同一国家的亲友用各自账号共享一个订阅。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Strava 官方套餐说明",
    plans: {
      subscription: {
        bestFor:
          "一个人记录跑步或骑行训练，希望持续查看训练日志、对比路段成绩并规划路线的运动爱好者。",
        difference:
          "个人订阅按月续订，为一个账号开通训练日志、路段排行榜和路线规划工具，适合独立记录与分析自己的训练。",
        sourceUrl:
          "https://support.strava.com/en-us/articles/15402044-what-features-are-included-in-a-strava-subscription",
      },
      "family-yearly": {
        bestFor:
          "居住在同一国家的亲友希望一起订阅，每个人都用自己的 Strava 账号记录活动和查看训练数据。",
        difference:
          "家庭档按年续订，覆盖订阅发起人和最多另外三位成员。每位成员都可使用订阅功能，受邀者须与发起人居住在同一国家且当时没有有效订阅。",
        sourceUrl:
          "https://support.strava.com/en-us/articles/15401631-what-is-strava-s-family-plan",
      },
    },
  },
  vsco: {
    summary:
      "VSCO 是用于修饰照片和短视频的应用，提供滤镜预设、调色和编辑工具。本页比较各地区 Apple App Store 个人应用内订阅价格。Plus 提供同一档位的月付和年付选择，主要区别是续订周期。Pro 年付在 Plus 的基础上提供更多编辑工具和专属预设。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 VSCO 官方套餐说明",
    plans: {
      "plus-monthly": {
        bestFor:
          "主要在手机上给照片套用预设或给短视频做调色，希望按照每月的创作安排续订的个人用户。",
        difference:
          "按月续订的 Plus 包含胶片风格的 Film X 预设、照片和视频编辑功能，以及色相、饱和度与明度的调节工具。",
        sourceUrl:
          "https://support.vsco.co/en/articles/15351286-vsco-plus-membership",
      },
      "plus-yearly": {
        bestFor:
          "全年经常用手机处理照片或短视频，希望继续使用 Plus 预设和调色工具并按年续订的创作者。",
        difference:
          "年付与月付使用同一套 Plus 编辑功能，包括 Film X 预设和视频调色工具，两档差别在续订周期。",
        sourceUrl:
          "https://support.vsco.co/en/articles/15351286-vsco-plus-membership",
      },
      "pro-yearly": {
        bestFor:
          "经常精细调整色彩和画面风格，或想整理作品集并通过画廊展示系列照片的摄影与视频创作者。",
        difference:
          "Pro 年付在 Plus 基础上增加专属 Pro 预设、进阶照片和视频编辑功能，以及用于展示作品的 VSCO Galleries。",
        sourceUrl:
          "https://support.vsco.co/en/articles/12698420-vsco-pro-membership",
      },
    },
  },
  dropbox: {
    summary:
      "Dropbox 是用来存储、同步和共享文件的云端服务。个人 Plus 提供 2 TB 存储空间，以及文件版本记录与误删恢复工具。本页比较各地区 Apple App Store 的个人应用内订阅价格。这里的 Plus 月付和年付属于同一档位，存储额度相同，区别在计费和续订周期。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Dropbox 官方套餐说明",
    plans: {
      "plus-monthly": {
        bestFor:
          "需要在多台设备之间同步照片和工作文件，希望使用个人云盘并按月安排支出的用户。",
        difference:
          "月付 Plus 提供 2 TB 存储空间和 30 天文件版本记录，可找回误删文件并恢复以前的版本，订阅按月续订。",
        sourceUrl:
          "https://apps.apple.com/us/app/dropbox-cloud-storage-backup/id327630330",
      },
      "plus-yearly": {
        bestFor:
          "长期需要在设备之间同步和备份文件，希望维持相同的个人存储额度并按年安排订阅的用户。",
        difference:
          "年付 Plus 同样提供 2 TB 存储空间和 30 天文件版本记录，可找回误删文件并恢复以前的版本，订阅按年续订。",
        sourceUrl:
          "https://apps.apple.com/us/app/dropbox-cloud-storage-backup/id327630330",
      },
    },
  },
  dreamina: {
    summary:
      "Dreamina 是字节跳动面向海外市场的 AI 图像与视频创作平台。它与国内版即梦 AI 使用独立的账号体系和商店分区。本页仅比较海外 App Store 的 Basic、Standard 和 Advanced 三档月度订阅标价。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Dreamina 官方套餐说明",
    plans: {
      basic: {
        bestFor:
          "偶尔需要生成配图或分镜草稿，希望按月取得一小笔创作额度的个人用户。",
        difference:
          "Basic 是这三档中每月点数较少的一档。图像与视频任务消耗的点数不同，可按常用模型估算每月能做几轮草稿。",
        sourceUrl:
          "https://dreamina.capcut.com/ai-image/dreamina-plans-for-creative-workflows",
      },
      standard: {
        bestFor:
          "每月都要交付一组图像或短视频，经常需要为同一素材尝试多个版本的创作者。",
        difference:
          "Standard 的月度点数多于 Basic，适合需要增加生成次数、同时仍能按月安排项目的创作者。",
        sourceUrl:
          "https://dreamina.capcut.com/ai-image/dreamina-plans-for-creative-workflows",
      },
      advanced: {
        bestFor:
          "同时制作多个项目，需要反复生成镜头、并重视繁忙时段排队优先级的创作者。",
        difference:
          "Advanced 在 Standard 之上增加月度点数，并提供较高的排队优先级。具体点数取决于结账时所选规格。",
        availabilityNote:
          "Advanced 可有多种点数规格，核对账号内列出的具体选项再比较。",
        sourceUrl:
          "https://dreamina.capcut.com/ai-image/dreamina-plans-for-creative-workflows",
      },
    },
  },
  elevenlabs: {
    summary:
      "ElevenLabs 可以把脚本合成为语音，并为播客、旁白或配音项目创建声音。官网将专业声音克隆列入 Creator 权益。本页比较 App Store 内 Creator 的月付和年付两种订阅周期。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 ElevenLabs 官方套餐说明",
    plans: {
      creator: {
        bestFor:
          "按项目制作课程旁白或播客配音，想按月安排声音克隆和语音生成用量的创作者。",
        difference:
          "Creator Monthly 按月续订。可对照官方的专业声音克隆和月度生成额度，估算当期脚本能制作多长的音频。",
        sourceUrl:
          "https://elevenlabs.io/pricing",
      },
      "creator-yearly": {
        bestFor:
          "全年持续更新有声内容，已经了解自己的语音生成需求，希望按年续订的制作人。",
        difference:
          "Creator Annual 是同一 Creator 档的年付选项。比较地区标价时看整年续订金额，制作计划仍需考虑每月分配的额度。",
        sourceUrl:
          "https://elevenlabs.io/pricing",
      },
    },
  },
  udio: {
    summary:
      "Udio 使用点数生成、延长和重新编排音乐片段。Standard 和 Pro 提供不同的月度创作额度，两档在 App Store 中都列有月付和年付。本页按套餐和续订周期分别比较地区标价。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Udio 官方套餐说明",
    plans: {
      standard: {
        bestFor:
          "按月写歌、试听编曲并延长选中片段，预计每首作品只需少量迭代的个人音乐人。",
        difference:
          "Standard Monthly 提供 Standard 的每月音乐生成额度，按月续订。可先按每首歌预计需要的修改次数安排用量。",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
      pro: {
        bestFor:
          "一个制作周期内需要比较多种编曲、反复延长片段，预计用量超出 Standard 的音乐人。",
        difference:
          "Pro Monthly 比 Standard Monthly 分配更多月度点数，适合需要多轮重做的曲目。两档均按月续订。",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
      "standard-yearly": {
        bestFor:
          "全年规律创作乐曲、每月用量落在 Standard 额度内，希望按年安排订阅的音乐人。",
        difference:
          "Standard Annual 按年结算，创作点数仍按月分配。比较年付标价时，应同时核对每月的可用点数。",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
      "pro-yearly": {
        bestFor:
          "全年都在制作多首歌曲、每月需要反复试听和调整编曲，希望保持 Pro 额度的创作者。",
        difference:
          "Pro Annual 按年续订，并保留 Pro 较高的每月点数上限。整年标价与每月可用于生成音乐的额度分别计算。",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
    },
  },
  "github-copilot": {
    summary:
      "本页比较 GitHub 官方 iOS 应用内提供的 Copilot 个人订阅档位。Pro、Pro+ 和 Max 都可用于代码补全与编程辅助，主要差别是随套餐提供的 AI 额度和可用模型范围。GitHub Pro 属于独立的账号订阅。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 GitHub Copilot 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "日常编写和维护代码，主要使用编辑器内补全，并偶尔通过对话理解代码的个人开发者。",
        difference:
          "Pro 是本页三档中的入门个人月付方案，提供行内代码建议，以及可用于对话或代理任务的月度 AI 额度。",
        availabilityNote:
          "在 GitHub 官方应用的订阅页认准 Copilot Pro。GitHub Pro 是另一项订阅。",
        sourceUrl:
          "https://github.com/features/copilot/plans",
      },
      "pro-plus": {
        bestFor:
          "经常利用编程助手审查改动、比较实现方案，需要比 Pro 更多模型选择和额度的开发者。",
        difference:
          "Pro+ 比 Pro 提供更高的月度 AI 额度，也扩大模型选择范围，适合经常用对话或代理处理开发任务的人。",
        sourceUrl:
          "https://github.com/features/copilot/plans",
      },
      max: {
        bestFor:
          "每天处理多个编程项目，经常进行多轮代码审查或代理任务、需要较大月度额度的个人开发者。",
        difference:
          "Max 提供这三档个人套餐中最高的月度 AI 额度，适合先按已有使用记录估算需求，再决定是否需要高于 Pro+ 的额度。",
        sourceUrl:
          "https://github.com/features/copilot/plans",
      },
    },
  },
  gamma: {
    summary:
      "Gamma 可以把提纲整理为演示文稿、文档或网页。官网的 Plus 档支持去除 Gamma 品牌标记，并增加图像模型选择。本页比较 App Store 中 Plus 的月付与年付标价。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Gamma 官方套餐说明",
    plans: {
      plus: {
        bestFor:
          "近期需要制作或交付演示文稿，希望移除 Gamma 品牌标记，并按月安排费用的人。",
        difference:
          "Plus Monthly 按月续订。官网列出的 Plus 工具包括去除品牌标记和使用高级图像模型，可在交付演示文稿前核对。",
        sourceUrl:
          "https://gamma.app/pricing",
      },
      "plus-yearly": {
        bestFor:
          "全年持续制作课件、销售提案或客户简报，已确定需要 Plus 功能并希望按年结算的人。",
        difference:
          "Plus Annual 按年续订，同属可去除品牌标记的 Plus 档。比较各地区时查看年度总额，并核对应用内的功能清单。",
        sourceUrl:
          "https://gamma.app/pricing",
      },
    },
  },
  pika: {
    summary:
      "Pika 可以用图片或文字制作短视频和视觉特效。本页沿用 App Store 内的 Standard 和 Pro 名称。Pika 在新版官网上将原 Standard 称为 Starter，将原 Pro 称为 Creator。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Pika 官方套餐说明",
    plans: {
      standard: {
        bestFor:
          "按月把照片做成动画、试做少量短片，希望先了解不同特效所需额度的创作者。",
        difference:
          "Standard Monthly 是这里的基础月付选项。核对应用内的视频生成额度时，可按常用特效和预计重做次数估算用量。",
        sourceUrl:
          "https://pika.art/faq",
      },
      pro: {
        bestFor:
          "每月集中制作多个短片，需要反复修改镜头，想按月核对 Pro 额度和续订费用的创作者。",
        difference:
          "Pro Monthly 是 Pro 档的月付条目。比较 Standard 时，应查看手机应用内列出的点数和支持的效果，再估算本月的制作量。",
        sourceUrl:
          "https://pika.art/faq",
      },
      "pro-yearly": {
        bestFor:
          "全年都在更新系列短片，已熟悉手机应用内 Pro 功能、希望按年安排订阅的创作者。",
        difference:
          "Pro Yearly 是相同 Pro 档的年付条目，地区标价覆盖整个续订年度。应在应用内核对点数的发放周期。",
        sourceUrl:
          "https://pika.art/faq",
      },
    },
  },
  "luma-dream-machine": {
    summary:
      "Luma Dream Machine 可以用文字或参考图生成图像和视频。本页比较应用内按月续订的三档套餐 Lite、Plus 和 Unlimited。选择时可分别核对作品用途、导出水印及可用的生成队列。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Luma Dream Machine 官方套餐说明",
    plans: {
      lite: {
        bestFor:
          "为个人练习、故事板或视觉草稿制作图像和视频，能接受作品带有水印的创作者。",
        difference:
          "Lite 按月提供生成额度，生成内容带有水印并限于非商业用途。对有商业交付需求的项目，可查阅 Plus 的授权条款。",
        availabilityNote:
          "应用内也有同名的年付条目。请核对续订周期为一个月。",
        sourceUrl:
          "https://lumalabs.ai/learning-hub/payments-subscriptions",
      },
      plus: {
        bestFor:
          "定期为客户或商业项目制作视觉素材，需要核对使用许可并交付无水印作品的创作者。",
        difference:
          "Plus 按月提供比 Lite 更多的生成额度，官方说明写明可导出无水印作品，并按该档条款用于商业项目。",
        availabilityNote:
          "核对订阅页显示的月付周期，再比较各地区的 Plus 标价。",
        sourceUrl:
          "https://lumalabs.ai/learning-hub/payments-subscriptions",
      },
      unlimited: {
        bestFor:
          "需要持续生成大量画面，对部分探索性任务可以接受较慢队列处理速度的制作人员。",
        difference:
          "Unlimited 除了快速生成额度，还提供 Relaxed 队列用于持续生成。两种队列的处理速度和适用范围需分别查看。",
        availabilityNote:
          "本页记录月付 Unlimited。结账时请分别确认续订周期和所用模型支持的生成队列。",
        sourceUrl:
          "https://lumalabs.ai/learning-hub/payments-subscriptions",
      },
    },
  },
  ideogram: {
    summary:
      "Ideogram 可以根据提示词生成含文字的海报、插图和设计草稿。本页比较 App Store 中 Basic、Plus 和 Pro 的月付与年付。各档的作品可见性和创作额度不同，适合按稿件保密要求和用量选择。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Ideogram 官方套餐说明",
    plans: {
      basic: {
        bestFor:
          "为个人练习或公开展示生成海报初稿，能够公开生成结果，并希望按月续订的设计者。",
        difference:
          "Basic Monthly 是应用内的按月基础档。Ideogram 说明 Basic 生成的图像为公开状态，使用前需考虑原稿能否公开。",
        availabilityNote:
          "Ideogram 的说明将 Basic 列为旧档，账号可选的订阅以应用内显示为准。",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      plus: {
        bestFor:
          "制作尚待客户审阅的海报或插图，需要在自行发布前保持生成结果私密的设计者。",
        difference:
          "Plus Monthly 按月续订。按官方的作品可见性说明，Plus 新生成的图像默认私密，创作者可以自行决定何时公开。",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      pro: {
        bestFor:
          "每月要为多组海报、插图制作大量变体，需要比 Plus 更大生成额度的创作者。",
        difference:
          "Pro Monthly 提供高于 Plus 的月度点数，适合为多组设计反复出稿。实际可生成张数取决于模型与任务设置。",
        sourceUrl:
          "https://ideogram.ai/pricing/",
      },
      "basic-yearly": {
        bestFor:
          "全年持续练习海报排版或生成可公开展示的图像，希望为 Basic 档按年安排预算的人。",
        difference:
          "Basic Annual 是基础档的年度续订。按年付款并不改变 Basic 图像的公开属性，有保密要求时需核对作品可见性。",
        availabilityNote:
          "Basic 为官方文档列出的旧档，请在账号内确认是否仍有年付选项。",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      "plus-yearly": {
        bestFor:
          "长期为客户准备图像草稿，希望全年保持私密生成，并按年续订 Plus 档位的设计者。",
        difference:
          "Plus Annual 按年结算并保留 Plus 的私密生成。比较标价时可将年度总额与全年的设计项目预算对照。",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      "pro-yearly": {
        bestFor:
          "全年持续交付多组视觉方案，每个月都要大量试稿，且已确定 Pro 额度适合团队项目的创作者。",
        difference:
          "Pro Annual 把 Pro 档按年结算，官网按月列出该档的点数。规划连续项目时，应比较每月额度和整年续订金额。",
        sourceUrl:
          "https://ideogram.ai/pricing/",
      },
    },
  },
  opusclip: {
    summary:
      "OpusClip 可将访谈、播客或讲座等长视频剪成带字幕的短片。Starter 面向个人剪辑，Pro 增加供多人协作的工作区。本页按应用内标记的 1 Pack 规格分别比较 Pro 的月付和年付。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 OpusClip 官方套餐说明",
    plans: {
      starter: {
        bestFor:
          "独立剪辑访谈或讲座，希望按月把长视频拆成带字幕的短片并发布到社交平台的创作者。",
        difference:
          "Starter 按月续订，提供自动选段、动态字幕和剪辑工具。需要在同一工作区与他人协作时，可比较 Pro。",
        sourceUrl:
          "https://www.opus.pro/pricing",
      },
      pro: {
        bestFor:
          "每月与同事一起从长视频选段、剪辑和统筹发布，希望使用共享工作区的内容制作人。",
        difference:
          "Pro Monthly 1 Pack 按月续订，Pro 提供团队工作区和多品牌素材设置。比较时核对一个订阅包包含的席位与额度。",
        sourceUrl:
          "https://www.opus.pro/pricing",
      },
      "pro-yearly": {
        bestFor:
          "全年运营固定视频栏目的制作团队，需要长期协作剪辑，希望按年续订一个 Pro 包。",
        difference:
          "Pro Yearly 1 Pack 是一个 Pro 订阅包的年度标价，需按同一包数比较。它延续 Pro 档的共享剪辑工作区。",
        sourceUrl:
          "https://www.opus.pro/pricing",
      },
    },
  },
  "otter-ai": {
    summary:
      "Otter.ai 将会议或导入的录音整理为可检索的转写记录。Pro 面向个人和小型团队，Business 增加管理员功能并支持更长的单场会议。本页分别比较两档在 App Store 的月付与年付标价。应用内名称可能与官网不同，实际权益与税费以账号内结账页为准。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Otter.ai 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "独立记录采访、课程或例会，需要在转写稿中检索发言并导出笔记，希望按月续订的人。",
        difference:
          "Pro Monthly 是个人或小型团队的月付选项，提供高级检索、导出与回放。可根据每月录音量核对套餐额度。",
        sourceUrl:
          "https://otter.ai/pricing",
      },
      "pro-yearly": {
        bestFor:
          "全年定期主持会议或开展访谈，已了解录音与导出需求，希望按年安排转写工具费用的人。",
        difference:
          "Pro Yearly 按年结算，提供 Pro 的检索、导出与录音回放功能。比较地区标价时看整年续订金额。",
        sourceUrl:
          "https://otter.ai/pricing",
      },
      business: {
        bestFor:
          "需要在工作区内查看使用记录、集中管理成员，并经常召开较长会议的团队管理员。",
        difference:
          "Business Monthly 在 Pro 的基础上增加活动日志与用量分析，也支持更长的单场会议，订阅按月续订。",
        sourceUrl:
          "https://otter.ai/pricing",
      },
      "business-yearly": {
        bestFor:
          "全年持续记录跨团队会议，需要长期保留团队管理功能并按年安排订阅的工作区负责人。",
        difference:
          "Business Yearly 是管理档位的年付选项，涵盖与月付 Business 同类的活动日志和用量分析，比较前需核对席位口径。",
        sourceUrl:
          "https://otter.ai/pricing",
      },
    },
  },
  "adobe-firefly": {
    summary:
      "Adobe Firefly 可在手机上用文字提示生成图像，也能编辑已有图片。本页只比较 Adobe 官方 iOS 应用内的 Mobile 月付和年付订阅。桌面端 Creative Cloud 网页套餐的应用权益与生成积分额度可能与 Mobile 不同。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Adobe Firefly 官方 App Store 内购列表",
    plans: {
      mobile: {
        bestFor:
          "希望用手机为一次活动生成配图，接下来是否继续使用还要看项目安排的创作者。",
        difference:
          "Mobile Monthly 按月续订，适合按一个月的创作需求核算开支。结账时可查当期包含的生成积分。",
        sourceUrl:
          "https://apps.apple.com/us/app/adobe-firefly-ai-generator/id6742595426",
      },
      "mobile-yearly": {
        bestFor:
          "全年持续在手机上制作视觉素材，已了解自己通常要消耗多少生成积分的创作者。",
        difference:
          "Mobile Yearly 是同一移动档位的年付选项。比较各地区续费时看整年的金额，积分发放周期另以应用内说明为准。",
        sourceUrl:
          "https://apps.apple.com/us/app/adobe-firefly-ai-generator/id6742595426",
      },
    },
  },
  "wispr-flow": {
    summary:
      "Wispr Flow 把口述内容转成可编辑的文字，可用来写邮件、消息或初稿。Pro 面向经常听写、容易用完免费字数的人。App Store 分别列出月付和年付的 Pro，选择时可以用平时的听写频率来衡量合适的续订周期。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Wispr Flow 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "集中几周口述采访笔记、草拟长邮件，想先看日常听写能节省多少打字时间的人。",
        difference:
          "Pro 月付提供不限字数的听写，可逐月决定是否续订。适合先体验一个完整工作月再评估长期需求。",
        sourceUrl:
          "https://wisprflow.ai/pricing",
      },
      "pro-yearly": {
        bestFor:
          "每天口述消息和工作文稿，已确定会在全年持续使用听写工具的作者或专业人士。",
        difference:
          "Pro 年付延长的是计费周期，核心仍是 Pro 的不限字数听写。把整年标价与预计会使用的月数一起比较。",
        sourceUrl:
          "https://wisprflow.ai/pricing",
      },
    },
  },
  lovable: {
    summary:
      "Lovable 可按自然语言描述创建和修改网站与应用，工作区用积分支付构建等操作。本页比较应用内按月续订的 Pro 与 Business。独立发布项目时可看自定义域名，团队采用统一身份登录时还要核对工作区管理功能。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Lovable 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "准备把原型发布到自有域名，并按月迭代页面或功能的独立开发者和小型项目团队。",
        difference:
          "Pro 支持为项目连接自定义域名，并为工作区提供构建用量。按项目的开发节奏选择合适的月度额度。",
        sourceUrl:
          "https://docs.lovable.dev/introduction/subscription-plans",
      },
      business: {
        bestFor:
          "由多人参与开发、需要同事用统一身份登录，并希望集中管理工作区访问权限的团队。",
        difference:
          "Business 在 Pro 的发布功能上增加工作区单点登录。两档都是月付，有统一登录要求时应优先核对这项能力。",
        sourceUrl:
          "https://docs.lovable.dev/introduction/subscription-plans",
      },
    },
  },
  quillbot: {
    summary:
      "QuillBot 提供改写和语法检查工具，适合对照同一句话的不同表达。Premium 增加了改写模式。本页比较该档的月付与年付订阅，短期交稿可按项目月份核算，长期写作则可结合全年修改文稿的频率比较。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 QuillBot 官方套餐说明",
    plans: {
      premium: {
        bestFor:
          "正在修改一篇论文或一组求职文书，希望在交稿前集中使用多种改写模式的人。",
        difference:
          "Monthly Plan 为按月续订的 Premium，可在一个编辑周期中切换改写模式，对照措辞与语气。",
        sourceUrl:
          "https://quillbot.com/upgrade",
      },
      "premium-yearly": {
        bestFor:
          "整个学年都要润色文章，或工作中每周需要反复修改报告、邮件和长文的写作者。",
        difference:
          "Annual Plan 将同一 Premium 档改为按年续订，适合跨多个写作项目使用。比较时看年度续费总额。",
        sourceUrl:
          "https://quillbot.com/upgrade",
      },
    },
  },
  monica: {
    summary:
      "Monica 将模型对话、写作和文档处理放在一个助手中。其 iOS 内购把 Pro、Pro+ 和 Unlimited 分别列为月付与年付。网页套餐的名称可能不同，选择前可在应用中按自己常用的模型核对查询次数、积分和使用限制。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Monica 官方 App Store 内购列表",
    plans: {
      pro: {
        bestFor:
          "主要用 Monica 起草邮件、处理日常问答，想先用一个月估算查询量的个人。",
        difference:
          "Pro Monthly 是这三档中的基础付费月订阅。可先将常用模型的查询额度与自己的一个月用量对照。",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "pro-plus": {
        bestFor:
          "经常在多个模型间切换，正在评估基础 Pro 的查询和积分安排是否够用的人。",
        difference:
          "Pro+ Monthly 是独立于 Pro 的进阶月付条目，适合先按月核对两档在具体模型与积分上的差异。",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      unlimited: {
        bestFor:
          "工作高峰连续数周需要密集使用模型，愿意先核对各项使用条件再订阅的用户。",
        difference:
          "Unlimited Monthly 是本页最高档的月付条目。具体模型仍可能受查询频率或积分规则约束，需查看应用内条款。",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "pro-yearly": {
        bestFor:
          "日常持续使用 Monica，并已按实际用量确认基础 Pro 能覆盖全年工作习惯的人。",
        difference:
          "Pro Yearly 按年续订基础 Pro。比较时查看完整年度费用，并单独核对应用中查询或积分的刷新周期。",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "pro-plus-yearly": {
        bestFor:
          "长期在多个模型之间对照回答，并已在应用中确认 Pro+ 权益适合自己的用户。",
        difference:
          "Pro+ Yearly 保留中间档位、改为按年结算。核对完整的 Pro+ 名称，可与同为年付的 Pro 和 Unlimited 区分。",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "unlimited-yearly": {
        bestFor:
          "全年从事密集文档处理或模型对话，已核对 Unlimited 各项限制并计划长期使用的人。",
        difference:
          "Unlimited Yearly 按年结算本页最高档。比较各地区时使用整年金额，并查看常用工具各自的实际用量规则。",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
    },
  },
  "you-com": {
    summary:
      "You.com 可在对话中结合网页检索回答问题，适合查找资料并回看引用来源。本页比较官方 iOS 应用列出的 YouPro 月付与年付。研究项目的持续时间、所用模型与查询需求，可帮助判断哪种续订周期合适。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 You.com 官方 App Store 内购列表",
    plans: {
      pro: {
        bestFor:
          "要为短期研究项目搜索资料、比较说法和检查引用来源，准备逐月安排预算的人。",
        difference:
          "YouPro (Monthly) 按月续订应用内的 YouPro，便于在集中调研阶段结束时重新评估订阅需求。",
        sourceUrl:
          "https://apps.apple.com/us/app/you-com-enterprise-grade-ai/id1600782099",
      },
      "pro-yearly": {
        bestFor:
          "每周都要搜集行业资料或复核文章来源，并已确定会全年使用这款搜索工具的人。",
        difference:
          "YouPro (Annual) 是同一档位的年付条目。比较各地区标价时应对照完整年度续订金额。",
        sourceUrl:
          "https://apps.apple.com/us/app/you-com-enterprise-grade-ai/id1600782099",
      },
    },
  },
  plaud: {
    summary:
      "Plaud 会员可将录音转写为文字并整理摘要。本页比较 App Store 公开页可稳定区分的 Pro 月付、Pro 年付和 Annual Unlimited 年付会员标价。录音设备机身和一次性购买的转写分钟包不计入会员价格。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Plaud 官方套餐说明",
    plans: {
      pro: {
        bestFor:
          "每月有一批采访或会议录音要整理，希望按月比较实际时长与转写配额的用户。",
        difference:
          "Pro 月付按月续订，并有每月转写分钟额度。可用近期录音的合计时长判断这一档是否够用。",
        sourceUrl:
          "https://support.plaud.ai/hc/en-us/articles/11476636337295-What-s-the-difference-between-Extra-Minutes-and-the-Starter-Pro-and-Unlimited-plans",
      },
      "pro-yearly": {
        bestFor:
          "全年固定录制课程、访谈或例会，录音量通常在 Pro 每月转写额度内的人。",
        difference:
          "Pro 年付按年结算，转写分钟仍按月分配。比较年度费用时，也要看录音最多的单月是否会超过额度。",
        sourceUrl:
          "https://support.plaud.ai/hc/en-us/articles/11476636337295-What-s-the-difference-between-Extra-Minutes-and-the-Starter-Pro-and-Unlimited-plans",
      },
      "unlimited-yearly": {
        bestFor:
          "全年处理大量长会议或长访谈，预计会经常超过 Pro 月度转写分钟额度的人。",
        difference:
          "Annual Unlimited 是按年续订的高用量会员，区别在于可转写的时长。官方说明另列单日可处理的上限。",
        sourceUrl:
          "https://support.plaud.ai/hc/en-us/articles/11476636337295-What-s-the-difference-between-Extra-Minutes-and-the-Starter-Pro-and-Unlimited-plans",
      },
    },
  },
  speechify: {
    summary:
      "Speechify 可把网页、文档和图书读出声。App Store 的月付档有多组同名不同价的旧内购条目，本页仅比较标题与价格均可唯一识别的 Speechify Premium 年度订阅标价，便于对照不同地区的同一档位。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Speechify 官方套餐说明",
    plans: {
      "premium-yearly": {
        bestFor:
          "常年通过听读消化书籍和论文，需要比基础朗读更多的语音选择和播放速度的人。",
        difference:
          "年度 Premium 提供更多朗读声音和更高的播放速度。本页使用 Speechify Premium 这一内购标题比较整年订阅费用。",
        sourceUrl:
          "https://speechify.com/pricing/",
      },
    },
  },
  viggle: {
    summary:
      "Viggle 可根据参考动作制作角色短片，也可让角色跟随镜头实时表演。本页比较 Pro、Live、Live Max 月付及 Live Max 年付。App Store 上同名的 Pro 年付条目有多个价格并列，暂不纳入自动比价。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Viggle 官方 App Store 内购列表",
    plans: {
      pro: {
        bestFor:
          "准备在短期项目中用参考动作制作角色片段，主要工作是生成和剪辑视频的创作者。",
        difference:
          "Viggle Pro 按月续订，适合按生成短片的需要评估。同周期另外列有面向实时角色表演的 Live 系列。",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
      live: {
        bestFor:
          "想在一段时间内试播虚拟角色，让角色跟随镜头前的动作和表情实时表演的人。",
        difference:
          "Live Plan 按月续订，适合评估实时角色动画。若要进行较长直播，应对照应用内 Live 与 Live Max 的单场限制。",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
      "live-max": {
        bestFor:
          "一个月内有多场较长的角色直播，需要先核对单场时长是否覆盖排练与正式演出的人。",
        difference:
          "Live Max 是 Live 系列中的高阶月付档。两档都按月续订，选择前可对照单场直播时长和自己的排期。",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
      "live-max-yearly": {
        bestFor:
          "全年定期直播同一组虚拟角色，已用实际节目确认 Live Max 能满足单场需求的团队。",
        difference:
          "Live Max 年付提供同一实时表演档位的年度计费选项。比较跨地区的标价时使用完整年度订阅金额。",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
    },
  },
  recraft: {
    summary:
      "Recraft 可生成和编辑位图与矢量图，套餐以积分规格区分。部分地区的 App Store 公开列表仅展示前 10 项内购。个别地区未列出的高阶或年付档位会留空，不补默认值。比较时请同时核对规格名称与计费周期。",
    sectionTitle: "这个套餐适合谁",
    bestForLabel: "适合",
    differenceLabel: "与其他套餐的主要区别",
    availabilityLabel: "订阅前注意",
    sourceLabel: "查看 Recraft 官方套餐说明",
    plans: {
      basic: {
        bestFor:
          "每月制作少量插画或图标，想先按照实际使用的设计工具估算积分消耗的用户。",
        difference:
          "Basic 1k 是本页起步的月付积分档。不同模型和编辑操作的扣点不同，可先记录完成一幅作品的实际用量。",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-2k": {
        bestFor:
          "经常为一套视觉素材生成多个草案，预计 Basic 规格不足、希望按月调整预算的人。",
        difference:
          "Pro 2k 是介于 Basic 1k 与 Pro 4k 之间的月付积分档，适合对照同一组设计任务的预计扣点量。",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-4k": {
        bestFor:
          "一个项目月内要反复生成多个系列的插图、替换素材并测试设计变体的创作者。",
        difference:
          "Pro 4k 是本页月付选项中较大的积分规格，适合对照集中制作期间的用量。4k 标在套餐名中表示积分档。",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "basic-yearly": {
        bestFor:
          "每个月都有少量固定的图标或插图任务，已确认 Basic 规格足够并打算全年使用的人。",
        difference:
          "Basic 1k 年付保留入门积分档，按年度续订。可先用一个常规月份的任务量核对规格，再比较整年费用。",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-2k-yearly": {
        bestFor:
          "全年都在更新品牌视觉素材，已核对平时的设计迭代量落在中档积分规格内的团队。",
        difference:
          "Pro 2k 年付把中档积分规格改为按年续订。与同周期的 Pro 4k 比较时，可用每月实际扣点判断所需规格。",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-4k-yearly": {
        bestFor:
          "全年大量制作视觉素材，每个制作周期都需要多轮图像生成或矢量编辑的设计团队。",
        difference:
          "Pro 4k 年付是本页整年续订的较大积分规格。评估它与年付 Pro 2k 的差异时，要同时对照实际用量与整年总额。",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
    },
  },
  shadowrocket: {
    summary: shadowrocketMetadata.zh.description,
    sectionTitle: "Shadowrocket（小火箭）的价格包含什么",
    bestForLabel: "适合谁",
    differenceLabel: "费用包含什么",
    availabilityLabel: "购买前核对",
    sourceLabel: "查看美区 App Store 的 Shadowrocket 详情",
    plans: {
      "shadowrocket-one-time": {
        bestFor:
          "想在 iPhone 或 iPad 上用规则管理网络连接、查看请求记录的人。",
        difference:
          "一次性购买仅包含 Shadowrocket 客户端，官方不收取月租。其他产品或服务的费用不计入本表。",
        availabilityNote:
          `请在 Apple App Store 核对应用编号 ${shadowrocketApp.identifier}、开发者 Shadow Launch Technology Limited 和结算金额。`,
        sourceUrl: shadowrocketApp.url,
      },
    },
  },
};

const en: EditorialExpansion = {
  "apple-music": {
    summary:
      "Compare the regular monthly renewal prices published on the Apple Music website by market and plan. Individual serves one listener. Family covers up to six people through Family Sharing. Student prices cover markets where Apple offers the plan, and subscribing requires verified student status.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Key differences",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Apple Music plan guide",
    plans: {
      individual: {
        bestFor:
          "One listener who wants to manage playlists and receive personalized recommendations on their own Apple Account.",
        difference:
          "A single subscription gives one listener access to the full catalog and ad-free music on compatible devices or in the web player.",
        sourceUrl: "https://www.apple.com/apple-music/",
      },
      family: {
        bestFor:
          "Families who want one monthly subscription with separate libraries, playlists, and recommendations for each member.",
        difference:
          "Apple Family Sharing provides access for up to six people. Each person uses their own Apple Account and keeps their own music library and recommendations.",
        sourceUrl: "https://support.apple.com/en-us/109339",
      },
      student: {
        bestFor:
          "Students enrolled in qualifying higher education who can verify their eligibility in a market where Apple offers the plan.",
        difference:
          "Student members get the Individual plan's music features at a reduced monthly rate for up to 48 months. Apple requires periodic re-verification.",
        availabilityNote:
          "The subscription renews as Individual when eligibility ends, the discount period expires, or verification lapses.",
        sourceUrl: "https://support.apple.com/en-us/106008",
      },
    },
  },
  captions: {
    summary:
      "Captions is an AI creation tool for social video, covering captions, translation, dubbing and automated editing. App Store tier names can differ from the current Lite, Pro, Max and Scale labels on the web, so this page compares the subscriptions actually offered in the app instead of treating unlike platform tiers as identical.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Captions plan guide",
    plans: {
      basic: {
        bestFor:
          "Individuals mainly needing automatic captions, basic video processing and lighter AI creation at a lower monthly cost.",
        difference:
          "Basic is a lower-priced App Store entry tier and generally includes fewer advanced models, automated editing features and generation capacity than Max.",
        availabilityNote:
          "Basic is an in-app label. Web plan names and benefits may differ, so check the current feature list in your account before paying.",
        sourceUrl: "https://help.captions.ai/docs/subscriptions",
      },
      max: {
        bestFor:
          "Creators producing social video frequently who need AI Edit, broader model access or higher processing capacity.",
        difference:
          "Max targets higher-volume AI video workflows, typically unlocking a wider model set, automated editing and greater generation capacity.",
        availabilityNote:
          "Models, limits and concurrency can change by platform and release; confirm the current Max benefits in the app.",
        sourceUrl: "https://help.captions.ai/docs/subscriptions",
      },
    },
  },
  crunchyroll: {
    summary:
      "Crunchyroll paid tiers mainly differ by simultaneous streams, offline viewing and additional membership benefits. Fan suits a single viewer, Mega Fan adds multi-device and offline use, while Ultimate Fan targets larger households but is limited to selected markets.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Crunchyroll membership guide",
    plans: {
      fan: {
        bestFor:
          "Individuals who mainly watch anime on one device and do not need offline viewing or simultaneous household streams.",
        difference:
          "Fan includes ad-free access to the member library, but normally allows one simultaneous stream and does not include offline viewing.",
        sourceUrl:
          "https://help.crunchyroll.com/hc/en-us/articles/19133832775956-Why-can-t-I-stream-on-multiple-devices-at-the-same-time",
      },
      "mega-fan": {
        bestFor:
          "Viewers needing mobile downloads, cross-device use or more simultaneous streams for a household.",
        difference:
          "Mega Fan normally supports four simultaneous streams and adds offline viewing and benefits such as Crunchyroll Game Vault.",
        sourceUrl:
          "https://help.crunchyroll.com/hc/en-us/articles/19133832775956-Why-can-t-I-stream-on-multiple-devices-at-the-same-time",
      },
      "ultimate-fan": {
        bestFor:
          "Heavy users with more devices who want the largest stream allowance and additional store or membership perks.",
        difference:
          "Ultimate Fan normally raises simultaneous streaming to six devices and adds higher-tier membership benefits.",
        availabilityNote:
          "Ultimate Fan is primarily a US offering; many markets only offer Fan and Mega Fan.",
        sourceUrl:
          "https://help.crunchyroll.com/hc/en-us/articles/19133832775956-Why-can-t-I-stream-on-multiple-devices-at-the-same-time",
      },
    },
  },
  deezer: {
    summary:
      "Deezer paid plans provide ad-free music, offline listening and high-quality audio. Premium serves one account, while Family provides separate accounts for a household. Regional pricing, trials and annual billing options can differ.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Deezer plan guide",
    plans: {
      premium: {
        bestFor:
          "One listener wanting an individual music account with no ads, offline listening and high-quality audio.",
        difference:
          "Premium serves one independent account. Households needing separate libraries and recommendations should consider Family.",
        sourceUrl: "https://www.deezer.com/en/offers",
      },
      family: {
        bestFor:
          "Households wanting up to six members to keep separate playlists, favourites and personalised recommendations.",
        difference:
          "Family extends the core Premium music benefits to as many as six independent accounts rather than one shared profile.",
        availabilityNote:
          "Household eligibility, prices, trials and annual plans vary by country and billing platform.",
        sourceUrl: "https://www.deezer.com/en/offers",
      },
    },
  },
  "kling-ai": {
    summary:
      "Kling AI is an AI video and image creation service. Paid tiers generally differ by monthly credits, queues, concurrency and advanced generation access. These allowances change frequently, so GeoSub compares verifiable subscription prices without presenting a temporary credit allocation as a permanent benefit.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Kling AI membership page",
    plans: {
      standard: {
        bestFor:
          "Occasional short video or image creation with a lower budget and a need for more capacity than the free tier.",
        difference:
          "Standard is the paid entry tier, generally offering lower monthly credits, concurrency and queue priority than Pro or Premier.",
        availabilityNote:
          "Credits, models and task priority can change. Confirm current benefits on the signed-in membership page.",
        sourceUrl: "https://app.klingai.com/global/",
      },
      pro: {
        bestFor:
          "Regular creators who need more monthly capacity and a smoother production workflow than Standard.",
        difference:
          "Pro is the middle tier, generally increasing monthly credits and production capacity while costing less than Premier.",
        availabilityNote:
          "Credits, models and task priority can change. Confirm current benefits on the signed-in membership page.",
        sourceUrl: "https://app.klingai.com/global/",
      },
      premier: {
        bestFor:
          "High-volume professional users who value concurrency and queue priority for steady production work.",
        difference:
          "Premier is the high-capacity consumer tier, with its main value in larger creation capacity and stronger task throughput.",
        availabilityNote:
          "Credits, models and task priority can change. Confirm current benefits on the signed-in membership page.",
        sourceUrl: "https://app.klingai.com/global/",
      },
    },
  },
  kimi: {
    summary:
      "Kimi is Moonshot AI's assistant for chat, document work, deep research, presentations and coding. GeoSub compares the recurring monthly Moderato, Allegretto, Allegro and Vivace subscriptions verifiable in Apple's App Store. Kimi's web and App Store line-ups can differ, so web-plan benefits are not automatically assigned to in-app purchases.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Kimi plan or App Store details",
    plans: {
      moderato: {
        bestFor:
          "Individuals starting with a lower-priced recurring Kimi App Store membership for everyday chat, documents and lighter research.",
        difference:
          "Moderato is the lowest-priced of the four recurring monthly tiers in GeoSub's current App Store dataset; Kimi's website positions the same-named tier as a productivity upgrade.",
        availabilityNote:
          "The website and App Store do not always show the same plan line-up. Confirm current allowances and features in the in-app benefit sheet before paying.",
        sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
      },
      allegretto: {
        bestFor:
          "Individuals using Kimi more frequently for professional research, parallel Agent work or coding and willing to pay for greater capacity.",
        difference:
          "Kimi positions Allegretto as a professional tier with more credits and Agent capability than Moderato, while the exact in-app entitlements still require channel-specific confirmation.",
        availabilityNote:
          "GeoSub compares App Store list prices and does not assume that web and in-app plans with the same name have identical benefits in every region.",
        sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
      },
      allegro: {
        bestFor:
          "Heavy individual users who need larger allowances or stronger parallel capacity across Kimi research, Agent, document and coding workflows.",
        difference:
          "Kimi positions Allegro as its all-in-one premium web tier above Allegretto. GeoSub verifies its App Store price but does not present changing credit allowances as permanent promises.",
        availabilityNote:
          "Usage is metered and can change. Confirm features, limits and renewal pricing on the current in-app subscription page before purchase.",
        sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
      },
      vivace: {
        bestFor:
          "Only users who still see Vivace in the App Store subscription sheet and have verified that its current benefits justify the high-intensity use case they need.",
        difference:
          "Vivace is the highest-priced recurring monthly tier in GeoSub's current App Store dataset, but Kimi's current public help center does not provide a Vivace benefit comparison, so fixed features or allowances cannot be inferred.",
        availabilityNote:
          "Vivace may reflect a channel or legacy difference. A higher price alone should not be treated as proof of additional benefits when the in-app sheet is unclear.",
        sourceUrl:
          "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
      },
    },
  },
  "leonardo-ai": {
    summary:
      "Leonardo AI is an image and video generation platform. Individual paid tiers mainly differ by Fast Tokens, concurrent generations, private creation and Relaxed Generation benefits, serving users from everyday visual creation to high-volume professional production.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Leonardo AI pricing",
    plans: {
      essential: {
        bestFor:
          "Individuals needing private generation and predictable monthly capacity for personal or lighter commercial projects.",
        difference:
          "Essential is the paid individual entry tier, with fewer Fast Tokens and concurrent generations for light-to-moderate use.",
        sourceUrl: "https://leonardo.ai/pricing",
      },
      premium: {
        bestFor:
          "Active image creators needing more concurrent jobs and the ability to keep creating after fast capacity is used.",
        difference:
          "Premium substantially increases Fast Tokens and concurrency and adds Relaxed Image Generation for more continuous work.",
        sourceUrl: "https://leonardo.ai/pricing",
      },
      ultimate: {
        bestFor:
          "Professionals producing larger volumes of images and video who need the highest individual capacity and concurrency.",
        difference:
          "Ultimate is the top individual tier, offering the largest Fast Token allowance, more concurrency and relaxed image and video generation.",
        sourceUrl: "https://leonardo.ai/pricing",
      },
    },
  },
  podimo: {
    summary:
      "Podimo combines exclusive podcasts, audiobooks and open RSS shows. Premium and Premium Plus mainly differ in the monthly audiobook allowance, while plan names and exact listening hours vary by country.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Podimo subscription guide",
    plans: {
      premium: {
        bestFor:
          "Listeners focused on exclusive podcasts who only use audiobooks occasionally and want a lower monthly price.",
        difference:
          "Premium normally includes the full podcast benefits with a lower monthly audiobook allowance than Premium Plus.",
        availabilityNote:
          "Audiobook hours, trials and tier names differ by country. Check the local Podimo checkout page.",
        sourceUrl:
          "https://support.podimo.com/hc/en-001/articles/35005460459025-Subscription-types",
      },
      "premium-plus": {
        bestFor:
          "Frequent audiobook listeners who need a larger monthly listening allowance than Premium.",
        difference:
          "Premium Plus retains the podcast benefits and generally provides a higher monthly audiobook allowance.",
        availabilityNote:
          "Audiobook hours, trials and tier names differ by country. Check the local Podimo checkout page.",
        sourceUrl:
          "https://support.podimo.com/hc/en-001/articles/35005460459025-Subscription-types",
      },
    },
  },
  poe: {
    summary:
      "Poe brings models and community bots from multiple AI providers into one interface. Paid tiers mainly differ by compute points and usable capacity. Because model costs change, compare the monthly price, included points and the cost of the models you actually use.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Poe purchase guide",
    plans: {
      basic: {
        bestFor:
          "Light users who want to try several AI models through one account with relatively modest compute use.",
        difference:
          "Basic is the lower-capacity paid entry tier, providing additional compute points rather than unlimited use of a fixed model.",
        availabilityNote:
          "Point allowances, per-model costs and available tiers can change by platform and account. Check Poe's current purchase page.",
        sourceUrl:
          "https://help.poe.com/hc/en-us/articles/19945140063636-Poe-Purchases-FAQs",
      },
      plus: {
        bestFor:
          "Frequent users of higher-cost models, long context or media generation who need a larger compute-point allowance.",
        difference:
          "Plus provides more usable capacity than Basic for heavier research, coding and media-generation workflows.",
        availabilityNote:
          "Point allowances, per-model costs and available tiers can change by platform and account. Check Poe's current purchase page.",
        sourceUrl:
          "https://help.poe.com/hc/en-us/articles/19945140063636-Poe-Purchases-FAQs",
      },
    },
  },
  viki: {
    summary:
      "Rakuten Viki focuses on Asian dramas and variety shows. Standard is designed for one-person HD viewing, while Plus raises video quality and simultaneous streams and adds offline access for selected titles. The catalogue remains subject to regional licensing.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Viki plan guide",
    plans: {
      standard: {
        bestFor:
          "One viewer who is comfortable with 720p and does not need multiple simultaneous streams or offline viewing.",
        difference:
          "Standard includes the ad-free member library at up to 720p and normally supports one simultaneous stream.",
        availabilityNote:
          "Title licensing changes by market, and membership does not guarantee that every show is available locally.",
        sourceUrl:
          "https://support.viki.com/hc/en-us/articles/115011439408-What-Are-the-Viki-Pass-Plans-Available",
      },
      plus: {
        bestFor:
          "Viewers wanting 1080p, more household-friendly simultaneous streaming and offline access for selected titles.",
        difference:
          "Plus normally raises quality to 1080p, supports four simultaneous streams and adds offline viewing for selected content.",
        availabilityNote:
          "Plus, offline viewing and individual titles may only be available in selected regions.",
        sourceUrl:
          "https://support.viki.com/hc/en-us/articles/115011439408-What-Are-the-Viki-Pass-Plans-Available",
      },
    },
  },
  "youtube-premium": {
    summary:
      "YouTube offers the lower-priced Premium Lite alongside full Individual and Family memberships. Full Premium includes ad-free viewing, background play, downloads and YouTube Music Premium. Lite has a narrower ad and feature scope and is not simply a discounted copy of full Premium.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "YouTube membership guide",
    plans: {
      lite: {
        bestFor:
          "People who mainly watch regular long-form videos, want fewer ads and do not need YouTube Music Premium.",
        difference:
          "Premium Lite provides fewer ads on most non-music videos and is adding background play and downloads, while ads may remain on music, Shorts, search and browsing surfaces.",
        availabilityNote:
          "Lite is only sold in selected countries, and feature rollout can vary by account and region.",
        sourceUrl:
          "https://support.google.com/youtube/answer/15968883?hl=en-EN",
      },
      individual: {
        bestFor:
          "One person wanting the full ad-free experience, background play, offline downloads and YouTube Music Premium.",
        difference:
          "Individual gives one account the complete Premium benefits, covering more content than Lite and including Music Premium.",
        sourceUrl: "https://support.google.com/youtube/answer/6308116?hl=en",
      },
      family: {
        bestFor:
          "A household where several people need separate YouTube Premium and Music Premium accounts.",
        difference:
          "Family extends full Premium benefits to the manager and up to five additional household members while keeping separate accounts and recommendations.",
        availabilityNote:
          "Members must meet local age and same-household requirements, which Google may verify periodically.",
        sourceUrl:
          "https://support.google.com/youtube/answer/7507349?hl=en-EN",
      },
    },
  },
  canva: {
    summary:
      "Canva is an online design tool for presentations, posters and social graphics. Pro and Business differ mainly in AI allowances and brand management, with ad performance insights on Business. This page compares verified prices for individual App Store subscriptions across regions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Canva plan guide",
    plans: {
      pro: {
        bestFor:
          "Solo creators who make posters, slide decks or social graphics and want access to premium templates and design assets.",
        difference:
          "Pro serves one user and includes premium templates, editing tools and AI features, with a lower AI allowance than Business.",
        sourceUrl: "https://www.canva.com/pricing/",
      },
      business: {
        bestFor:
          "People who run a brand independently or create promotional assets and need ad insights and more room to use AI tools.",
        difference:
          "Business builds on Pro's templates and assets with a higher AI allowance, expanded brand controls and ad performance insights.",
        sourceUrl: "https://www.canva.com/pricing/",
      },
    },
  },
  notion: {
    summary:
      "Notion brings notes, project documents and databases into one workspace. Compared with Free, Plus supports larger file uploads and retains page history for longer. This page compares verified prices for individual App Store subscriptions across regions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Notion plan guide",
    plans: {
      plus: {
        bestFor:
          "People who manage personal projects or reference libraries in Notion and frequently attach files or restore earlier pages.",
        difference:
          "Plus raises the limit for each file upload from 5 MB to 5 GB and extends page history from 7 days to 30 days compared with Free.",
        sourceUrl: "https://www.notion.com/pricing",
      },
    },
  },
  capcut: {
    summary:
      "CapCut is a video editor for cutting footage, adding captions and working with templates. Standard and Pro differ mainly in which devices support paid features and which advanced tools are included. This page compares verified prices for individual App Store subscriptions across regions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "CapCut plan guide",
    plans: {
      standard: {
        bestFor:
          "Creators who edit and publish short videos mostly from their phones and want subscription features in the mobile app.",
        difference:
          "Standard benefits are primarily for the mobile app. CapCut includes paid desktop features in Pro.",
        sourceUrl:
          "https://www.capcut.com/help/valid-devices-for-standard-subscription",
      },
      pro: {
        bestFor:
          "Creators who move the same project between phone and computer and need paid editing tools on desktop.",
        difference:
          "Pro extends paid features to desktop and adds advanced editing tools for working across devices.",
        sourceUrl:
          "https://www.capcut.com/help/valid-devices-for-standard-subscription",
      },
    },
  },
  "adobe-lightroom": {
    summary:
      "Adobe Lightroom organizes and edits photos, with paid mobile tools such as masking, healing and photo sync. This page compares verified prices for individual App Store subscriptions, where the listed Lightroom Premium tiers differ in cloud storage capacity.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Adobe Lightroom plan guide",
    plans: {
      "premium-40gb": {
        bestFor:
          "People who edit mainly on a phone or tablet and keep a small library or recent shoots in the cloud.",
        difference:
          "The smaller in-app Premium tier comes with 40 GB of cloud storage for syncing a modest collection of originals.",
        sourceUrl:
          "https://apps.apple.com/us/app/lightroom-photo-editor-video/id878783582",
      },
      "premium-100gb": {
        bestFor:
          "Frequent photo importers and RAW editors who want to sync a larger library across mobile devices.",
        difference:
          "This in-app subscription comes with 100 GB of cloud storage, leaving more space to store and sync originals for editing.",
        sourceUrl:
          "https://apps.apple.com/us/app/lightroom-photo-editor-video/id878783582",
      },
    },
  },
  "microsoft-copilot": {
    summary:
      "Microsoft Copilot is a personal AI assistant for answering questions, writing and working with information. It is also built into Microsoft 365 apps. This page compares individual App Store prices for Personal and Premium, which differ mainly in AI usage limits and access to advanced Copilot features.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Microsoft plan guide",
    plans: {
      personal: {
        bestFor:
          "One person who wants to use Copilot while drafting documents in Word or putting together presentations in PowerPoint.",
        difference:
          "Microsoft 365 Personal includes Copilot in the productivity apps with lower AI usage limits than Premium.",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
      premium: {
        bestFor:
          "Individuals who use Copilot frequently to analyze complex material, research questions or work through long documents and presentations.",
        difference:
          "Microsoft 365 Premium raises Copilot usage limits and adds advanced AI features for the subscription owner.",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
    },
  },
  "character-ai": {
    summary:
      "Character.AI lets you chat with virtual characters, role-play and create stories. Its paid tiers differ mainly in access to premium chat styles, conversation memory and ads. This page compares verified App Store prices for individual subscriptions across regions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Character.AI plan guide",
    plans: {
      plus: {
        bestFor:
          "People who keep long conversations or ongoing stories and want consistent access to premium chat styles and memory tools.",
        difference:
          "Plus offers premium chat styles with no daily message quota, removes ads and unlocks the full set of memory tools. Lite has a daily quota for premium styles.",
        sourceUrl:
          "https://support.character.ai/hc/en-us/articles/56173313531675-About-c-ai-lite",
      },
    },
  },
  "le-chat": {
    summary:
      "Vibe, formerly Le Chat, is Mistral's AI assistant for questions, research, content creation and coding. Pro gives individuals more messages and web searches and expands what they can generate. This page compares verified prices for personal subscriptions billed through the App Store.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Mistral plan guide",
    plans: {
      pro: {
        bestFor:
          "Individuals who regularly research topics, organize findings or draft reports and need more messages and searches than Free includes.",
        difference:
          "Compared with Free, Pro includes more messages and web searches, faster responses and the ability to generate spreadsheets and slides.",
        sourceUrl: "https://mistral.ai/pricing/",
      },
    },
  },
  runwayml: {
    summary:
      "Runway is a creative tool for generating images, video and audio. Standard and Pro mainly differ in monthly generation credits, while the legacy Unlimited plan also has a slower generation mode. This page compares verified prices for individual App Store subscriptions by region.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Runway plan guide",
    plans: {
      standard: {
        bestFor:
          "Individual creators who make short video drafts or try out image generation and have modest monthly usage.",
        difference:
          "The entry-level paid tier includes 625 monthly credits that can be spent on image, video or audio generation.",
        sourceUrl:
          "https://help.runwayml.com/hc/en-us/articles/15124877443219-How-do-credits-work",
      },
      pro: {
        bestFor:
          "Individual creators who iterate on visuals, generate clips or add audio frequently and need a larger monthly generation allowance.",
        difference:
          "Pro raises the monthly allowance to 2,250 credits. Unused credits included with the subscription expire on the billing date.",
        sourceUrl:
          "https://help.runwayml.com/hc/en-us/articles/15124877443219-How-do-credits-work",
      },
      unlimited: {
        bestFor:
          "Existing subscribers who use a slower generation queue to try multiple creative directions.",
        difference:
          "Unlimited's Explore Mode adds slower generation alongside the monthly credits, allowing subscribers to iterate and compare results.",
        availabilityNote:
          "Runway stopped offering Unlimited on June 1, 2026, and began moving existing subscribers to Max in stages on December 1, 2026.",
        indexingStatus: "legacy",
        sourceUrl:
          "https://help.runwayml.com/hc/en-us/articles/52068047744019-Unlimited-plan-is-switching-to-Max",
      },
    },
  },
  "f1-tv": {
    summary:
      "F1 TV is Formula 1's official streaming service for live coverage, timing and race replays. Access focuses on timing data and replays, while Pro adds live track sessions and onboard feeds. This page compares verified prices for individual App Store subscriptions by region.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "F1 TV plan guide",
    plans: {
      access: {
        bestFor:
          "Fans who follow the race through live timing and watch the full replay afterwards.",
        difference:
          "Access includes live timing and race replays, with replay availability varying by region. Pro adds live track coverage and onboard feeds.",
        sourceUrl:
          "https://www.formula1.com/en/latest/article/f1-tv-launches-new-f1-tv-premium-subnoscription-tier.46ULoJHnve3zgO0pmiKzrF",
      },
      pro: {
        bestFor:
          "Fans who want to watch Grands Prix, qualifying and practice live and follow a driver's perspective during the race.",
        difference:
          "Pro adds ad-free live coverage of every track session, plus the ability to switch to driver onboard cameras or listen to team radio.",
        availabilityNote:
          "F1 TV Pro is available in selected countries and regions.",
        sourceUrl:
          "https://www.formula1.com/en/latest/article/f1-tv-launches-new-f1-tv-premium-subnoscription-tier.46ULoJHnve3zgO0pmiKzrF",
      },
    },
  },
  soundcloud: {
    summary:
      "SoundCloud streams music from independent artists and record labels. Paid listening tiers differ in catalog access and sound quality, with Go+ offering the full catalog and high-quality audio. This page compares verified regional prices for individual App Store listening subscriptions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "SoundCloud plan guide",
    plans: {
      "go-plus": {
        bestFor:
          "Listeners who frequently discover new music on SoundCloud and want to play subscriber tracks in full, listen offline and stream in high quality.",
        difference:
          "Go+ keeps Go's ad-free and offline listening benefits and adds access to the full catalog and high-quality audio.",
        sourceUrl:
          "https://help.soundcloud.com/hc/en-us/articles/360051072534-Choosing-the-Right-Subscription",
      },
    },
  },
  "microsoft-365": {
    summary:
      "Microsoft 365 offers subscriptions that combine productivity apps such as Word, Excel and PowerPoint with OneDrive storage. Consumer tiers differ in storage, how many people can use them, included apps and Copilot access. This page compares App Store subscription prices for individuals and households across regions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Microsoft 365 plan guide",
    plans: {
      basic: {
        bestFor:
          "One person who mainly needs OneDrive storage for photos and files and wants an ad-free Outlook inbox.",
        difference:
          "Basic includes 100 GB of OneDrive storage for one person and removes ads from eligible Outlook inboxes.",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/p/microsoft-365-basic/cfq7ttc0ktxs",
      },
      family: {
        bestFor:
          "Households where multiple people want their own copy of the productivity apps and separate cloud storage.",
        difference:
          "Family covers up to six people with 1 TB of OneDrive storage each. The subscription's Copilot benefits are reserved for the owner.",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
      personal: {
        bestFor:
          "One person who writes in Word, works in Excel and wants to keep files accessible across devices.",
        difference:
          "Personal includes 1 TB of OneDrive storage, desktop apps such as Word and Excel, and Copilot features for one person.",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
      premium: {
        bestFor:
          "People who use Microsoft 365 apps and frequently turn to Copilot for research or data analysis.",
        difference:
          "Premium builds on Family with higher Copilot limits and advanced research and analysis tools for the subscription owner.",
        sourceUrl:
          "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      },
    },
  },
  notability: {
    summary:
      "Notability combines handwritten notes, PDF annotation and audio recording. Paid individual tiers differ mainly in transcription, automatic summaries and study tools such as quizzes and flashcards. This page compares verified App Store prices by region and billing period.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Notability plan guide",
    plans: {
      "plus-yearly": {
        bestFor:
          "People who keep class recordings and handwritten notes in one app and prefer an annual subscription for reviewing them after class.",
        difference:
          "Plus is billed annually and includes post-recording transcription, handwriting-to-text conversion and a usage allowance for note summaries.",
        sourceUrl:
          "https://support.gingerlabs.com/en-us/articles/16300172-notability-subscription-faq",
      },
      pro: {
        bestFor:
          "People who record lectures or meetings regularly and want live transcripts and study materials generated from their notes.",
        difference:
          "This monthly Pro option adds live transcription, chat with your notes, and unlimited quizzes and flashcards to Plus.",
        sourceUrl: "https://www.notability.com/pricing",
      },
    },
  },
  todoist: {
    summary:
      "Todoist is a task manager for organizing personal projects, scheduling tasks and setting reminders. Pro increases personal project capacity and adds planning tools like a calendar layout and custom reminders. This page compares regional App Store prices for the monthly and annual Pro subscriptions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Todoist plan guide",
    plans: {
      "pro-monthly": {
        bestFor:
          "People who prefer to renew one month at a time and use the calendar to schedule their upcoming tasks.",
        difference:
          "Monthly billing gives you the same Pro features as the annual option, including calendar layout and custom task reminders.",
        sourceUrl: "https://www.todoist.com/pricing",
      },
      "pro-yearly": {
        bestFor:
          "People who already manage several ongoing projects in Todoist and prefer a single renewal each year.",
        difference:
          "Annual billing keeps the same Pro features as monthly billing, including up to 300 personal projects and task durations.",
        sourceUrl: "https://www.todoist.com/pricing",
      },
    },
  },
  grammarly: {
    summary:
      "Grammarly gives writers feedback on grammar, wording and tone. The individual Premium subscription sold through the App Store adds full-sentence rewrites, tone suggestions, plagiarism checks and generative AI features. This page compares regional prices for the same tier on monthly and annual billing.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Grammarly plan guide",
    plans: {
      monthly: {
        bestFor:
          "People working on a near-term writing project who want sentence-level edits and prefer a monthly renewal.",
        difference:
          "Monthly billing includes the same individual Premium features as annual billing, such as full-sentence rewrites and tone suggestions.",
        sourceUrl:
          "https://support.grammarly.com/hc/en-us/articles/33347704601613-Updating-the-Grammarly-Premium-plan-to-the-Grammarly-Pro-plan",
      },
      yearly: {
        bestFor:
          "People who write emails, documents or reports in English throughout the year and prefer an annual renewal.",
        difference:
          "Annual billing gives you the same Premium feature set as monthly billing, including plagiarism checks and 1,000 generative AI prompts per month.",
        sourceUrl:
          "https://support.grammarly.com/hc/en-us/articles/33347704601613-Updating-the-Grammarly-Premium-plan-to-the-Grammarly-Pro-plan",
      },
    },
  },
  heygen: {
    summary:
      "HeyGen creates AI avatar videos from scripts and translates existing videos into other languages. This page compares regional App Store prices for individual subscriptions. Compare the plans on maximum video length, export resolution and monthly credits. Creator and Pro 1000 share the same maximum video length. Pro 1000 offers higher-resolution exports and more credits.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "What changes",
    availabilityLabel: "Before subscribing",
    sourceLabel: "View official HeyGen plans",
    plans: {
      creator: {
        bestFor:
          "Individual creators who make avatar explainers or translate a few videos and normally publish in full HD.",
        difference:
          "Monthly Creator includes 600 credits, supports videos up to 30 minutes long and exports at 1080p.",
        sourceUrl:
          "https://help.heygen.com/en/articles/10207693-how-to-get-started-with-heygen-for-mobile",
      },
      "pro-1000": {
        bestFor:
          "Creators who need 4K exports or regularly use up their Creator credits making and translating videos.",
        difference:
          "Pro 1000 includes 1,000 monthly credits and supports 4K exports. The maximum video length stays at 30 minutes.",
        sourceUrl:
          "https://help.heygen.com/en/articles/10207693-how-to-get-started-with-heygen-for-mobile",
      },
      "pro-1500": {
        bestFor:
          "Creators who need more monthly credits for several avatar videos or for translating multiple versions.",
        difference:
          "The App Store lists Pro 1500 as a separate monthly tier with 1,500 credits, 500 more than Pro 1000.",
        sourceUrl:
          "https://apps.apple.com/us/app/ai-avatar-generator-heygen/id6711356409",
      },
    },
  },
  "pollo-ai": {
    summary:
      "Pollo AI creates short videos and images from text, photos, or reference footage for social posts, stories, and design projects. This page compares individual App Store subscriptions. The monthly Lite and Pro tiers mainly differ in generation capacity, and Weekly Premium bills on a weekly cycle.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Pollo AI plan guide",
    plans: {
      lite: {
        bestFor:
          "Creators who make a few personal images or clips at a time and want a set monthly allowance for their projects.",
        difference:
          "Lite is the entry-level monthly paid tier, with a smaller generation-credit allowance than Pro for less frequent use.",
        sourceUrl: "https://pollo.ai/hub/deevid-ai-vs-pollo-ai",
      },
      pro: {
        bestFor:
          "Individual creators who often generate several video or image variations from the same material and need more capacity.",
        difference:
          "Pro is the higher monthly tier, with a larger credit allowance and more simultaneous generation jobs than Lite.",
        sourceUrl: "https://pollo.ai/hub/deevid-ai-vs-pollo-ai",
      },
      "weekly-premium": {
        bestFor:
          "Creators planning a week of focused work on a personal video or images who prefer a weekly subscription.",
        difference:
          "The App Store lists Weekly Premium as a weekly option alongside the separate monthly Lite and Pro plans.",
        sourceUrl:
          "https://apps.apple.com/us/app/pollo-ai-ai-video-image/id6740024098",
      },
    },
  },
  "invideo-ai": {
    summary:
      "invideo AI combines AI video generation with timeline editing for creating narrated videos from a script or your own footage. Plus, Max, and Generative chiefly differ in their monthly generation credits. This page compares individual App Store subscription prices so you can match a tier to how often you create.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "invideo AI plan guide",
    plans: {
      generative: {
        bestFor:
          "Individual creators making a multi-scene short film who need to generate several versions of a shot before choosing one.",
        difference:
          "Generative includes more monthly generation credits than Max and is intended for short films with more shots and rounds of iteration.",
        sourceUrl:
          "https://invideo.io/faq/which-invideo-pricing-plan-is-best-for-ai-video-creators/",
      },
      max: {
        bestFor:
          "Individual creators who publish short videos regularly and need enough monthly capacity to generate and revise their footage.",
        difference:
          "Max offers more monthly credits than Plus, giving regular short-form creators more room to generate and revise footage.",
        sourceUrl:
          "https://invideo.io/faq/which-invideo-pricing-plan-is-best-for-ai-video-creators/",
      },
      plus: {
        bestFor:
          "Individual creators who are trying script-to-video tools or make only a few standalone clips each month.",
        difference:
          "Plus has the smallest monthly generation-credit allowance of these three tiers and suits shot tests or lighter short-video projects.",
        sourceUrl:
          "https://invideo.io/faq/which-invideo-pricing-plan-is-best-for-ai-video-creators/",
      },
    },
  },
  anghami: {
    summary:
      "Anghami streams Arabic music and podcasts. Its paid plans differ mainly in how many accounts get member benefits. Plus covers one account, while Family lets members of the same household keep separate libraries and recommendations. This page compares App Store prices for individual and household subscriptions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Anghami plan guide",
    plans: {
      family: {
        bestFor:
          "Family members in the same household who want separate playlists, favorites and music recommendations.",
        difference:
          "One Family subscription covers up to six separate Plus accounts for members of the same household.",
        sourceUrl:
          "https://support.anghami.com/hc/en-us/articles/360000567548-Anghami-Family-Plan-Subscription-Guide",
      },
      plus: {
        bestFor:
          "People who listen on their own account and want to download tracks for travel or listen without ads.",
        difference:
          "Plus applies to one account and adds ad-free listening, offline music downloads and on-screen lyrics.",
        sourceUrl:
          "https://support.anghami.com/hc/en-us/articles/360000567168-Overview-of-Anghami-Subscription-Plans",
      },
    },
  },
  mubi: {
    summary:
      "MUBI is a curated film streaming service featuring work from established and emerging directors. The standard streaming membership is available monthly or annually, with a different renewal interval for each. This page compares individual App Store prices for the monthly subscription across regions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "MUBI plan guide",
    plans: {
      monthly: {
        bestFor:
          "Viewers who want to explore curated films from different places and eras and prefer to renew one month at a time.",
        difference:
          "The monthly membership renews each month and includes streaming and offline film downloads in the iPhone and iPad apps.",
        sourceUrl:
          "https://apps.apple.com/us/app/mubi-stream-great-cinema/id626148774",
      },
    },
  },
  dramabox: {
    summary:
      "DramaBox streams episodic short dramas for mobile viewing, including contemporary romance and family stories. Membership provides viewing access for a subscription term. This page compares verified prices for individual App Store subscriptions by region.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "DramaBox plan guide",
    plans: {
      membership: {
        bestFor:
          "Viewers who follow several short dramas and want to watch different series with one membership.",
        difference:
          "Membership provides access to multiple short dramas for the subscription term. If purchased through Apple, renewal is managed in the Apple Account settings.",
        sourceUrl:
          "https://apps.apple.com/us/app/dramabox-stream-drama-shorts/id6445905219",
      },
    },
  },
  boomplay: {
    summary:
      "Boomplay streams music and podcasts, with genres such as Afrobeats and a selection of albums and curated playlists. Paying for the monthly subscription changes the listening experience through ad-free playback, offline music downloads and subscriber playlists. This page compares regional App Store prices for that individual subscription.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Boomplay plan guide",
    plans: {
      premium: {
        bestFor:
          "Regular listeners who play albums or playlists on Boomplay and want to listen without interruptions or an internet connection.",
        difference:
          "The monthly subscription offers ad-free music playback, unlimited offline music downloads and curated playlists for subscribers.",
        sourceUrl:
          "https://apps.apple.com/us/app/boomplay-music-live-stream/id1437251983",
      },
    },
  },
  goodshort: {
    summary:
      "GoodShort streams original shorts and adaptations of novels, including contemporary romance and school stories suited to viewing in short sessions. This page compares the weekly renewal option, Weekly VIP, using verified App Store prices for individual subscriptions by region.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "GoodShort plan guide",
    plans: {
      "weekly-vip": {
        bestFor:
          "Viewers who watch novel adaptations on commutes or while waiting and prefer to subscribe a week at a time.",
        difference:
          "Weekly VIP has a weekly billing cycle. Renewals are billed through the Apple Account, and automatic renewal can be turned off in subscription settings.",
        sourceUrl:
          "https://apps.apple.com/us/app/goodshort-short-dramas-hub/id6448176203",
      },
    },
  },
  reelshort: {
    summary:
      "ReelShort streams original vertical miniseries in short episodes, including romances and comeback stories. Its subscription provides viewing access for the membership term. This page compares verified regional App Store prices for individual subscriptions.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "ReelShort plan guide",
    plans: {
      subscription: {
        bestFor:
          "Viewers who like watching several episodes of a vertical series in a row on their phone and want to manage renewal through Apple.",
        difference:
          "Subscription offers access to series for a subscription term. The App Store charges the Apple Account after confirmation, and renewal can be cancelled in the account's subscription settings.",
        sourceUrl:
          "https://apps.apple.com/us/app/reelshort-stream-drama-tv/id1636235979",
      },
    },
  },
  "1password": {
    summary:
      "1Password stores passwords, passkeys and other account details and fills them in across devices. This page compares regional App Store prices for the monthly Individual and annual Family in-app subscriptions. The Individual plan is for one person. The Family plan gives members separate private vaults and a vault for shared items.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "1Password plan guide",
    plans: {
      "individual-monthly": {
        bestFor:
          "People who manage their own logins and use autofill across phones, computers and browsers.",
        difference:
          "The Individual plan renews monthly and covers one person. It syncs credentials across devices and supports storing and filling passwords and passkeys.",
        sourceUrl:
          "https://apps.apple.com/us/app/1password-password-manager/id1511601750",
      },
      "family-yearly": {
        bestFor:
          "Households that share some logins but want separate private vaults for each person's own accounts.",
        difference:
          "The annual Family plan covers up to five people. Each member has a private vault, and the shared vault holds items the household uses together.",
        sourceUrl:
          "https://support.1password.com/explore/families/",
      },
    },
  },
  goodnotes: {
    summary:
      "Goodnotes is a handwriting and document annotation app for taking notes and marking up PDFs. This page compares regional App Store prices for the personal in-app subscriptions. Essential and Pro both renew yearly. Pro extends the note-taking tools in Essential with more collaboration and meeting transcription features.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Goodnotes plan guide",
    plans: {
      "essential-yearly": {
        bestFor:
          "People who mainly work on their own notes and PDFs and want to keep notebooks organized across devices.",
        difference:
          "Essential renews yearly and includes unlimited notebooks and folders, cross-platform sync and document sharing by public link.",
        sourceUrl:
          "https://support.goodnotes.com/hc/en-us/articles/13808767840015-Compare-Goodnotes-Plans-and-Features",
      },
      "pro-yearly": {
        bestFor:
          "People who frequently work on shared documents or want live transcription and summaries during meetings.",
        difference:
          "Pro renews yearly and adds private sharing links, real-time collaboration and cloud meeting transcription with live summaries to the Essential features.",
        sourceUrl:
          "https://support.goodnotes.com/hc/en-us/articles/13808767840015-Compare-Goodnotes-Plans-and-Features",
      },
    },
  },
  strava: {
    summary:
      "Strava records activities such as running and cycling and offers tools for exploring routes and analyzing training. This page compares regional App Store prices for monthly Individual and annual Family in-app subscriptions. The difference is the number of people covered and how often the subscription renews.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Strava plan guide",
    plans: {
      subscription: {
        bestFor:
          "Runners and cyclists who want a training log, segment comparisons and route tools for their own activities.",
        difference:
          "The monthly Individual subscription covers one account and includes a training log, segment leaderboards and route planning.",
        sourceUrl:
          "https://support.strava.com/en-us/articles/15402044-what-features-are-included-in-a-strava-subscription",
      },
      "family-yearly": {
        bestFor:
          "Friends or family members in the same country who want subscription features on their separate Strava accounts.",
        difference:
          "The annual Family Plan covers the organizer and up to three others. Invitees must live in the same country as the organizer and cannot have an active Strava subscription when joining.",
        sourceUrl:
          "https://support.strava.com/en-us/articles/15401631-what-is-strava-s-family-plan",
      },
    },
  },
  vsco: {
    summary:
      "VSCO is a photo and video editor with presets and color adjustments. This page compares regional App Store prices for personal in-app subscriptions. Monthly and yearly Plus provide the same Plus editing features on different renewal cycles. Yearly Pro adds exclusive presets and more advanced editing tools.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "VSCO plan guide",
    plans: {
      "plus-monthly": {
        bestFor:
          "Mobile editors who use presets for photos or adjust colors in short videos and prefer to renew a month at a time.",
        difference:
          "Monthly Plus renews each month and includes Film X presets, photo and video editing, and color controls for hue, saturation and lightness.",
        sourceUrl:
          "https://support.vsco.co/en/articles/15351286-vsco-plus-membership",
      },
      "plus-yearly": {
        bestFor:
          "Creators who regularly edit photos and videos on mobile and want the Plus tools with a yearly renewal.",
        difference:
          "Yearly Plus includes the same Plus presets and editing tools as Monthly Plus, including Film X and video color controls. It renews once a year.",
        sourceUrl:
          "https://support.vsco.co/en/articles/15351286-vsco-plus-membership",
      },
      "pro-yearly": {
        bestFor:
          "Photographers and editors who want more control over their edits or a way to present a series of images in galleries.",
        difference:
          "Yearly Pro adds exclusive Pro Presets, advanced photo and video editing, and VSCO Galleries to the Plus features.",
        sourceUrl:
          "https://support.vsco.co/en/articles/12698420-vsco-pro-membership",
      },
    },
  },
  dropbox: {
    summary:
      "Dropbox stores, syncs and shares files across devices. The personal Plus plan includes 2 TB of storage and access to file version history and recovery. This page compares regional App Store prices for personal in-app subscriptions. Monthly and yearly Plus have the same storage allowance and differ in how often they renew.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Dropbox plan guide",
    plans: {
      "plus-monthly": {
        bestFor:
          "People who sync photos and files across devices and prefer a personal storage subscription that renews monthly.",
        difference:
          "Monthly Plus provides 2 TB of storage and 30 days of file version history and recovery. The subscription renews each month.",
        sourceUrl:
          "https://apps.apple.com/us/app/dropbox-cloud-storage-backup/id327630330",
      },
      "plus-yearly": {
        bestFor:
          "People who expect to keep using their personal cloud storage to sync and back up files throughout the year.",
        difference:
          "Yearly Plus provides the same 2 TB of storage and 30 days of file version history and recovery as Monthly Plus, with one renewal per year.",
        sourceUrl:
          "https://apps.apple.com/us/app/dropbox-cloud-storage-backup/id327630330",
      },
    },
  },
  dreamina: {
    summary:
      "Dreamina is ByteDance’s AI image and video platform for international markets. Mainland China’s Jimeng AI has a separate account system and storefront. This page compares only the three monthly subscriptions listed in overseas App Store regions. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Dreamina plan guide",
    plans: {
      basic: {
        bestFor:
          "People who make occasional illustrations or storyboard drafts and want a modest monthly allowance.",
        difference:
          "Basic has the smallest monthly credit allowance of the three tiers. The model and media type determine how many drafts that allowance can cover.",
        sourceUrl:
          "https://dreamina.capcut.com/ai-image/dreamina-plans-for-creative-workflows",
      },
      standard: {
        bestFor:
          "Creators who deliver images or short videos regularly and need several takes for each asset.",
        difference:
          "Standard includes more monthly credits than Basic, giving a recurring project more room for revisions at the same monthly billing interval.",
        sourceUrl:
          "https://dreamina.capcut.com/ai-image/dreamina-plans-for-creative-workflows",
      },
      advanced: {
        bestFor:
          "Creators producing several projects at once who need more attempts per shot and a higher queue priority.",
        difference:
          "Advanced increases the monthly allowance over Standard and has a higher queue priority. Check which credit allocation the selected offer includes.",
        availabilityNote:
          "Advanced can offer different credit allocations. Check the specific option shown for your account.",
        sourceUrl:
          "https://dreamina.capcut.com/ai-image/dreamina-plans-for-creative-workflows",
      },
    },
  },
  elevenlabs: {
    summary:
      "ElevenLabs turns scripts into speech for projects such as podcasts and narration. Its Creator tier includes professional voice cloning. The App Store comparison covers monthly and annual renewals of that tier. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "ElevenLabs plan guide",
    plans: {
      creator: {
        bestFor:
          "Narrators and podcasters who plan voice-cloning and speech generation one project month at a time.",
        difference:
          "Creator Monthly renews each month. Compare the tier’s professional voice cloning and monthly allowance with the length of the scripts you need to record.",
        sourceUrl:
          "https://elevenlabs.io/pricing",
      },
      "creator-yearly": {
        bestFor:
          "Producers with a year-round publishing schedule and a good estimate of their monthly narration needs.",
        difference:
          "Creator Annual bills the Creator tier by the year. Compare the full annual renewal amount and plan production around the monthly credit allocation.",
        sourceUrl:
          "https://elevenlabs.io/pricing",
      },
    },
  },
  udio: {
    summary:
      "Udio uses credits to generate, extend and remix music. Standard and Pro have different monthly credit allowances. Both appear in the App Store with monthly and annual billing, so each tier and renewal interval is compared separately. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Udio plan guide",
    plans: {
      standard: {
        bestFor:
          "Songwriters who create a few versions of an arrangement and extend selected clips during a month-long project.",
        difference:
          "Standard Monthly supplies the Standard monthly credit allowance. Generating, extending and remixing a track each draw on that allowance.",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
      pro: {
        bestFor:
          "Musicians comparing arrangements or extending many clips in one production month who expect to exceed Standard’s allowance.",
        difference:
          "Pro Monthly has a higher monthly credit limit than Standard Monthly, leaving more room for alternate takes. Both renew monthly.",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
      "standard-yearly": {
        bestFor:
          "Songwriters who make music throughout the year and can fit a typical month of work into the Standard allowance.",
        difference:
          "Standard Annual changes the billing interval to a year. Credits are still allocated by month, which matters when planning a busy recording session.",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
      "pro-yearly": {
        bestFor:
          "Creators with a year-round production schedule who use Pro’s larger monthly allowance for alternate versions of each song.",
        difference:
          "Pro Annual bills the Pro tier for a year. The higher monthly credit limit applies separately each month of that billing period.",
        sourceUrl:
          "https://help.udio.com/en/articles/10739134-credits-and-credit-limits",
      },
    },
  },
  "github-copilot": {
    summary:
      "This page compares the individual Copilot subscriptions in GitHub’s official iOS app. Pro, Pro+ and Max provide coding assistance and differ in their included AI credits and model access. GitHub Pro is a separate account subscription. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "GitHub Copilot plan guide",
    plans: {
      pro: {
        bestFor:
          "Individual developers who rely on inline completions and occasionally use chat to understand unfamiliar code.",
        difference:
          "Pro offers inline code suggestions and the smallest included monthly AI credit allowance of the three personal tiers.",
        availabilityNote:
          "Look for Copilot Pro in the GitHub app. GitHub Pro is a separate subscription.",
        sourceUrl:
          "https://github.com/features/copilot/plans",
      },
      "pro-plus": {
        bestFor:
          "Developers who use chat and coding agents frequently and need more model choices and credits than Pro includes.",
        difference:
          "Pro+ increases the monthly AI credit allowance over Pro and offers a broader model selection for chat and coding-agent tasks.",
        sourceUrl:
          "https://github.com/features/copilot/plans",
      },
      max: {
        bestFor:
          "Individual developers running frequent agent tasks or code reviews across several projects who can estimate their monthly usage.",
        difference:
          "Max has the largest monthly AI credit allowance of these individual subscriptions. Recent usage can help determine whether the extra capacity over Pro+ is needed.",
        sourceUrl:
          "https://github.com/features/copilot/plans",
      },
    },
  },
  gamma: {
    summary:
      "Gamma turns outlines into presentations, documents and websites. Its Plus plan adds branding removal and access to advanced image models. This page compares the App Store prices for monthly and annual Plus subscriptions. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Gamma plan guide",
    plans: {
      plus: {
        bestFor:
          "People preparing presentations for an upcoming project who want to remove Gamma branding and renew monthly.",
        difference:
          "Plus Monthly renews every month. Gamma lists branding removal and advanced image models among the Plus tools for preparing a deck.",
        sourceUrl:
          "https://gamma.app/pricing",
      },
      "plus-yearly": {
        bestFor:
          "Educators and presenters who regularly produce decks throughout the year and expect to keep using Plus tools.",
        difference:
          "Plus Annual bills the Plus tier by the year. Branding removal remains a Plus feature, and the listed regional charge covers a full year.",
        sourceUrl:
          "https://gamma.app/pricing",
      },
    },
  },
  pika: {
    summary:
      "Pika creates short videos and visual effects from images or text. This page uses the App Store labels Standard and Pro. Pika’s guide calls the former web Standard plan Starter and the former web Pro plan Creator. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Pika plan guide",
    plans: {
      standard: {
        bestFor:
          "Creators animating photos or making a small number of clips who want to measure how many credits their effects use.",
        difference:
          "Standard Monthly is the entry monthly option in this comparison. Check the in-app allowance against the effects and number of takes you expect to use.",
        sourceUrl:
          "https://pika.art/faq",
      },
      pro: {
        bestFor:
          "Creators editing several clips in a production month who want to review the Pro allowance before the next monthly renewal.",
        difference:
          "Pro Monthly renews monthly. The in-app credit allowance and available effects are the relevant comparison with Standard for a project with multiple revisions.",
        sourceUrl:
          "https://pika.art/faq",
      },
      "pro-yearly": {
        bestFor:
          "Creators publishing a series of videos throughout the year who know which Pro tools they use in the iOS app.",
        difference:
          "Pro Yearly is the annual renewal of the Pro tier. The regional price covers the year. Check in the app how often its credit allowance refreshes.",
        sourceUrl:
          "https://pika.art/faq",
      },
    },
  },
  "luma-dream-machine": {
    summary:
      "Luma Dream Machine creates images and video from text or reference images. This page compares its three monthly in-app subscriptions, Lite, Plus and Unlimited. Usage rights, watermarks and generation queues distinguish the tiers. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Luma Dream Machine plan guide",
    plans: {
      lite: {
        bestFor:
          "Creators making personal studies, storyboards or visual drafts who can work with a watermark.",
        difference:
          "Lite includes a monthly generation allowance. Luma describes output created on Lite as watermarked and licensed for non-commercial use.",
        availabilityNote:
          "The app also lists an annual offer under this name. Check that the renewal interval is one month.",
        sourceUrl:
          "https://lumalabs.ai/learning-hub/payments-subscriptions",
      },
      plus: {
        bestFor:
          "Creators producing client or commercial work who need unwatermarked output and commercial usage rights.",
        difference:
          "Plus includes more monthly generation credits than Lite. Its terms allow commercial use of qualifying output and downloads without a watermark.",
        availabilityNote:
          "Verify monthly billing in the app before comparing Plus prices across regions.",
        sourceUrl:
          "https://lumalabs.ai/learning-hub/payments-subscriptions",
      },
      unlimited: {
        bestFor:
          "High-volume creators who can send exploratory work through a slower queue while reserving fast credits for priority shots.",
        difference:
          "Unlimited adds relaxed-mode generation alongside fast credits. The relaxed queue trades processing speed for room to keep generating eligible work.",
        availabilityNote:
          "This listing covers monthly Unlimited. Check both the renewal interval and the queues supported for your chosen model.",
        sourceUrl:
          "https://lumalabs.ai/learning-hub/payments-subscriptions",
      },
    },
  },
  ideogram: {
    summary:
      "Ideogram creates images such as posters with lettering and illustrations from prompts. This page compares monthly and annual Basic, Plus and Pro subscriptions in the App Store. Image visibility and generation allowances are useful distinctions between the tiers. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Ideogram plan guide",
    plans: {
      basic: {
        bestFor:
          "Designers making public studies or poster drafts who can share the results and want monthly billing.",
        difference:
          "Basic Monthly renews each month. Ideogram documents public generation for Basic, an important distinction for work that can be shown publicly.",
        availabilityNote:
          "Ideogram documents Basic as a legacy tier. The subscription options you can select appear in your app.",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      plus: {
        bestFor:
          "Designers preparing client proofs who want to keep newly generated images private until they choose to publish.",
        difference:
          "Plus Monthly renews monthly and supports private generation. New images stay unpublished until the creator chooses to share them.",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      pro: {
        bestFor:
          "Creators producing many variations across poster or illustration projects who regularly need more credits than Plus provides.",
        difference:
          "Pro Monthly includes more monthly credits than Plus. How many variations those credits cover depends on the chosen models and settings.",
        sourceUrl:
          "https://ideogram.ai/pricing/",
      },
      "basic-yearly": {
        bestFor:
          "People making public image studies throughout the year who want to budget for Basic with one annual renewal.",
        difference:
          "Basic Annual bills the Basic tier for a year. The annual schedule retains Basic’s public generation setting, which matters for unpublished work.",
        availabilityNote:
          "Ideogram documents Basic as a legacy tier. Check whether your account offers its annual renewal.",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      "plus-yearly": {
        bestFor:
          "Designers preparing client drafts year-round who want to keep images private and renew Plus annually.",
        difference:
          "Plus Annual bills the Plus tier by the year and retains private generation. Compare the full renewal amount with the yearly design budget.",
        sourceUrl:
          "https://docs.ideogram.ai/create/create",
      },
      "pro-yearly": {
        bestFor:
          "Creators delivering multiple visual campaigns throughout the year who can plan around the Pro credit allowance.",
        difference:
          "Pro Annual renews yearly. Ideogram describes the Pro credit allowance by month, so both the annual charge and the monthly workload matter.",
        sourceUrl:
          "https://ideogram.ai/pricing/",
      },
    },
  },
  opusclip: {
    summary:
      "OpusClip turns long videos such as interviews and lectures into captioned clips. Starter is for individual editing. Pro adds a team workspace. The monthly and yearly Pro entries shown here both carry the in-app label 1 Pack. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "OpusClip plan guide",
    plans: {
      starter: {
        bestFor:
          "Solo editors who turn interviews or talks into captioned clips for social channels on a monthly schedule.",
        difference:
          "Starter renews monthly and covers AI clip selection, animated captions and editing. Pro adds a shared workspace for collaborative projects.",
        sourceUrl:
          "https://www.opus.pro/pricing",
      },
      pro: {
        bestFor:
          "Editors working with colleagues on clipping and publishing who want one Pro pack on a monthly renewal.",
        difference:
          "Pro Monthly 1 Pack renews monthly. Pro adds a team workspace and multiple brand kits. Check the seats and credits included in one pack.",
        sourceUrl:
          "https://www.opus.pro/pricing",
      },
      "pro-yearly": {
        bestFor:
          "Production teams running a regular video series who expect to use a shared editing workspace all year.",
        difference:
          "Pro Yearly 1 Pack is the annual renewal of one Pro pack with its team workspace. Keep the pack count fixed when comparing the full-year charge.",
        sourceUrl:
          "https://www.opus.pro/pricing",
      },
    },
  },
  "otter-ai": {
    summary:
      "Otter.ai turns meetings and imported recordings into searchable transcripts. Pro serves individuals and small teams. Business adds administration tools and support for longer meetings. Both tiers have monthly and annual App Store listings. Names in the app can differ from the website. Check your account’s checkout screen for the included features and applicable taxes.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Otter.ai plan guide",
    plans: {
      pro: {
        bestFor:
          "People recording interviews, classes or recurring meetings who need to search and export transcripts and prefer monthly billing.",
        difference:
          "Pro Monthly includes advanced search, export and playback for individuals and small teams. Check the recording allowance against a typical month.",
        sourceUrl:
          "https://otter.ai/pricing",
      },
      "pro-yearly": {
        bestFor:
          "People who run meetings or interviews throughout the year and can budget annually for transcript search and export.",
        difference:
          "Pro Yearly bills the Pro tier by the year, with its transcript search, export and playback tools. The regional listing covers the annual renewal.",
        sourceUrl:
          "https://otter.ai/pricing",
      },
      business: {
        bestFor:
          "Team administrators who need usage records for the workspace and support for longer meetings on a monthly subscription.",
        difference:
          "Business Monthly adds activity logs, usage analytics and support for longer meetings than Pro. This entry renews monthly.",
        sourceUrl:
          "https://otter.ai/pricing",
      },
      "business-yearly": {
        bestFor:
          "Workspace owners who expect to use team administration and meeting transcription throughout the year.",
        difference:
          "Business Yearly renews annually and includes the Business activity logs and usage analytics. Check the seat count when comparing renewal amounts.",
        sourceUrl:
          "https://otter.ai/pricing",
      },
    },
  },
  "adobe-firefly": {
    summary:
      "Adobe Firefly lets you generate images from a prompt and edit existing pictures on your phone. This comparison covers only the Mobile monthly and yearly subscriptions in Adobe’s official iOS app. Desktop Creative Cloud web plans can include different apps and generative credit allowances.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Adobe Firefly in-app purchases on the App Store",
    plans: {
      mobile: {
        bestFor:
          "Creators making images on a phone for a single campaign who want to review their subscription when the project ends.",
        difference:
          "Mobile Monthly renews one month at a time. Check the included generative credits against the images you expect to make that month.",
        sourceUrl:
          "https://apps.apple.com/us/app/adobe-firefly-ai-generator/id6742595426",
      },
      "mobile-yearly": {
        bestFor:
          "Creators making visuals on their phones throughout the year who already know how many credits their usual projects consume.",
        difference:
          "Mobile Yearly gives the Mobile tier an annual billing term. Compare the full renewal charge and check the in-app schedule for credit allocation separately.",
        sourceUrl:
          "https://apps.apple.com/us/app/adobe-firefly-ai-generator/id6742595426",
      },
    },
  },
  "wispr-flow": {
    summary:
      "Wispr Flow turns speech into editable text for emails, messages and drafts. Pro is intended for people who dictate regularly and would run into the free word allowance. The App Store lists Pro with monthly and annual renewal options.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Wispr Flow plan guide",
    plans: {
      pro: {
        bestFor:
          "People dictating interview notes or lengthy emails during a busy month who want to see how well speech fits their writing routine.",
        difference:
          "Monthly Pro provides unlimited dictation and renews one month at a time, giving you a full working month to gauge how often you use it.",
        sourceUrl:
          "https://wisprflow.ai/pricing",
      },
      "pro-yearly": {
        bestFor:
          "Writers and professionals who dictate messages and documents every day and expect that habit to continue across the year.",
        difference:
          "Annual Pro offers the same unlimited dictation with one yearly renewal. Compare the annual charge with the number of months you expect to dictate.",
        sourceUrl:
          "https://wisprflow.ai/pricing",
      },
    },
  },
  lovable: {
    summary:
      "Lovable builds and edits websites and apps from natural-language requests and uses workspace credits for tasks such as building. Both iOS subscriptions compared here renew monthly. Custom domains are relevant to publishing a project, while single sign-on matters to teams managing access.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Lovable plan guide",
    plans: {
      pro: {
        bestFor:
          "Independent builders and small teams that want to publish a prototype on their own domain and keep iterating each month.",
        difference:
          "Pro supports custom domains and includes a workspace allowance for building. Check that the monthly allocation fits your release schedule.",
        sourceUrl:
          "https://docs.lovable.dev/introduction/subscription-plans",
      },
      business: {
        bestFor:
          "Teams building together that need colleagues to sign in through a shared identity provider and administrators to manage access.",
        difference:
          "Business adds workspace single sign-on to the publishing features in Pro. Both subscriptions renew monthly, so compare the access controls your team needs.",
        sourceUrl:
          "https://docs.lovable.dev/introduction/subscription-plans",
      },
    },
  },
  quillbot: {
    summary:
      "QuillBot offers paraphrasing and grammar tools for comparing different ways to phrase a passage. Premium adds rewriting modes. Its monthly and annual subscriptions give occasional editors and people who revise drafts all year different billing options for the same tier.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "QuillBot plan guide",
    plans: {
      premium: {
        bestFor:
          "Writers revising a paper or a set of applications who want several paraphrasing modes for the period leading up to a deadline.",
        difference:
          "The Monthly Plan gives you Premium rewriting modes for a month at a time, useful when you need to compare wording and tone within one editing cycle.",
        sourceUrl:
          "https://quillbot.com/upgrade",
      },
      "premium-yearly": {
        bestFor:
          "Students editing throughout the academic year and professionals who revise reports, correspondence or long-form writing every week.",
        difference:
          "The Annual Plan renews the same Premium tier once a year, covering multiple writing projects with a single annual renewal charge.",
        sourceUrl:
          "https://quillbot.com/upgrade",
      },
    },
  },
  monica: {
    summary:
      "Monica brings model chat, writing and document tools into one assistant. Its iOS purchases list Pro, Pro+ and Unlimited with monthly and yearly terms. Web plan names can differ. Check the app’s terms for query allowances, credits and limits on the models you use.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Monica in-app purchases on the App Store",
    plans: {
      pro: {
        bestFor:
          "People drafting emails and answering everyday questions with Monica who want one billing month to measure their usage.",
        difference:
          "Pro Monthly is the entry paid tier among the three iOS offers compared here. Check its allowance for the models you use against a typical month.",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "pro-plus": {
        bestFor:
          "Frequent model switchers assessing whether the query and credit allowances on the base Pro tier meet their needs.",
        difference:
          "Pro+ Monthly is the intermediate monthly offer. Compare its in-app model allowances and credit allocation with Pro before choosing between them.",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      unlimited: {
        bestFor:
          "People with a few weeks of intensive model use ahead who want to review the limits for that workload before subscribing.",
        difference:
          "Unlimited Monthly is the top monthly offer compared here. Individual tools and models can still have credit or query limits under the in-app terms.",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "pro-yearly": {
        bestFor:
          "People using Monica regularly who have checked their usage and expect the base Pro tier to cover their work throughout the year.",
        difference:
          "Pro Yearly bills the base tier annually. Compare the full annual charge and check the app separately for when query or credit allowances refresh.",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "pro-plus-yearly": {
        bestFor:
          "People comparing responses across models year-round who have confirmed that the in-app Pro+ terms suit their work.",
        difference:
          "Pro+ Yearly bills the intermediate tier annually. The plus sign distinguishes this renewal from the base Pro offer over the same term.",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
      "unlimited-yearly": {
        bestFor:
          "People processing documents or chatting with models heavily year-round who have checked the Unlimited terms for their specific tools.",
        difference:
          "Unlimited Yearly is the top tier on an annual term. Compare the full-year charge, then check how each tool you use counts queries or consumes credits.",
        sourceUrl:
          "https://apps.apple.com/us/app/monica-ai-ultimate-ai-assist/id6450770590",
      },
    },
  },
  "you-com": {
    summary:
      "You.com combines conversational AI with web research so readers can ask questions and trace answers back to their sources. The official iOS app lists monthly and annual YouPro subscriptions. Consider the length of a research project and your use of model-based searches when choosing a billing term.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "You.com in-app purchases on the App Store",
    plans: {
      pro: {
        bestFor:
          "Researchers working on a short project who want to gather sources, compare accounts and inspect citations on a monthly budget.",
        difference:
          "YouPro (Monthly) renews the in-app YouPro subscription each month, making it possible to review the subscription as soon as a research sprint ends.",
        sourceUrl:
          "https://apps.apple.com/us/app/you-com-enterprise-grade-ai/id1600782099",
      },
      "pro-yearly": {
        bestFor:
          "People who gather industry research or verify article sources every week and expect to use the search assistant throughout the year.",
        difference:
          "YouPro (Annual) bills the same in-app tier for a full year. Use the annual renewal amount when comparing the purchase across storefronts.",
        sourceUrl:
          "https://apps.apple.com/us/app/you-com-enterprise-grade-ai/id1600782099",
      },
    },
  },
  plaud: {
    summary:
      "Plaud memberships turn recordings into transcripts and summaries. The public App Store listing reliably identifies the three offers compared here as monthly Pro, annual Pro and Annual Unlimited. Recording hardware and one-time packs of transcription minutes are excluded from the membership prices.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Plaud plan guide",
    plans: {
      pro: {
        bestFor:
          "People transcribing a batch of interviews or meetings who want to compare their actual recording time with a monthly allowance.",
        difference:
          "Monthly Pro renews each month and comes with a monthly transcription allowance. Add up the duration of your recent recordings to assess the fit.",
        sourceUrl:
          "https://support.plaud.ai/hc/en-us/articles/11476636337295-What-s-the-difference-between-Extra-Minutes-and-the-Starter-Pro-and-Unlimited-plans",
      },
      "pro-yearly": {
        bestFor:
          "People recording classes, interviews or meetings year-round whose workload usually fits the monthly Pro transcription allowance.",
        difference:
          "Annual Pro bills once a year while the transcription allowance is allocated monthly. Check your busiest month as well as the full-year cost.",
        sourceUrl:
          "https://support.plaud.ai/hc/en-us/articles/11476636337295-What-s-the-difference-between-Extra-Minutes-and-the-Starter-Pro-and-Unlimited-plans",
      },
      "unlimited-yearly": {
        bestFor:
          "People transcribing lengthy meetings or interviews throughout the year who expect to exceed the Pro monthly allowance regularly.",
        difference:
          "Annual Unlimited is the higher-volume annual membership. Its distinction is the amount of audio you can transcribe, with a daily ceiling in Plaud’s terms.",
        sourceUrl:
          "https://support.plaud.ai/hc/en-us/articles/11476636337295-What-s-the-difference-between-Extra-Minutes-and-the-Starter-Pro-and-Unlimited-plans",
      },
    },
  },
  speechify: {
    summary:
      "Speechify reads web pages, documents and books aloud. The App Store has several legacy monthly purchases that share names but have different prices. This comparison covers only the annual Speechify Premium subscription, whose title and price identify a single offer on the listing.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Speechify plan guide",
    plans: {
      "premium-yearly": {
        bestFor:
          "Readers who listen to books and papers throughout the year and want more voice choices and a wider range of playback speeds.",
        difference:
          "Annual Premium expands the voice selection and available listening speeds. The app lists this yearly purchase under the title Speechify Premium.",
        sourceUrl:
          "https://speechify.com/pricing/",
      },
    },
  },
  viggle: {
    summary:
      "Viggle animates characters using reference motion or a live camera feed. This page compares monthly Pro, Live and Live Max, plus annual Live Max. Multiple equally frequent prices appear under the same Pro yearly title in the App Store, so it is excluded from automated comparisons.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Viggle in-app purchases on the App Store",
    plans: {
      pro: {
        bestFor:
          "Video makers using reference motion to create character clips for a short project, with most of their time spent producing and editing clips.",
        difference:
          "Viggle Pro is the monthly offer to consider for generated clips. The app lists the Live series separately for creators focused on real-time performances.",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
      live: {
        bestFor:
          "Performers testing a virtual character over a few weeks who want it to follow their movements and expressions on camera in real time.",
        difference:
          "Live Plan is the monthly Live subscription. For longer broadcasts, compare the session limits shown for Live and Live Max in the app.",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
      "live-max": {
        bestFor:
          "Creators planning several extended character streams in a month who need to check that each session can cover rehearsals and performances.",
        difference:
          "Live Max is the higher monthly Live tier. Compare the session allowance shown in the app with your planned stream length before subscribing.",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
      "live-max-yearly": {
        bestFor:
          "Teams running a regular programme of character streams throughout the year that have tested Live Max against the length of a typical show.",
        difference:
          "Yearly Live Max is the annual billing option for the same live-performance tier. Compare the full annual renewal across App Store regions.",
        sourceUrl:
          "https://apps.apple.com/us/app/viggle-ai-meme-dance-maker/id6503272013",
      },
    },
  },
  recraft: {
    summary:
      "Recraft generates and edits raster and vector images. Its plans come in different credit sizes. Some regional App Store pages show only the first ten in-app purchases. Higher tiers or annual offers missing from a regional listing are left blank, with no default value filled in.",
    sectionTitle: "Who this plan is for",
    bestForLabel: "Best for",
    differenceLabel: "Main difference",
    availabilityLabel: "Before subscribing",
    sourceLabel: "Recraft plan guide",
    plans: {
      basic: {
        bestFor:
          "Designers making a small number of illustrations or icons who want to measure the credits used by their preferred tools over a month.",
        difference:
          "Basic 1k is the entry monthly credit tier compared here. Credit use varies by tool and model, so measure a typical illustration before choosing a tier.",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-2k": {
        bestFor:
          "Designers generating several drafts for each asset who expect to outgrow Basic and want to review their budget month by month.",
        difference:
          "Pro 2k is the intermediate monthly credit tier between Basic 1k and Pro 4k. Compare the credits needed for the same set of design tasks.",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-4k": {
        bestFor:
          "Creators generating several series of illustrations and repeatedly testing asset variants during one concentrated production month.",
        difference:
          "Pro 4k is the larger monthly credit tier in this comparison. The 4k label identifies the credit tier, so estimate your needs from the tools you use.",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "basic-yearly": {
        bestFor:
          "People making a predictable, modest number of assets each month who have confirmed that Basic is sufficient for a full year of design work.",
        difference:
          "Basic 1k Yearly renews the entry credit tier annually. Match the tier to a typical month’s production first, then compare its full annual charge.",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-2k-yearly": {
        bestFor:
          "Teams refreshing a brand’s visual assets year-round whose typical rounds of design revisions fit the intermediate credit tier.",
        difference:
          "Pro 2k Yearly bills the intermediate credit tier annually. Use recorded monthly credit consumption when comparing it with annual Pro 4k.",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
      "pro-4k-yearly": {
        bestFor:
          "Design teams producing assets at high volume throughout the year, with repeated image generation or vector edits in each production cycle.",
        difference:
          "Pro 4k Yearly is the larger credit tier on an annual term. Use both your credit consumption and the full-year charge to compare it with annual Pro 2k.",
        sourceUrl:
          "https://www.recraft.ai/pricing",
      },
    },
  },
  shadowrocket: {
    summary: shadowrocketMetadata.en.description,
    sectionTitle: "What you get with Shadowrocket",
    bestForLabel: "Who it suits",
    differenceLabel: "What the price covers",
    availabilityLabel: "Before you buy",
    sourceLabel: "View Shadowrocket on the US App Store",
    plans: {
      "shadowrocket-one-time": {
        bestFor:
          "People who want to manage connections by domain or inspect network requests on an iPhone or iPad.",
        difference:
          "This one-time purchase covers only the Shadowrocket client app. The developer charges no recurring fee for the app.",
        availabilityNote:
          `Check the Apple App Store identifier ${shadowrocketApp.identifier}, the developer name Shadow Launch Technology Limited and the checkout total.`,
        sourceUrl: shadowrocketApp.url,
      },
    },
  },
};

type AdditionalEditorialLocale = Exclude<SiteLocale, "zh" | "en">;

export const localizedEditorialContent: Record<
  AdditionalEditorialLocale,
  Record<string, ProductEditorialContent>
> = {
  "zh-tw": {
    kimi: {
      summary:
        "Kimi 是月之暗面推出的 AI 助手，涵蓋對話、文件處理、深度研究、簡報和程式設計等任務。GeoSub 在這裡比較 Apple App Store 可核驗的 Moderato、Allegretto、Allegro 與 Vivace 週期性月度訂閱；Kimi 官網與 App Store 的方案名單可能不同，因此不會把 Web 端權益直接套用到 App 內購買。",
      sectionTitle: "這個方案適合誰",
      bestForLabel: "適合",
      differenceLabel: "與其他方案的主要差異",
      availabilityLabel: "訂閱前注意",
      sourceLabel: "Kimi 官方方案",
      plans: {
        moderato: {
          bestFor:
            "已超出免費版用量，希望更穩定地處理日常對話、文件和一般研究，又不需要最高額度的個人使用者。",
          difference:
            "Kimi 官網把 Moderato 定位為生產力升級層；App Store 內購的實際權益和動態額度仍須以目前帳號顯示為準。",
          availabilityNote:
            "Kimi 官網與 App Store 可能提供不同方案。訂閱前請確認 App 內購買頁的功能、限制和續訂價格。",
          sourceUrl: "https://www.kimi.com/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "經常進行深度研究、長文件分析、簡報製作或程式設計，需要比 Moderato 更高使用量的專業使用者。",
          difference:
            "Kimi 官網把 Allegretto 定位為專業層，通常提供更高容量；App Store 內購的具體額度仍可能因帳號和渠道而異。",
          availabilityNote:
            "不要只依方案名稱推定 Web 與 App Store 權益完全一致；請以目前 App 內購買頁為準。",
          sourceUrl: "https://www.kimi.com/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "把 Kimi 當作高強度核心工作工具，並已確認需要更高模型與任務容量的個人使用者。",
          difference:
            "Kimi 官網把 Allegro 定位為高階完整方案，容量高於 Allegretto；實際 App Store 權益和動態限制仍須個別核對。",
          availabilityNote:
            "用量按實際消耗計算且可能調整。訂閱前請在目前帳號的 App 內方案頁確認功能、限制和續訂價格。",
          sourceUrl: "https://www.kimi.com/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "僅適合仍能在 App Store 訂閱頁看到 Vivace，並已確認當期權益確實符合高強度需求的使用者。",
          difference:
            "Vivace 是 GeoSub 目前 App Store 週期性月度資料中的最高價層，但 Kimi 現行公開說明沒有提供其權益對照，因此不能推定固定功能或額度。",
          availabilityNote:
            "Vivace 可能反映渠道或歷史差異；若 App 內頁面沒有清楚列出權益，不應只因價格較高就假定功能更多。",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  ja: {
    kimi: {
      summary:
        "Kimi は Moonshot AI の AI アシスタントで、対話、文書処理、ディープリサーチ、プレゼンテーション、コーディングなどに対応します。GeoSub では Apple App Store で確認できる Moderato、Allegretto、Allegro、Vivace の月額サブスクリプションを比較します。Web 版と App Store 版ではプラン構成が異なる場合があるため、Web 版の特典をアプリ内課金に自動的には適用しません。",
      sectionTitle: "このプランが向いている人",
      bestForLabel: "おすすめの利用者",
      differenceLabel: "他のプランとの主な違い",
      availabilityLabel: "登録前の確認事項",
      sourceLabel: "Kimi 公式プラン",
      plans: {
        moderato: {
          bestFor:
            "無料枠では足りず、日常の対話、文書処理、一般的な調査を安定して使いたいものの、最上位の容量までは不要な個人利用者。",
          difference:
            "Kimi の公式ヘルプでは Moderato を生産性向上向けの層と位置付けています。App Store 版の具体的な特典や動的上限は、現在のアカウント画面で確認する必要があります。",
          availabilityNote:
            "Web 版と App Store 版では提供プランが異なる場合があります。購入前にアプリ内の機能、制限、更新価格を確認してください。",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "ディープリサーチ、長文書の分析、スライド作成、コーディングを頻繁に行い、Moderato より高い使用量が必要な専門ユーザー。",
          difference:
            "公式ヘルプでは Allegretto をプロ向けの層と位置付けています。App Store 版の実際の容量は、アカウントや販売チャネルによって異なる場合があります。",
          availabilityNote:
            "プラン名だけで Web 版と App Store 版の特典が同一だと判断せず、現在のアプリ内課金画面を確認してください。",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Kimi を高頻度の中核業務ツールとして使い、より大きなモデル利用量やタスク容量が必要だと確認できている個人利用者。",
          difference:
            "公式ヘルプでは Allegro を上位の総合プランと位置付け、Allegretto より高い容量を提供しています。App Store 版の特典と動的制限は別途確認が必要です。",
          availabilityNote:
            "使用量は実際の消費に応じて計算され、変更される場合があります。購入前に現在のアプリ内プラン画面で機能、制限、更新価格を確認してください。",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "App Store の購入画面に Vivace が表示され、その時点の特典が高負荷の用途に見合うと確認できた利用者に限られます。",
          difference:
            "Vivace は GeoSub の現在の App Store 月額データで最も高価な層ですが、Kimi の現行公開ヘルプには特典比較がないため、固定機能や利用量を推測できません。",
          availabilityNote:
            "Vivace は販売チャネルまたは旧プランの違いを反映している可能性があります。アプリ内画面の説明が明確でない場合、価格だけで機能が多いと判断しないでください。",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  ko: {
    kimi: {
      summary:
        "Kimi는 Moonshot AI의 AI 어시스턴트로 대화, 문서 처리, 심층 조사, 프레젠테이션 및 코딩 작업을 지원합니다. GeoSub는 Apple App Store에서 확인 가능한 Moderato, Allegretto, Allegro, Vivace 정기 월간 구독을 비교합니다. Kimi 웹사이트와 App Store의 요금제 구성은 다를 수 있으므로 웹 요금제 혜택을 앱 내 구독에 자동으로 적용하지 않습니다.",
      sectionTitle: "이 요금제가 적합한 사용자",
      bestForLabel: "적합한 사용자",
      differenceLabel: "다른 요금제와의 주요 차이",
      availabilityLabel: "구독 전 확인",
      sourceLabel: "Kimi 공식 요금제",
      plans: {
        moderato: {
          bestFor:
            "무료 사용량을 넘어 일상 대화, 문서 작업과 일반 조사를 안정적으로 처리하고 싶지만 최고 수준의 용량은 필요하지 않은 개인 사용자.",
          difference:
            "Kimi 공식 도움말은 Moderato를 생산성 향상 단계로 설명합니다. App Store 구독의 실제 혜택과 동적 한도는 현재 계정 화면에서 확인해야 합니다.",
          availabilityNote:
            "웹과 App Store에서 제공하는 요금제가 다를 수 있습니다. 구독 전에 앱 내 구매 화면의 기능, 제한 및 갱신 가격을 확인하세요.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "심층 조사, 긴 문서 분석, 프레젠테이션 제작 또는 코딩을 자주 수행하며 Moderato보다 높은 사용량이 필요한 전문 사용자.",
          difference:
            "공식 도움말은 Allegretto를 전문 사용 단계로 설명합니다. App Store에서 제공되는 실제 용량은 계정과 판매 채널에 따라 달라질 수 있습니다.",
          availabilityNote:
            "요금제 이름만으로 웹과 App Store 혜택이 같다고 판단하지 말고 현재 앱 내 구매 화면을 확인하세요.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Kimi를 고강도 핵심 업무 도구로 사용하며 더 높은 모델 및 작업 용량이 필요하다고 확인한 개인 사용자.",
          difference:
            "공식 도움말은 Allegro를 Allegretto보다 용량이 높은 상위 종합 요금제로 설명합니다. App Store 혜택과 동적 제한은 별도로 확인해야 합니다.",
          availabilityNote:
            "사용량은 실제 소비에 따라 계산되며 변경될 수 있습니다. 구독 전 현재 계정의 앱 내 요금제 화면에서 기능, 제한 및 갱신 가격을 확인하세요.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "App Store 구독 화면에 Vivace가 계속 표시되고 현재 혜택이 실제 고강도 사용 목적에 적합하다고 확인한 사용자에게만 해당합니다.",
          difference:
            "Vivace는 GeoSub의 현재 App Store 정기 월간 데이터에서 가장 비싼 단계이지만 Kimi의 현재 공개 도움말에는 혜택 비교가 없어 고정 기능이나 사용량을 추정할 수 없습니다.",
          availabilityNote:
            "Vivace는 판매 채널 또는 이전 요금제의 차이를 반영할 수 있습니다. 앱 내 설명이 명확하지 않다면 가격이 높다는 이유만으로 기능이 더 많다고 판단하지 마세요.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  es: {
    kimi: {
      summary:
        "Kimi es el asistente de IA de Moonshot AI para conversación, documentos, investigación profunda, presentaciones y programación. GeoSub compara las suscripciones mensuales recurrentes Moderato, Allegretto, Allegro y Vivace verificables en Apple App Store. La oferta de Kimi en la web y en App Store puede variar, por lo que las ventajas de los planes web no se asignan automáticamente a las compras dentro de la aplicación.",
      sectionTitle: "Para quién es este plan",
      bestForLabel: "Recomendado para",
      differenceLabel: "Diferencia principal frente a otros planes",
      availabilityLabel: "Antes de suscribirte",
      sourceLabel: "Planes oficiales de Kimi",
      plans: {
        moderato: {
          bestFor:
            "Personas que han superado el nivel gratuito y necesitan una capacidad más estable para conversaciones, documentos e investigación habitual, sin requerir el nivel más alto.",
          difference:
            "La ayuda oficial de Kimi presenta Moderato como una mejora de productividad. Las ventajas y los límites dinámicos de la compra en App Store deben confirmarse en la cuenta actual.",
          availabilityNote:
            "Los planes disponibles en la web y en App Store pueden ser distintos. Comprueba las funciones, los límites y el precio de renovación dentro de la aplicación antes de suscribirte.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "Usuarios profesionales que realizan con frecuencia investigación profunda, análisis de documentos largos, presentaciones o programación y necesitan más capacidad que Moderato.",
          difference:
            "La ayuda oficial sitúa Allegretto como el nivel profesional, normalmente con más capacidad. La asignación concreta de App Store puede variar según la cuenta y el canal.",
          availabilityNote:
            "No supongas que las ventajas de la web y App Store son idénticas solo por compartir nombre; revisa la pantalla de compra actual dentro de la aplicación.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Personas que usan Kimi como herramienta central de trabajo intensivo y han confirmado que necesitan una mayor capacidad de modelos y tareas.",
          difference:
            "La ayuda oficial presenta Allegro como el nivel premium más completo y con más capacidad que Allegretto. Las ventajas y límites dinámicos de App Store requieren una comprobación independiente.",
          availabilityNote:
            "El consumo se mide según el uso real y puede cambiar. Confirma funciones, límites y precio de renovación en la pantalla actual del plan dentro de la aplicación.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "Solo para quienes todavía ven Vivace en la pantalla de suscripción de App Store y han confirmado que sus ventajas actuales justifican un uso intensivo.",
          difference:
            "Vivace es el nivel mensual recurrente más caro del conjunto actual de App Store de GeoSub, pero la ayuda pública vigente de Kimi no compara sus ventajas, por lo que no se pueden inferir funciones ni cuotas fijas.",
          availabilityNote:
            "Vivace puede reflejar una diferencia de canal o un plan anterior. Si la ficha dentro de la aplicación no es clara, un precio mayor no demuestra por sí solo que incluya más funciones.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  tr: {
    kimi: {
      summary:
        "Kimi, Moonshot AI tarafından sunulan; sohbet, belge işleme, derin araştırma, sunum ve kodlama görevlerini destekleyen bir yapay zekâ asistanıdır. GeoSub, Apple App Store'da doğrulanabilen yinelenen aylık Moderato, Allegretto, Allegro ve Vivace aboneliklerini karşılaştırır. Kimi'nin web ve App Store paketleri farklı olabileceğinden web paketlerinin avantajları uygulama içi satın alımlara otomatik olarak aktarılmaz.",
      sectionTitle: "Bu paket kimler için uygun",
      bestForLabel: "Uygun olduğu kullanıcılar",
      differenceLabel: "Diğer paketlerden temel farkı",
      availabilityLabel: "Abone olmadan önce",
      sourceLabel: "Kimi resmi paketleri",
      plans: {
        moderato: {
          bestFor:
            "Ücretsiz kullanım sınırını aşan; günlük sohbet, belge ve olağan araştırma işleri için daha istikrarlı kapasite isteyen ancak en yüksek seviyeye ihtiyaç duymayan bireysel kullanıcılar.",
          difference:
            "Kimi'nin resmi yardım sayfası Moderato'yu bir üretkenlik yükseltmesi olarak konumlandırır. App Store avantajları ve dinamik sınırlar mevcut hesap ekranından doğrulanmalıdır.",
          availabilityNote:
            "Web ve App Store'da sunulan paketler farklı olabilir. Abone olmadan önce uygulama içindeki özellikleri, sınırları ve yenileme fiyatını kontrol edin.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "Sık sık derin araştırma, uzun belge analizi, sunum veya kodlama yapan ve Moderato'dan daha yüksek kullanıma ihtiyaç duyan profesyonel kullanıcılar.",
          difference:
            "Resmi yardım sayfası Allegretto'yu profesyonel seviye olarak tanımlar ve genellikle daha yüksek kapasite sunar. App Store'daki kesin sınırlar hesaba ve kanala göre değişebilir.",
          availabilityNote:
            "Yalnızca paket adına bakarak web ve App Store avantajlarının aynı olduğunu varsaymayın; güncel uygulama içi satın alma ekranını kontrol edin.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Kimi'yi yoğun iş akışlarının merkezinde kullanan ve daha yüksek model ile görev kapasitesine ihtiyaç duyduğunu doğrulamış bireysel kullanıcılar.",
          difference:
            "Resmi yardım sayfası Allegro'yu Allegretto'dan daha yüksek kapasiteli kapsamlı üst seviye paket olarak konumlandırır. App Store avantajları ve dinamik sınırlar ayrıca doğrulanmalıdır.",
          availabilityNote:
            "Kullanım gerçek tüketime göre ölçülür ve değişebilir. Abone olmadan önce mevcut uygulama içi paket ekranında özellikleri, sınırları ve yenileme fiyatını doğrulayın.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "Yalnızca App Store abonelik ekranında Vivace'ı hâlâ gören ve mevcut avantajlarının yoğun kullanım ihtiyacını karşıladığını doğrulayan kullanıcılar.",
          difference:
            "Vivace, GeoSub'ın mevcut App Store yinelenen aylık veri setindeki en pahalı seviyedir; ancak Kimi'nin güncel açık yardım sayfası avantaj karşılaştırması sunmadığından sabit özellik veya kota çıkarılamaz.",
          availabilityNote:
            "Vivace kanal veya eski paket farkını yansıtabilir. Uygulama içi açıklama net değilse daha yüksek fiyat tek başına daha fazla özellik kanıtı değildir.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  ar: {
    kimi: {
      summary:
        "Kimi هو مساعد ذكاء اصطناعي من Moonshot AI للمحادثة ومعالجة المستندات والبحث المتعمق والعروض التقديمية والبرمجة. تقارن GeoSub اشتراكات Moderato، Allegretto، Allegro وVivace الشهرية المتكررة التي يمكن التحقق منها في Apple App Store. قد تختلف باقات Kimi على الويب عن باقات App Store، لذلك لا تُنسب مزايا باقات الويب تلقائياً إلى عمليات الشراء داخل التطبيق.",
      sectionTitle: "لمن تناسب هذه الباقة",
      bestForLabel: "الأنسب لـ",
      differenceLabel: "الفرق الرئيسي عن الباقات الأخرى",
      availabilityLabel: "قبل الاشتراك",
      sourceLabel: "باقات Kimi الرسمية",
      plans: {
        moderato: {
          bestFor:
            "المستخدمون الأفراد الذين تجاوزوا المستوى المجاني ويحتاجون إلى سعة أكثر استقراراً للمحادثات اليومية والمستندات والبحث المعتاد من دون الحاجة إلى أعلى مستوى.",
          difference:
            "يصف مركز مساعدة Kimi الرسمي Moderato بأنه ترقية للإنتاجية. يجب التحقق من المزايا والحدود المتغيرة لاشتراك App Store في شاشة الحساب الحالية.",
          availabilityNote:
            "قد تختلف الباقات المتاحة على الويب وفي App Store. تحقّق من الميزات والحدود وسعر التجديد داخل التطبيق قبل الاشتراك.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "المستخدمون المحترفون الذين يجرون أبحاثاً متعمقة أو يحللون مستندات طويلة أو ينشئون عروضاً أو يبرمجون بانتظام ويحتاجون إلى سعة أعلى من Moderato.",
          difference:
            "يضع الدليل الرسمي Allegretto في المستوى المهني بسعة أعلى عادةً. وقد تختلف السعة الفعلية في App Store باختلاف الحساب وقناة البيع.",
          availabilityNote:
            "لا تفترض تطابق مزايا الويب وApp Store اعتماداً على اسم الباقة فقط؛ راجع شاشة الشراء الحالية داخل التطبيق.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "الأفراد الذين يستخدمون Kimi أداة أساسية للعمل المكثف وتأكدوا من حاجتهم إلى سعة أكبر للنماذج والمهام.",
          difference:
            "يصف الدليل الرسمي Allegro بأنه المستوى المتكامل الأعلى وبسعة أكبر من Allegretto. ويجب التحقق بصورة مستقلة من مزايا App Store وحدوده المتغيرة.",
          availabilityNote:
            "يُقاس الاستخدام بحسب الاستهلاك الفعلي وقد يتغير. تحقّق من الميزات والحدود وسعر التجديد في شاشة الباقة الحالية داخل التطبيق قبل الاشتراك.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "فقط لمن ما زال يرى Vivace في شاشة اشتراك App Store وتحقق من أن مزاياه الحالية تبرر استخدامه المكثف المطلوب.",
          difference:
            "Vivace هو أعلى مستوى سعراً ضمن بيانات GeoSub الحالية للاشتراكات الشهرية المتكررة في App Store، لكن مركز مساعدة Kimi العام الحالي لا يقدم مقارنة لمزاياه، لذلك لا يمكن استنتاج ميزات أو حصص ثابتة.",
          availabilityNote:
            "قد يعكس Vivace اختلافاً في قناة البيع أو باقة قديمة. إذا لم تكن التفاصيل داخل التطبيق واضحة، فالسعر الأعلى وحده لا يثبت وجود مزايا إضافية.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  fr: {
    kimi: {
      summary:
        "Kimi est l'assistant IA de Moonshot AI pour la conversation, le traitement de documents, la recherche approfondie, les présentations et le développement. GeoSub compare les abonnements mensuels récurrents Moderato, Allegretto, Allegro et Vivace vérifiables dans l'Apple App Store. Les offres web et App Store de Kimi peuvent différer ; les avantages des offres web ne sont donc pas attribués automatiquement aux achats intégrés.",
      sectionTitle: "À qui s'adresse cette offre",
      bestForLabel: "Recommandé pour",
      differenceLabel: "Principale différence avec les autres offres",
      availabilityLabel: "Avant de s'abonner",
      sourceLabel: "Offres officielles Kimi",
      plans: {
        moderato: {
          bestFor:
            "Les personnes qui dépassent le niveau gratuit et souhaitent une capacité plus stable pour les conversations, les documents et la recherche courante, sans avoir besoin du niveau le plus élevé.",
          difference:
            "L'aide officielle de Kimi présente Moderato comme une amélioration de productivité. Les avantages et limites dynamiques de l'achat App Store doivent être vérifiés dans le compte actuel.",
          availabilityNote:
            "Les offres disponibles sur le web et dans l'App Store peuvent différer. Vérifiez les fonctions, les limites et le prix de renouvellement dans l'application avant de vous abonner.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "Les professionnels qui effectuent fréquemment des recherches approfondies, analysent de longs documents, créent des présentations ou programment et ont besoin de plus de capacité que Moderato.",
          difference:
            "L'aide officielle place Allegretto au niveau professionnel, généralement avec une capacité supérieure. L'allocation App Store exacte peut varier selon le compte et le canal.",
          availabilityNote:
            "Ne supposez pas que les avantages du web et de l'App Store sont identiques sur la seule base du nom ; consultez l'écran d'achat intégré actuel.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Les personnes qui utilisent Kimi comme outil central pour des tâches intensives et ont confirmé leur besoin d'une capacité supérieure pour les modèles et les tâches.",
          difference:
            "L'aide officielle présente Allegro comme l'offre premium complète, avec une capacité supérieure à Allegretto. Les avantages et limites dynamiques de l'App Store doivent être vérifiés séparément.",
          availabilityNote:
            "L'utilisation est mesurée selon la consommation réelle et peut évoluer. Vérifiez les fonctions, les limites et le prix de renouvellement dans l'écran actuel de l'offre intégrée.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "Uniquement les personnes qui voient encore Vivace dans l'écran d'abonnement App Store et ont confirmé que ses avantages actuels justifient leur usage intensif.",
          difference:
            "Vivace est le niveau mensuel récurrent le plus cher dans les données App Store actuelles de GeoSub, mais l'aide publique actuelle de Kimi ne compare pas ses avantages ; aucune fonction ni aucun quota fixe ne peut donc être déduit.",
          availabilityNote:
            "Vivace peut refléter une différence de canal ou une ancienne offre. Si la fiche intégrée manque de clarté, un prix supérieur ne prouve pas à lui seul l'existence d'avantages supplémentaires.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  it: {
    kimi: {
      summary:
        "Kimi è l'assistente IA di Moonshot AI per conversazioni, documenti, ricerca approfondita, presentazioni e programmazione. GeoSub confronta gli abbonamenti mensili ricorrenti Moderato, Allegretto, Allegro e Vivace verificabili nell'Apple App Store. Le offerte Kimi sul web e nell'App Store possono differire, quindi i vantaggi dei piani web non vengono attribuiti automaticamente agli acquisti in-app.",
      sectionTitle: "A chi è adatto questo piano",
      bestForLabel: "Ideale per",
      differenceLabel: "Differenza principale rispetto agli altri piani",
      availabilityLabel: "Prima dell'abbonamento",
      sourceLabel: "Piani ufficiali Kimi",
      plans: {
        moderato: {
          bestFor:
            "Chi ha superato il livello gratuito e desidera una capacità più stabile per conversazioni, documenti e ricerche ordinarie senza aver bisogno del livello più alto.",
          difference:
            "La guida ufficiale di Kimi presenta Moderato come un miglioramento della produttività. I vantaggi e i limiti dinamici dell'acquisto App Store devono essere verificati nell'account attuale.",
          availabilityNote:
            "I piani disponibili sul web e nell'App Store possono essere diversi. Prima di abbonarti, controlla funzioni, limiti e prezzo di rinnovo all'interno dell'app.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "Professionisti che svolgono spesso ricerche approfondite, analizzano documenti lunghi, creano presentazioni o programmano e necessitano di più capacità rispetto a Moderato.",
          difference:
            "La guida ufficiale colloca Allegretto nel livello professionale, in genere con capacità maggiore. La disponibilità effettiva nell'App Store può variare in base all'account e al canale.",
          availabilityNote:
            "Non presumere che i vantaggi web e App Store coincidano solo perché il nome del piano è uguale; verifica la schermata di acquisto in-app attuale.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Chi usa Kimi come strumento centrale per attività intensive e ha confermato la necessità di una capacità maggiore per modelli e attività.",
          difference:
            "La guida ufficiale presenta Allegro come il livello premium completo, con capacità superiore ad Allegretto. I vantaggi e i limiti dinamici dell'App Store richiedono una verifica separata.",
          availabilityNote:
            "L'utilizzo è misurato in base al consumo effettivo e può cambiare. Controlla funzioni, limiti e prezzo di rinnovo nella schermata del piano in-app prima dell'abbonamento.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "Solo per chi vede ancora Vivace nella schermata di abbonamento dell'App Store e ha verificato che i vantaggi attuali giustifichino l'uso intensivo richiesto.",
          difference:
            "Vivace è il livello mensile ricorrente più costoso nei dati App Store attuali di GeoSub, ma la guida pubblica attuale di Kimi non confronta i suoi vantaggi; non è quindi possibile dedurre funzioni o quote fisse.",
          availabilityNote:
            "Vivace può riflettere una differenza di canale o un piano precedente. Se la schermata in-app non è chiara, il prezzo più alto non dimostra da solo la presenza di vantaggi aggiuntivi.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  de: {
    kimi: {
      summary:
        "Kimi ist der KI-Assistent von Moonshot AI für Gespräche, Dokumente, vertiefte Recherche, Präsentationen und Programmierung. GeoSub vergleicht die wiederkehrenden monatlichen Abonnements Moderato, Allegretto, Allegro und Vivace, die im Apple App Store überprüfbar sind. Das Web- und App-Store-Angebot von Kimi kann abweichen; Vorteile der Web-Tarife werden daher nicht automatisch In-App-Käufen zugeordnet.",
      sectionTitle: "Für wen dieser Tarif geeignet ist",
      bestForLabel: "Geeignet für",
      differenceLabel: "Wichtigster Unterschied zu anderen Tarifen",
      availabilityLabel: "Vor dem Abonnieren",
      sourceLabel: "Kimi-Mitgliedschaft",
      plans: {
        moderato: {
          bestFor:
            "Personen, denen der kostenlose Umfang nicht mehr genügt und die stabilere Kapazität für tägliche Gespräche, Dokumente und allgemeine Recherche benötigen, aber keinen Höchsttarif brauchen.",
          difference:
            "Die offizielle Kimi-Hilfe beschreibt Moderato als Produktivitäts-Upgrade. Leistungen und dynamische Grenzen des App-Store-Kaufs müssen im aktuellen Konto geprüft werden.",
          availabilityNote:
            "Die verfügbaren Web- und App-Store-Tarife können sich unterscheiden. Prüfen Sie vor dem Abonnement Funktionen, Grenzen und Verlängerungspreis in der App.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "Professionelle Nutzer, die häufig vertieft recherchieren, lange Dokumente analysieren, Präsentationen erstellen oder programmieren und mehr Kapazität als bei Moderato benötigen.",
          difference:
            "Die offizielle Hilfe positioniert Allegretto als professionellen Tarif mit in der Regel höherer Kapazität. Die genaue App-Store-Zuteilung kann je nach Konto und Kanal variieren.",
          availabilityNote:
            "Gehen Sie nicht allein aufgrund des Namens von identischen Web- und App-Store-Leistungen aus; prüfen Sie die aktuelle In-App-Kaufansicht.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Personen, die Kimi intensiv als zentrales Arbeitswerkzeug einsetzen und bestätigt haben, dass sie höhere Modell- und Aufgabenkapazität benötigen.",
          difference:
            "Die offizielle Hilfe beschreibt Allegro als umfassenden Premium-Tarif mit höherer Kapazität als Allegretto. App-Store-Leistungen und dynamische Grenzen müssen separat geprüft werden.",
          availabilityNote:
            "Die Nutzung wird nach tatsächlichem Verbrauch gemessen und kann sich ändern. Prüfen Sie Funktionen, Grenzen und Verlängerungspreis vor dem Abonnement im aktuellen In-App-Tarifbildschirm.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "Nur für Personen, denen Vivace noch im App-Store-Abonnementbildschirm angezeigt wird und die geprüft haben, dass die aktuellen Leistungen ihren intensiven Einsatz rechtfertigen.",
          difference:
            "Vivace ist der teuerste wiederkehrende Monatstarif im aktuellen App-Store-Datensatz von GeoSub. Die derzeitige öffentliche Kimi-Hilfe vergleicht seine Leistungen jedoch nicht, sodass keine festen Funktionen oder Kontingente abgeleitet werden können.",
          availabilityNote:
            "Vivace kann einen Kanal- oder Altvertragsunterschied widerspiegeln. Sind die In-App-Angaben unklar, beweist ein höherer Preis allein keine zusätzlichen Leistungen.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
  pt: {
    kimi: {
      summary:
        "Kimi é o assistente de IA da Moonshot AI para conversação, documentos, pesquisa aprofundada, apresentações e programação. A GeoSub compara as subscrições mensais recorrentes Moderato, Allegretto, Allegro e Vivace verificáveis na Apple App Store. As ofertas web e App Store da Kimi podem ser diferentes, pelo que os benefícios dos planos web não são atribuídos automaticamente às compras na aplicação.",
      sectionTitle: "A quem se destina este plano",
      bestForLabel: "Indicado para",
      differenceLabel: "Principal diferença face aos outros planos",
      availabilityLabel: "Antes de subscrever",
      sourceLabel: "Planos oficiais Kimi",
      plans: {
        moderato: {
          bestFor:
            "Pessoas que ultrapassaram o nível gratuito e precisam de capacidade mais estável para conversas, documentos e pesquisa corrente, sem necessitarem do nível mais elevado.",
          difference:
            "A ajuda oficial da Kimi apresenta o Moderato como uma melhoria de produtividade. Os benefícios e limites dinâmicos da compra na App Store devem ser confirmados na conta atual.",
          availabilityNote:
            "Os planos disponíveis na web e na App Store podem ser diferentes. Confirme as funcionalidades, os limites e o preço de renovação dentro da aplicação antes de subscrever.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegretto: {
          bestFor:
            "Profissionais que fazem frequentemente pesquisa aprofundada, analisam documentos longos, criam apresentações ou programam e precisam de mais capacidade do que o Moderato.",
          difference:
            "A ajuda oficial posiciona o Allegretto como nível profissional, geralmente com maior capacidade. A disponibilidade concreta na App Store pode variar conforme a conta e o canal.",
          availabilityNote:
            "Não pressuponha que os benefícios web e App Store são iguais apenas pelo nome do plano; consulte o ecrã atual de compra na aplicação.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        allegro: {
          bestFor:
            "Pessoas que utilizam o Kimi como ferramenta central em trabalho intensivo e confirmaram que precisam de maior capacidade para modelos e tarefas.",
          difference:
            "A ajuda oficial apresenta o Allegro como o nível premium completo, com capacidade superior ao Allegretto. Os benefícios e limites dinâmicos da App Store exigem confirmação separada.",
          availabilityNote:
            "A utilização é medida pelo consumo real e pode mudar. Confirme as funcionalidades, os limites e o preço de renovação no ecrã atual do plano dentro da aplicação.",
          sourceUrl: "https://www.kimi.com/en/help/membership/membership-pricing",
        },
        vivace: {
          bestFor:
            "Apenas para quem ainda vê o Vivace no ecrã de subscrição da App Store e confirmou que os benefícios atuais justificam a utilização intensiva pretendida.",
          difference:
            "O Vivace é o nível mensal recorrente mais caro nos dados atuais da App Store da GeoSub, mas a ajuda pública atual da Kimi não compara os seus benefícios; por isso, não é possível inferir funcionalidades ou quotas fixas.",
          availabilityNote:
            "O Vivace pode refletir uma diferença de canal ou um plano antigo. Se a descrição na aplicação não for clara, um preço superior não prova, por si só, a existência de benefícios adicionais.",
          sourceUrl:
            "https://apps.apple.com/us/app/kimi-kimi-k3-is-live/id6474233312",
        },
      },
    },
  },
};

export const expandedEditorialContent = { zh, en };
