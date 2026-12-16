"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { stripAnalyticsUrlSuffix } from "../../lib/analytics-url";
import {
  ANALYTICS_CONSENT_GRANTED,
  hasAnalyticsConsent,
} from "../../lib/analytics-consent";
import { getAnalyticsSessionId } from "../../lib/client-analytics-session";
import { useAnalyticsConsent } from "./useAnalyticsConsent";

type TrackPayload = {
  eventId?: string;
  eventKey: string;
  eventName?: string;
  pagePath?: string;
  pageTitle?: string;
  referrer?: string;
  locale?: string;
  buttonKey?: string;
  placement?: string;
  source?: string;
  productId?: string;
  planId?: string;
  countryId?: string;
  articleId?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
};

function shouldSkipPath(pathname: string) {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/admin-login") ||
    pathname.startsWith("/api")
  );
}

function getLocaleFromPath(pathname: string) {
  const firstSegment = pathname.split("/").filter(Boolean)[0];

  if (!firstSegment) {
    return "zh";
  }

  if (
    [
      "zh",
      "zh-tw",
      "en",
      "ja",
      "ko",
      "es",
      "tr",
      "ar",
      "fr",
      "it",
      "de",
      "pt",
    ].includes(firstSegment)
  ) {
    return firstSegment;
  }

  return "zh";
}

function sendEvent(payload: TrackPayload) {
  if (!hasAnalyticsConsent()) {
    return;
  }

  try {
    const body = JSON.stringify({
      ...payload,
      sessionId: payload.sessionId || getAnalyticsSessionId(),
    });

    // sendBeacon cannot suppress the current page's full Referer header.
    fetch("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body,
      keepalive: true,
      referrerPolicy: "no-referrer",
    }).catch(() => {});
  } catch {
    // analytics must never break user experience
  }
}

function AnalyticsInner() {
  const pathname = usePathname();
  const { consent } = useAnalyticsConsent();
  const lastPathRef = useRef("");

  useEffect(() => {
    if (
      consent !== ANALYTICS_CONSENT_GRANTED ||
      !pathname ||
      shouldSkipPath(pathname)
    ) {
      return;
    }

    if (lastPathRef.current === pathname) {
      return;
    }

    lastPathRef.current = pathname;

    sendEvent({
      eventKey: "page_view",
      eventName: "Page View",
      pagePath: pathname,
      pageTitle: typeof document !== "undefined" ? document.title : undefined,
      referrer: stripAnalyticsUrlSuffix(document.referrer),
      locale: getLocaleFromPath(pathname),
      source: "frontend_auto",
      metadata: { path: pathname },
    });
  }, [consent, pathname]);

  useEffect(() => {
    if (consent !== ANALYTICS_CONSENT_GRANTED) {
      return;
    }

    function dispatchTrackedClick(target: HTMLElement | null) {
      if (!target) {
        return;
      }

      const element = target.closest<HTMLElement>("[data-track-event]");

      if (!element) {
        return;
      }

      const pathnameNow = window.location.pathname;

      if (shouldSkipPath(pathnameNow)) {
        return;
      }

      sendEvent({
        eventKey: element.dataset.trackEvent || "click",
        eventName: element.dataset.trackName || "Click",
        pagePath: pathnameNow,
        pageTitle: document.title,
        referrer: stripAnalyticsUrlSuffix(document.referrer),
        locale: getLocaleFromPath(pathnameNow),
        buttonKey: element.dataset.trackButton,
        placement: element.dataset.trackPlacement,
        source: element.dataset.trackSource || "frontend_click",
        productId: element.dataset.trackProductId,
        planId: element.dataset.trackPlanId,
        countryId: element.dataset.trackCountryId,
        articleId: element.dataset.trackArticleId,
        metadata: {
          text: stripAnalyticsUrlSuffix(element.innerText?.trim() || "").slice(0, 120),
          href: stripAnalyticsUrlSuffix(
            element instanceof HTMLAnchorElement
              ? element.href
              : element.getAttribute("href") || "",
          ),
        },
      });
    }

    function handleClick(event: MouseEvent) {
      dispatchTrackedClick(event.target as HTMLElement | null);
    }

    function handleAuxClick(event: MouseEvent) {
      if (event.button !== 1) {
        return;
      }
      dispatchTrackedClick(event.target as HTMLElement | null);
    }

    document.addEventListener("click", handleClick, true);
    document.addEventListener("auxclick", handleAuxClick, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("auxclick", handleAuxClick, true);
    };
  }, [consent]);

  return null;
}

export default function AnalyticsProvider() {
  return (
    <Suspense fallback={null}>
      <AnalyticsInner />
    </Suspense>
  );
}
