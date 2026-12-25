'use client';

import "../app/public-tokens.css";
import "../app/public-components.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { siFacebook, siReddit, siTelegram, siTiktok, siWechat, siX, siXiaohongshu } from 'simple-icons';

import { formatUsd, type PlanStats, type ProductPlan } from '../lib/public-pricing-model';
import { getPlanDisplayName } from '../lib/pricing-labels';
import type { SiteLocale } from '../lib/site-locale';
import { getSharePriceCopy, imageChannels, type ImageChannel } from './SharePriceCopy';
import PublicIcon from "./PublicIcon";
import { cardLabels, priceCard } from './share-price-card';
import { drawPriceCard, loadCardArtwork, priceCardExportWidth, type CardArtwork, type CardTheme } from './draw-price-card';

export type SharePriceProduct = {
  name: string;
  slug: string;
  brand: string;
  updatedAt: string;
};

type SharePriceModalProps = {
  unifiedTrigger?: boolean;
  product: SharePriceProduct;
  plan: ProductPlan;
  stats: PlanStats;
  locale?: SiteLocale;
};

function SocialBrandIcon({ icon }: { icon: { path: string } }) {
  return (
    <svg aria-hidden="true" className={icon === siXiaohongshu ? "size-7" : "size-5"} fill="currentColor" viewBox="0 0 24 24">
      <path d={icon.path} />
    </svg>
  );
}

const imageActions = [
  ["wechat", siWechat],
  ["xiaohongshu", siXiaohongshu],
  // The icon set indexes the shared musical-note mark under TikTok.
  ["douyin", siTiktok],
] as const;

const darkScheme = "(prefers-color-scheme: dark)";
const prefersDark = () => window.matchMedia(darkScheme).matches;
const serverDark = () => false;
function watchScheme(update: () => void) {
  const media = window.matchMedia(darkScheme);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export default function SharePriceModal({
  product,
  plan,
  stats,
  locale = 'zh',
  unifiedTrigger = false,
}: SharePriceModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const text = getSharePriceCopy(locale, plan.billing);
  const [copyText, setCopyText] = useState(text.copyLink);
  const theme: CardTheme = useSyncExternalStore(watchScheme, prefersDark, serverDark) ? "dark" : "light";
  const [warm, setWarm] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const labels = cardLabels[locale];
  const planDisplayName = getPlanDisplayName(product.name, plan.name);
  const card = useMemo(() => warm ? priceCard(plan, planDisplayName, locale,
    plan.freshness?.pageUpdatedAt || product.updatedAt) : null, [warm, plan, planDisplayName, locale, product.updatedAt]);
  const request = useMemo(() => ({ card, slug: product.slug, theme, attempt } as const), [card, product.slug, theme, attempt]);
  const [artwork, setArtwork] = useState<{ key: typeof request; images: CardArtwork | null }>();
  // A late image load must not clear a canvas failure for this attempt.
  const [failedRequest, setFailedRequest] = useState<typeof request>();
  const images = failedRequest === request ? null : artwork?.key === request ? artwork.images : undefined;
  const [manualChannel, setManualChannel] = useState<ImageChannel | null>(null);
  const shareSequence = useRef(0);
  const cachedPng = useRef<{ png: string; file?: File } | null>(null);
  useLayoutEffect(() => () => {
    cachedPng.current = null;
    shareSequence.current++;
  }, [request]);

  const closeDialog = () => {
    setOpen(false);
    setManualChannel(null);
  };
  const prepare = () => setWarm(true);
  const openDialog = () => {
    prepare();
    setOpen(true);
  };

  // Warm only the artwork. Encode lazily on the first download or supported share.
  useEffect(() => {
    const trigger = triggerRef.current;
    if (warm || !trigger || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setWarm(true);
    }, { rootMargin: "320px" });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [warm]);

  useEffect(() => {
    if (!request.card) return;
    let current = true;
    loadCardArtwork(request.card, request.slug, request.theme).then(
      images => { if (current) setArtwork({ key: request, images }); },
      () => { if (current) setArtwork({ key: request, images: null }); },
    );
    return () => { current = false; };
  }, [request]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const previouslyFocusedElement = document.activeElement;
    const triggerElement = triggerRef.current;
    const previousBodyOverflow = document.body.style.overflow;
    dialog.showModal();
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDialog();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) {
        return;
      }

      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => !element.hasAttribute('hidden'));

      if (focusableElements.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (!dialogRef.current.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
        return;
      }

      if (event.shiftKey && activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      dialog.close();
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      if (previouslyFocusedElement instanceof HTMLElement) {
        previouslyFocusedElement.focus();
      } else {
        triggerElement?.focus();
      }
    };
  }, [open]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas || !card) return;
    // Do not block the first frame on image decoding or full-size PNG encoding.
    let lastWidth = 0;
    const paint = () => {
      const width = Math.round(canvas.clientWidth * window.devicePixelRatio);
      if (!width || width === lastWidth) return;
      lastWidth = width;
      try {
        drawPriceCard(canvas, card, theme, images ?? undefined, width);
      } catch {
        setFailedRequest(request);
      }
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [open, card, theme, images, request]);

  useLayoutEffect(() => {
    const retry = retryRef.current;
    if (!open || !retry) return;
    // Export can fail while the preview is scrolled behind the sticky header.
    retry.focus({ preventScroll: true });
    retry.scrollIntoView({ block: "center", behavior: "instant" });
  }, [open, images]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyText(text.copied);
      window.setTimeout(() => setCopyText(text.copyLink), 1600);
    } catch {
      setCopyText(text.copyFailed);
      window.setTimeout(() => setCopyText(text.copyLink), 1600);
    }
  };

  const filename = `${product.slug}-${plan.slug}-price-card.png`;
  const exportPng = () => {
    if (cachedPng.current) return cachedPng.current;
    const preview = canvasRef.current;
    try {
      if (!card || !images || !preview) throw new Error("Preview unavailable");
      const canvas = preview.width === priceCardExportWidth ? preview : document.createElement("canvas");
      if (canvas !== preview) drawPriceCard(canvas, card, theme, images);
      const png = canvas.toDataURL("image/png");
      if (!png.startsWith("data:image/png;base64,") || png.endsWith(",")) throw new Error("PNG unavailable");
      cachedPng.current = { png };
      return cachedPng.current;
    } catch {
      setFailedRequest(request);
    }
  };

  const handleDownload = () => {
    const output = exportPng();
    if (!output) return;
    const { png } = output;
    const link = document.createElement('a');
    link.download = filename;
    link.href = png;
    link.click();
  };

  const shareImage = async (channel: ImageChannel) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const sequence = ++shareSequence.current;
    try {
      if (!navigator.share || !navigator.canShare?.({
        files: [new File(["0"], filename, { type: "image/png" })],
      })) {
        setManualChannel(channel);
        return;
      }
    } catch {
      setManualChannel(channel);
      return;
    }

    // Stay in the click gesture through navigator.share, including on the first export.
    setManualChannel(null);
    const output = exportPng();
    if (!output) return;
    try {
      if (!output.file) {
        const bytes = atob(output.png.slice(output.png.indexOf(",") + 1));
        const data = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
        output.file = new File([data], filename, { type: "image/png" });
      }
    } catch {
      setFailedRequest(request);
      return;
    }

    try {
      const files = [output.file];
      if (!navigator.canShare({ files })) {
        setManualChannel(channel);
        return;
      }
      // The user chooses the receiving app in the OS sheet. No upload or automatic post.
      await navigator.share({ files });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      if (sequence === shareSequence.current && dialog.open && dialogRef.current === dialog) {
        setManualChannel(channel);
      }
    }
  };

  const handleSocialShare = (platform: 'x' | 'facebook' | 'telegram' | 'reddit') => {
    const url = encodeURIComponent(window.location.href);
    const shareText = encodeURIComponent(
      text.shareText(
        planDisplayName,
        formatUsd(stats.minRegion.priceUsd),
        formatUsd(stats.maxRegion.priceUsd),
        stats.spreadPercent
      )
    );

    const shareUrls = {
      x: `https://twitter.com/intent/tweet?url=${url}&text=${shareText}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      telegram: `https://t.me/share/url?url=${url}&text=${shareText}`,
      reddit: `https://www.reddit.com/submit?url=${url}&title=${shareText}`,
    };

    window.open(shareUrls[platform], '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      {unifiedTrigger ? <button ref={triggerRef} type="button" data-gs-ui="button" data-share-price-trigger
        data-track-event="open_share_modal" data-track-name="Open price share modal"
        data-track-button={`${product.slug}:${plan.slug}`} data-track-placement="share_modal" onPointerEnter={prepare} onFocus={prepare} onPointerDown={prepare} onClick={openDialog}>
        <PublicIcon name="Share2" size={16}/><span>{locale === 'zh' ? '分享价格图' : text.button}</span>
      </button> : <button
        ref={triggerRef}
        type="button"
        onPointerEnter={prepare} onFocus={prepare} onPointerDown={prepare} onClick={openDialog}
        data-track-event="open_share_modal"
        data-track-name="Open price share modal"
        data-track-button={`${product.slug}:${plan.slug}`}
        data-track-placement="share_modal"
        data-share-price-trigger
        className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-200 hover:text-zinc-950 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime-500/10 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
      >
        <Share aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.8} />
        <span>{text.button}</span>
      </button>}

      {open && createPortal(
        <dialog
          ref={dialogRef}
          className="gs-public-unified gs-dialog"
          data-variant="share"
          dir={locale === "ar" ? "rtl" : "ltr"}
          lang={locale}
          role="dialog"
          aria-modal="true"
          aria-label={text.dialogLabel}
          onCancel={event => { event.preventDefault(); closeDialog(); }}
          onClick={event => { if (event.target === event.currentTarget) closeDialog(); }}
        >
          <div>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[var(--gs-surface)] ps-4 pe-2 py-1">
              <div aria-live="polite">
                {manualChannel ? <p className="text-sm">{imageChannels[locale][manualChannel][1]}</p>
                  : <strong>{text.dialogLabel}</strong>}
              </div>
              <button ref={closeButtonRef} type="button" data-gs-ui="icon-button"
                aria-label={text.close} onClick={closeDialog}>
                <X aria-hidden="true" className="size-5" strokeWidth={1.8} />
              </button>
            </div>
            <div data-share-price-card className="grid grid-cols-1 aspect-[4/5] place-items-center bg-[var(--gs-page)]">
              {card && images !== null ? (
                <canvas ref={canvasRef} role="img" className="block aspect-[4/5] w-full"
                  aria-label={[card.brand, planDisplayName, ...card.title, card.subtitle,
                    ...card.points.map(r => r.country + " " + formatUsd(r.priceUsd)), card.footer].join(" · ")} />
              ) : (
                <button ref={retryRef} type="button" data-gs-ui="button" onClick={() => setAttempt(value => value + 1)}>{labels.failed}</button>
              )}
            </div>
            <div className="p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!images}
                  data-track-event="download_share_image"
                  data-track-name="Download price share image"
                  data-track-button={`${product.slug}:${plan.slug}`}
                  data-track-placement="share_modal"
                  data-gs-ui="button" data-gs-variant="primary" className="disabled:opacity-60"
                >
                  <Download aria-hidden="true" className="size-4" strokeWidth={1.8} />
                  {text.download}
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  data-track-event="copy_share_link"
                  data-track-name="Copy price page link"
                  data-track-button={`${product.slug}:${plan.slug}`}
                  data-track-placement="share_modal"
                  data-gs-ui="button" aria-live="polite"
                >
                  {copyText}
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
                <div className="flex gap-1">
                  {imageActions.map(([channel, icon]) => {
                    const label = text.shareTo(imageChannels[locale][channel][0]);
                    return (
                      <button key={channel} type="button" data-gs-ui="icon-button"
                        data-share-image={channel} aria-label={label} title={label}
                        disabled={!images} className="disabled:opacity-60"
                        onClick={() => shareImage(channel)}>
                        <SocialBrandIcon icon={icon} />
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleSocialShare('x')}
                    data-track-event="share_to_social"
                    data-track-name="Share price card to X"
                    data-track-button={`${product.slug}:${plan.slug}:x`}
                    data-track-placement="share_modal"
                    data-gs-ui="icon-button"
                    aria-label={text.shareTo('X')}
                  >
                    <SocialBrandIcon icon={siX} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSocialShare('facebook')}
                    data-track-event="share_to_social"
                    data-track-name="Share price card to Facebook"
                    data-track-button={`${product.slug}:${plan.slug}:facebook`}
                    data-track-placement="share_modal"
                    data-gs-ui="icon-button"
                    aria-label={text.shareTo('Facebook')}
                  >
                    <SocialBrandIcon icon={siFacebook} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSocialShare('telegram')}
                    data-track-event="share_to_social"
                    data-track-name="Share price card to Telegram"
                    data-track-button={`${product.slug}:${plan.slug}:telegram`}
                    data-track-placement="share_modal"
                    data-gs-ui="icon-button"
                    aria-label={text.shareTo('Telegram')}
                  >
                    <SocialBrandIcon icon={siTelegram} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSocialShare('reddit')}
                    data-track-event="share_to_social"
                    data-track-name="Share price card to Reddit"
                    data-track-button={`${product.slug}:${plan.slug}:reddit`}
                    data-track-placement="share_modal"
                    data-gs-ui="icon-button"
                    aria-label={text.shareTo('Reddit')}
                  >
                    <SocialBrandIcon icon={siReddit} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </dialog>, document.body
      )}
    </>
  );
}
