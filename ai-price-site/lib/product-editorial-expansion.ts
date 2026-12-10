import type { ProductEditorialContent } from "./product-editorial-content";
import type { SiteLocale } from "./site-locale";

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
