"use client";

import {
  useEffect,
  useRef,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import TrackedLink from "./analytics/TrackedLink";
import { ANALYTICS_EVENTS } from "../lib/analytics-events";
import type { PartnerClickPlacement } from "../lib/partner-click-tracking";

const IMPRESSION_VISIBILITY_THRESHOLD = 0.5;
const IMPRESSION_DWELL_MS = 1000;

let activeImpressionPath: string | null = null;
const recordedImpressionsForPath = new Set<string>();

function syncImpressionVisitPath(pagePath: string) {
  if (activeImpressionPath !== pagePath) {
    activeImpressionPath = pagePath;
    recordedImpressionsForPath.clear();
  }
}

function hasRecordedImpression(
  pagePath: string,
  placement: PartnerClickPlacement,
): boolean {
  syncImpressionVisitPath(pagePath);
  return recordedImpressionsForPath.has(placement);
}

function markImpressionRecorded(
  pagePath: string,
  placement: PartnerClickPlacement,
): void {
  syncImpressionVisitPath(pagePath);
  recordedImpressionsForPath.add(placement);
}

function postPartnerMetric(
  endpoint: "/api/partner-clicks" | "/api/partner-impressions",
  placement: PartnerClickPlacement,
  pagePath: string,
) {
  try {
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placement, pagePath }),
      keepalive: true,
      credentials: "omit",
    }).catch(() => {
      // Aggregate counting must never interrupt outbound navigation or rendering.
    });
  } catch {
    // Ignore client errors.
  }
}

type PartnerTrackedLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "href" | "onClick" | "onAuxClick"
> & {
  href: string;
  placement: PartnerClickPlacement;
  source?: string;
  buttonKey: string;
  eventName: string;
  children: ReactNode;
};

export default function PartnerTrackedLink({
  href,
  placement,
  source = "ip_partner",
  buttonKey,
  eventName,
  children,
  ...props
}: PartnerTrackedLinkProps) {
  const linkRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const element = linkRef.current;
    if (
      !element ||
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const pagePath = window.location.pathname;
    if (hasRecordedImpression(pagePath, placement)) {
      return;
    }

    let timerId: number | null = null;
    let isVisible = false;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleImpression = (observer: IntersectionObserver) => {
      if (document.hidden || timerId !== null) return;
      const currentPath = window.location.pathname;
      if (hasRecordedImpression(currentPath, placement)) {
        observer.disconnect();
        return;
      }

      timerId = window.setTimeout(() => {
        timerId = null;
        if (!isVisible || document.hidden) return;
        const latestPath = window.location.pathname;
        if (hasRecordedImpression(latestPath, placement)) {
          observer.disconnect();
          return;
        }
        markImpressionRecorded(latestPath, placement);
        postPartnerMetric("/api/partner-impressions", placement, latestPath);
        observer.disconnect();
      }, IMPRESSION_DWELL_MS);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;

        if (
          entry.isIntersecting &&
          entry.intersectionRatio >= IMPRESSION_VISIBILITY_THRESHOLD
        ) {
          isVisible = true;
          scheduleImpression(observer);
        } else {
          isVisible = false;
          clearTimer();
        }
      },
      { threshold: [IMPRESSION_VISIBILITY_THRESHOLD] },
    );

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearTimer();
      } else if (isVisible) {
        scheduleImpression(observer);
      }
    };

    observer.observe(element);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimer();
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [placement]);

  function recordClick() {
    postPartnerMetric("/api/partner-clicks", placement, window.location.pathname);
  }

  function handleClick() {
    recordClick();
  }

  function handleAuxClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 1) return;
    recordClick();
  }

  return (
    <TrackedLink
      ref={linkRef}
      href={href}
      eventKey={ANALYTICS_EVENTS.CLICK_AFFILIATE}
      eventName={eventName}
      buttonKey={buttonKey}
      placement={placement}
      source={source}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      {...props}
    >
      {children}
    </TrackedLink>
  );
}
