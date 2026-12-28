import { colors } from "../design/design-tokens.json";
import { dark } from "../design/public-theme-compatibility.json";
import { formatUsd } from "../lib/public-pricing-model";
import { localFlag } from "../lib/local-flag";
import type { PriceCard } from "./share-price-card";

export type CardTheme = "light" | "dark";

async function image(path: string) {
  if (new URL(path, location.href).origin !== location.origin) throw new Error("Expected local artwork");
  const img = new Image();
  // Match the same-origin page image so preloading a card cannot evict its decoded flag.
  if (!path.startsWith("/flags/")) img.crossOrigin = "anonymous";
  img.fetchPriority = "low";
  img.src = path;
  await img.decode();
  return img;
}

const width = 1080, height = 1350, margin = 58, inner = width - margin * 2;
export const priceCardExportWidth = width * 2;

async function loadProductIcon(slug: string) {
  // Keep the brand registry out of the initial page bundle.
  const { getApprovedLocalBrandAsset } = await import("../lib/product-brand-assets");
  const asset = getApprovedLocalBrandAsset(slug);
  return asset ? { image: await image(asset.path), mode: asset.displayMode } : null;
}

export async function loadCardArtwork(card: PriceCard, slug: string, theme: CardTheme) {
  const [logo, icon, flags] = await Promise.all([
    image(`/brand/geosub-lockup-${theme}.svg`),
    loadProductIcon(slug),
    Promise.all(card.points.map(r => {
      const path = localFlag(r.code);
      return path ? image(path).catch(() => null) : null;
    })),
  ]);
  return { logo, icon, flags };
}

export type CardArtwork = Awaited<ReturnType<typeof loadCardArtwork>>;

// Use the same layout at screen density for previews and 2x for PNG downloads.
export function drawPriceCard(canvas: HTMLCanvasElement, card: PriceCard, theme: CardTheme, artwork?: CardArtwork, pixelWidth = priceCardExportWidth) {
  const { rows, us, points, locale } = card;
  const scale = Math.min(pixelWidth, priceCardExportWidth) / width;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Price card canvas unavailable");
  const ctx = context;
  ctx.scale(scale, scale);
  const ink = theme === "dark" ? dark : colors;
  const muted = theme === "dark" ? dark["text-muted"] : colors.textMuted;
  const secondary = theme === "dark" ? dark["text-secondary"] : colors.textSecondary;
  const rtl = locale === "ar";
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink.page;
  ctx.fillRect(0, 0, width, height);

  // Logical coordinates stay fixed regardless of the CSS size of the preview.
  function fit(value: string, size: number, space: number, weight: number) {
    const font = (px: number) => `${weight} ${px}px Arial, "PingFang SC", system-ui, sans-serif`;
    ctx.font = font(size);
    ctx.font = font(Math.min(size, size * space / Math.max(1, ctx.measureText(value).width)));
    return ctx.measureText(value).width;
  }

  function line(value: string, y: number, size: number, color: string, weight = 500, x = margin, space = inner) {
    const length = fit(value, size, space, weight);
    ctx.textAlign = "start";
    ctx.fillStyle = color;
    ctx.fillText(value, rtl ? x + space : x, y);
    return length;
  }

  function rounded(x: number, y: number, w: number, h: number, radius: number) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
  }

  if (artwork) ctx.drawImage(artwork.logo, margin - 8, 35, 306, 306 * 64 / 230);
  line(card.brand, 79, 32, secondary, 500, margin + 320, inner - 320);
  const side = 116;
  const iconX = rtl ? width - margin - side : margin;
  rounded(iconX, 161, side, side, side * 0.22);
  ctx.save();
  ctx.clip();
  if (artwork?.icon) {
    const icon = artwork.icon.image;
    const ratio = (artwork.icon.mode === "app-icon" ? Math.max : Math.min)(side / icon.naturalWidth, side / icon.naturalHeight);
    const w = icon.naturalWidth * ratio, h = icon.naturalHeight * ratio;
    ctx.drawImage(icon, iconX + (side - w) / 2, 161 + (side - h) / 2, w, h);
  } else if (artwork) {
    ctx.fillStyle = ink.subtle;
    ctx.fillRect(iconX, 161, side, side);
    ctx.textAlign = "center";
    ctx.fillStyle = ink.text;
    ctx.font = "700 55px system-ui";
    ctx.fillText(Array.from(card.name)[0] || "?", iconX + side / 2, 219);
  }
  ctx.restore();
  ctx.strokeStyle = ink.border;
  ctx.stroke();
  line(card.name, 221, 49, ink.text, 700, rtl ? margin : margin + 140, inner - 140);
  line(card.title[0], 363, 99, ink.text, 800);
  // Keep RTL phrases intact so the browser can shape and reorder them.
  const phrase = card.title[1];
  const percent = phrase.match(/%\d+|\d+\s*[%٪]/)?.[0];
  if (percent && !rtl && (phrase.startsWith(percent) || phrase.endsWith(percent))) {
    const first = phrase.startsWith(percent);
    const rest = phrase.replace(percent, "");
    const factor = Math.min(1, inner / (fit(rest, 98, 5000, 800) + fit(percent, 112, 5000, 800)));
    const length = line(first ? percent : rest, 478, (first ? 112 : 98) * factor, first ? ink.low : ink.text, 800);
    line(first ? rest : percent, 478, (first ? 98 : 112) * factor, first ? ink.text : ink.low, 800, margin + length, inner - length);
  } else {
    line(phrase, 478, 98, ink.low, 800);
  }
  line(card.subtitle, 571, 36, secondary);

  const base = 1136, plot = 400, step = inner / rows.length;
  const max = rows[rows.length - 1].priceUsd;
  const top = (price: number) => base - (max ? plot * price / max : 0);
  const center = (index: number) => margin + step * (index + 0.5);
  const barWidth = Math.min(128, step * 0.73);
  rows.forEach((row, i) => {
    const y = top(row.priceUsd);
    ctx.fillStyle = row === us ? ink.text : row.priceUsd === rows[0].priceUsd ? ink.low
      : row.priceUsd === max ? ink.high : muted;
    ctx.beginPath();
    ctx.roundRect(center(i) - barWidth / 2, y, barWidth, base - y, [5, 5, 0, 0]);
    ctx.fill();
  });
  function rule(x: number, y: number, endX: number, endY: number, color: string, dashed = true) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 3 : 2;
    ctx.setLineDash(dashed ? [9, 7] : []);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  rule(margin, base, width - margin, base, ink.border, false);
  if (us) {
    const y = top(us.priceUsd);
    rule(margin, y, width - margin, y, ink.page, false);
    rule(margin, y, width - margin, y, ink.baseline);
  }

  // Reserve non-overlapping label slots even when the US is beside an endpoint.
  const slot = inner / points.length;
  const usX = us ? center(rows.indexOf(us)) : null;
  const offset = points.length === 3 ? 38 : 0;
  points.forEach((row, i) => {
    const x = center(rows.indexOf(row)), y = top(row.priceUsd);
    const color = row === us ? ink.baseline : i === 0 ? ink.low : ink.high;
    const flag = artwork?.flags[i], price = formatUsd(row.priceUsd);
    const left = margin + i * slot + (i === 1 ? offset : 0) + (i ? 10 : 0);
    const right = margin + (i + 1) * slot + (i === 0 ? offset : 0) - (i === points.length - 1 ? 0 : 10);
    const space = right - left;
    const label = row.country + " " + price;
    const flagSpace = flag || (!artwork && localFlag(row.code)) ? 60 : 0;
    const stacked = fit(label, 34, 5000, 700) > space - flagSpace;
    const stagger = i === 0 && y > 890 && (!us || (top(us.priceUsd) > 790 && usX! > right));
    const labelY = stacked ? 638 : stagger ? 706 : 662;
    const length = fit(stacked ? row.country : label, 34, space - flagSpace, 700) + flagSpace;
    const start = Math.max(left, Math.min(x - length / 2, left + space - length));
    const anchor = Math.max(start, Math.min(x, start + length));
    const end = labelY + (stacked ? 70 : 30);
    const elbow = Math.min(y, 733);
    if (x !== anchor && end < elbow) rule(anchor, end, x, elbow, color);
    rule(x, x === anchor ? end : elbow, x, y, color);
    if (flag) {
      const fx = rtl ? start + length - 50 : start;
      ctx.save();
      rounded(fx, labelY - 18, 50, 36, 4);
      ctx.clip();
      ctx.drawImage(flag, fx, labelY - 18, 50, 36);
      ctx.strokeStyle = muted;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    const name = stacked ? row.country : rtl ? row.country + " \u2066" + price + "\u2069" : label;
    line(name, labelY, 34, color, 700, rtl ? start : start + flagSpace, length - flagSpace);
    if (stacked) {
      const priceLength = fit(price, 34, space, 700);
      const priceX = rtl ? Math.max(left, start + length - priceLength) : Math.min(start, right - priceLength);
      line("\u2066" + price + "\u2069", labelY + 42, 34, color, 700, priceX, priceLength);
    }
  });
  const viewWidth = line(card.view, 1203, 39, ink.text, 700, margin + (rtl ? 58 : 0), inner - 58);
  const arrow = rtl ? width - margin - viewWidth - 50 : margin + viewWidth + 50;
  const dir = rtl ? -1 : 1;
  rule(arrow - dir * 34, 1203, arrow, 1203, ink.text, false);
  for (const d of [-12, 12]) rule(arrow - dir * 12, 1203 + d, arrow, 1203, ink.text, false);
  const footer = rtl ? card.footer.replace(/\d{4}-\d{2}-\d{2}/g, "\u2066$&\u2069") : card.footer;
  line(footer, 1290, 30, muted);
}
