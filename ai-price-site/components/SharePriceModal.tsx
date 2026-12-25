'use client';

import "../app/public-tokens.css";
import "../app/public-components.css";
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { siFacebook, siReddit, siTelegram, siX } from 'simple-icons';

import { formatUsd, type PlanStats, type ProductPlan } from '../lib/public-pricing-model';
import { getPlanDisplayName } from '../lib/pricing-labels';
import type { SiteLocale } from '../lib/site-locale';
import { getSharePriceCopy } from './SharePriceCopy';
import PublicIcon from "./PublicIcon";
import { cardLabels, priceCard } from './share-price-card';
import type { CardTheme } from './draw-price-card';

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
    <svg aria-hidden="true" className="size-5" fill="currentColor" viewBox="0 0 24 24">
      <path d={icon.path} />
    </svg>
  );
}

export default function SharePriceModal({
  product,
  plan,
  stats,
  locale = 'zh',
  unifiedTrigger = false,
}: SharePriceModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const text = getSharePriceCopy(locale, plan.billing);
  const [copyText, setCopyText] = useState(text.copyLink);
  const [theme, setTheme] = useState<CardTheme>("light");
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<{ key: object; png: string }>();
  const labels = cardLabels[locale];
  const planDisplayName = getPlanDisplayName(product.name, plan.name);
  const request = useMemo(() => {
    if (!open) return null;
    const verifiedDate = plan.freshness?.pageUpdatedAt || product.updatedAt;
    return { card: priceCard(plan, planDisplayName, locale, verifiedDate), theme, attempt };
  }, [open, plan, product.updatedAt, planDisplayName, locale, theme, attempt]);
  const png = preview?.key === request ? preview.png : undefined;
  const closeDialog = () => {
    setOpen(false);
    setPreview(undefined);
  };
  const openDialog = () => {
    setTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setOpen(true);
  };

  useEffect(() => {
    if (!request) return;
    let current = true;
    const { card, theme } = request;
    import("./draw-price-card")
      .then(module => card ? module.drawPriceCard(card, product.slug, theme) : "")
      .then(png => { if (current) setPreview({ key: request, png }); })
      .catch(() => { if (current) setPreview({ key: request, png: "" }); });
    return () => { current = false; };
  }, [request, product.slug]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocusedElement = document.activeElement;
    const triggerElement = triggerRef.current;
    const previousBodyOverflow = document.body.style.overflow;
    const focusFrame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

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
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      if (previouslyFocusedElement instanceof HTMLElement) {
        previouslyFocusedElement.focus();
      } else {
        triggerElement?.focus();
      }
    };
  }, [open]);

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

  const handleDownload = () => {
    if (!png) return;
    const link = document.createElement('a');
    link.download = `${product.slug}-${plan.slug}-price-card.png`;
    link.href = png;
    link.click();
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
        data-track-button={`${product.slug}:${plan.slug}`} data-track-placement="share_modal" onClick={openDialog}>
        <PublicIcon name="Share2" size={16}/><span>{locale === 'zh' ? '分享价格图' : text.button}</span>
      </button> : <button
        ref={triggerRef}
        type="button"
        onClick={openDialog}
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
        <div
          className="gs-public-unified fixed inset-0 z-[100] flex items-center justify-center bg-[var(--gs-scrim)] p-3"
          onClick={closeDialog}
        >
          {/* Reserve room for the theme and action rows before sizing the 4:5 preview.
              Keep scrolling available at high zoom or on very short screens. */}
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="[&_button:focus-visible]:outline-[var(--gs-focus)] w-full max-w-[clamp(320px,calc((96dvh_-_200px)*0.8),460px)] max-h-[96dvh] overflow-y-auto rounded-[var(--gs-radius-panel)] bg-[var(--gs-surface)] text-[var(--gs-text)]"
            onClick={(event) => event.stopPropagation()}
            dir={locale === "ar" ? "rtl" : "ltr"}
            role="dialog"
            aria-modal="true"
            aria-label={text.dialogLabel}
            lang={locale}
          >
            <div className="flex items-center gap-2 p-3">
              <button ref={closeButtonRef} type="button" data-gs-ui="icon-button"
                className="order-last ms-auto" aria-label={text.close} onClick={closeDialog}>
                <X aria-hidden="true" className="size-5" strokeWidth={1.8} />
              </button>
              {(["light", "dark"] as const).map(mode => (
                <button key={mode} type="button" data-gs-ui="button" aria-pressed={theme === mode}
                  data-gs-variant={theme === mode ? "primary" : undefined} onClick={() => setTheme(mode)}>
                  {labels[mode]}
                </button>
              ))}
            </div>
            <div data-share-price-card className="grid aspect-[4/5] place-items-center bg-[var(--gs-page)]" aria-busy={png === undefined}>
              {png && request?.card ? (
                // The preview is the exact PNG downloaded below.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={png} width={1080} height={1350} className="block h-auto w-full"
                  alt={[request.card.brand, planDisplayName, ...request.card.title, request.card.subtitle,
                    ...request.card.points.map(r => r.country + " " + formatUsd(r.priceUsd)), request.card.footer].join(" · ")} />
              ) : png === "" ? (
                <button type="button" data-gs-ui="button" onClick={() => setAttempt(value => value + 1)}>{labels.failed}</button>
              ) : <span role="status">{text.downloading}</span>}
            </div>
            <div className="p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!png}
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

              <div className="mt-2 flex items-center justify-center gap-2">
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
        </div>, document.body
      )}
    </>
  );
}
