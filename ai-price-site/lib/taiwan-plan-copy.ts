import { taiwanPlanPaths } from "./seo-indexing-policy.ts";
import type { PricingFaq } from "./pricing-seo.ts";

type ReviewedCopy = {
  reviewed: true;
  name: string;
  focus: string;
  summary: string;
  bestFor: string;
  difference: string;
  availabilityNote: string;
  sourceUrl: string;
  questions: [string, string][];
};

const reviews: Record<string, ReviewedCopy> = {
  "chatgpt/go": {
    reviewed: true, name: "ChatGPT Go", focus: "網頁版新台幣計費",
    summary: "網頁版支援新台幣，想增加對話與檔案上傳用量時，可先比較兩個通路的月費。",
    bestFor: "用免費版整理課堂筆記或上傳文件時，常在工作完成前用完額度的人。",
    difference: "先看日常用量是否足夠。若常做深入研究或需要進階推理，再比較 Plus。",
    availabilityNote: "台灣網頁版支援新台幣。從 iPhone 訂閱時，由 Apple 管理扣款與續訂。",
    sourceUrl: "https://help.openai.com/zh-hant/articles/11989085-what-is-chatgpt-go",
    questions: [
      ["Go 和 Plus 該怎麼選？", "偶爾上傳文件、整理筆記可先看 Go。需要經常分析多份資料或深入研究時，再核對 Plus 的工具與用量限制。"],
      ["網頁版也能用新台幣付款嗎？", "台灣支援新台幣計費。請比較網頁結帳畫面與 Apple 訂閱確認畫面的月費，兩個通路的價格可能不同。"],
    ],
  },
  "chatgpt/plus": {
    reviewed: true, name: "ChatGPT Plus", focus: "月繳與網頁版新台幣計費",
    summary: "Plus 採月繳，網頁版也支援新台幣，請先確認原訂閱的續訂通路。",
    bestFor: "常用進階推理、分析檔案或整理研究資料，需要比 Go 更高使用額度的人。",
    difference: "Plus 的訂閱費涵蓋 ChatGPT 內的功能。開發者使用 API 另行計費。",
    availabilityNote: "切換通路前，先查原訂閱到期日，避免 Apple 和網頁版重複扣款。",
    sourceUrl: "https://help.openai.com/zh-hant/articles/6950777-what-is-chatgpt-plus",
    questions: [
      ["商店裡較高的同名金額是 Plus 年費嗎？", "Plus 採月繳。只看品項名稱或金額無法判斷期間，請確認訂閱畫面列出的續訂日期。"],
      ["網頁版用新台幣付款，會和 iPhone 扣一樣多嗎？", "台灣網頁版支援新台幣，但通路各自定價。請比較相同帳期的結帳總額，並確認原訂閱是否仍在續扣。"],
    ],
  },
  "claude/pro": {
    reviewed: true, name: "Claude Pro", focus: "月繳與年繳月均價",
    summary: "年繳總額除以 12 才是月均價，請和逐月扣款的月費分開比較。",
    bestFor: "固定用 Claude 摘要長文件、撰寫報告，想評估持續訂閱成本的人。",
    difference: "月繳適合短期專案。年繳須先支付全年總額，折算的平均月費只用來比較成本。",
    availabilityNote: "請確認 Apple 訂閱或官網帳單的幣別、扣款期間及下次續訂日。",
    sourceUrl: "https://support.claude.com/zh-TW/articles/8325606",
    questions: [
      ["Claude Pro 年繳會每月扣款嗎？", "年繳一次收取全年費用。將年繳總額除以 12 才是平均每月成本，月繳則按月扣款。"],
      ["只用幾個月也值得年繳嗎？", "把實際預計使用的月數乘以月繳價格，再和同一通路的全年總額比較。記得一併核對續訂條件。"],
    ],
  },
  "gemini/pro": {
    reviewed: true, name: "Google AI Pro（Gemini）", focus: "5 TB 與 10 TB 差異",
    summary: "本頁比較 5 TB 方案，10 TB 的月費另計。",
    bestFor: "平常用 Gemini 整理資料，也需要替相片、郵件和雲端檔案擴充空間的人。",
    difference: "5 TB 和 10 TB 是不同容量。比價時請同時核對 Google AI 方案名稱、容量與計費週期。",
    availabilityNote: "台灣 App Store 與 Google One 網站可選的容量或優惠可能不同，以各自結帳畫面為準。",
    sourceUrl: "https://gemini.google/tw/subscriptions/?hl=zh-TW",
    questions: [
      ["訂閱 Gemini 時為什麼會看到 Google AI Pro？", "Gemini 是使用服務的入口，Google AI Pro 是訂閱方案名稱。請在 Google 帳戶確認方案與容量。"],
      ["5 TB 的月費也適用於 10 TB 嗎？", "兩者分開比價。若原本已訂閱 Google One，請先核對目前容量，再查看升級後的續訂總額。"],
    ],
  },
  "perplexity/pro": {
    reviewed: true, name: "Perplexity Pro", focus: "年繳總額與月均價",
    summary: "比較 Pro 的研究工具和訂閱成本時，先分清網站顯示的年繳月均價與實際月費。",
    bestFor: "經常查找文獻、比對引文或整理多個消息來源的人。",
    difference: "Pro 適合固定查資料的需求。若研究工作常碰到用量上限，再評估 Max 的額外額度。",
    availabilityNote: "官網與 Apple 分開管理訂閱。年繳優惠要以結帳時的全年應付金額為準。",
    sourceUrl: "https://www.perplexity.ai/help-center/en/articles/10353002-billing-faq-for-pro-plan-subscribers",
    questions: [
      ["官網的每月價格為什麼看起來較低？", "先確認是否選到年繳。全年總額除以 12 是月均價，與 App Store 逐月扣款的金額要分開看。"],
      ["台灣網頁版一定用新台幣結帳嗎？", "請以帳戶結帳時可選的幣別為準。Apple 內購的計價幣別無法用來判斷官網帳單。"],
    ],
  },
  "perplexity/max": {
    reviewed: true, name: "Perplexity Max", focus: "Pro 升級 Max 的計費週期",
    summary: "從 Pro 升級 Max 採月繳，官網新訂 Max 才能選年繳。",
    bestFor: "每天進行大量資料分析、頻繁使用進階研究工具，且 Pro 額度已不足的人。",
    difference: "從 Pro 直接升級 Max 採月繳。若想選年繳，先查官網新訂 Max 的適用條件。",
    availabilityNote: "原訂閱若由 Apple 管理，請先確認到期日、續訂狀態及可用的升級選項。",
    sourceUrl: "https://www.perplexity.ai/help-center/en/articles/11680686-perplexity-max",
    questions: [
      ["Pro 年繳升級 Max，會沿用年繳嗎？", "從 Pro 直接升級 Max 採月繳。請在確認升級前查看本期應付差額和下次扣款日。"],
      ["在哪裡能選 Max 年繳？", "官網新訂 Max 時可查看年繳選項。App Store 的月繳品項無法證明年繳也能在同一通路申辦。"],
    ],
  },
};

export function getTaiwanReview(path: string) {
  if (!taiwanPlanPaths.includes(path)) return null;
  const copy = reviews[path.split("/").slice(3).join("/")];
  if (!copy?.reviewed || ![copy.name, copy.focus, copy.summary, copy.bestFor, copy.difference,
    copy.availabilityNote, copy.sourceUrl].every(value => value?.trim()) ||
    !copy.sourceUrl.startsWith("https://") || copy.questions.length < 2 ||
    !copy.questions.every(([q, a]) => q.trim() && a.trim())) return null;
  const plan = { bestFor: copy.bestFor, difference: copy.difference,
    availabilityNote: copy.availabilityNote, sourceUrl: copy.sourceUrl };
  return {
    copy,
    editorial: {
      summary: copy.summary, sectionTitle: "訂閱前先確認", bestForLabel: "適合誰",
      differenceLabel: "方案差異", availabilityLabel: "訂閱須知", sourceLabel: "官方說明",
      plans: { [path.split("/")[4]]: plan }, plan,
    },
  };
}

export function taiwanPlanCopy(path: string, amount: number | undefined, count: number, lowest?: string) {
  const review = getTaiwanReview(path);
  if (!review) return null;
  const { copy, editorial } = review;
  const price = amount ? `NT$${amount.toLocaleString("zh-TW", { maximumFractionDigits: 2 })}` : null;
  const fee = price ? `台灣 App Store 月費 ${price}` : "台灣 App Store 月費待確認";
  const scope = lowest ? `${count} 個地區比價，${lowest}最低` : count ? `比較 ${count} 個地區，最低價待確認` : "跨國比價資料待確認";
  const faqs: PricingFaq[] = [
    { q: `${copy.name} 在台灣每月多少錢？`,
      a: price ? `${fee}。這是逐月訂閱的標價，實際扣款請核對 Apple 收據。`
        : "目前缺少有效的台灣 App Store 月繳標價。請查看訂閱確認畫面，其他地區的換算金額僅供比較。" },
    ...copy.questions.map(([q, a]) => ({ q, a })),
  ];
  return { editorial, faqs, title: `${copy.name} ${fee}｜${scope}｜${copy.focus}`,
    description: `${copy.name} ${fee}。${scope}。${copy.summary}` };
}
