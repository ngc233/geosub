"use client";

import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import TrackedLink from "./analytics/TrackedLink";
import { ANALYTICS_EVENTS } from "../lib/analytics-events";
import type { PartnerClickPlacement } from "../lib/partner-click-tracking";

type PartnerTrackedLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "href" | "onClick"
> & {
  href: string;
  placement: PartnerClickPlacement;
  buttonKey: string;
  eventName: string;
  children: ReactNode;
};

export default function PartnerTrackedLink({
  href,
  placement,
  buttonKey,
  eventName,
  children,
  ...props
}: PartnerTrackedLinkProps) {
  function handleClick(_event: MouseEvent<HTMLAnchorElement>) {
    try {
      const pagePath = window.location.pathname;
      void fetch("/api/partner-clicks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placement, pagePath }),
        keepalive: true,
        credentials: "omit",
      }).catch(() => {
        // Aggregate counting must never interrupt outbound navigation.
      });
    } catch {
      // Ignore client errors.
    }
  }

  return (
    <TrackedLink
      href={href}
      eventKey={ANALYTICS_EVENTS.CLICK_AFFILIATE}
      eventName={eventName}
      buttonKey={buttonKey}
      placement={placement}
      source="ip_partner"
      onClick={handleClick}
      {...props}
    >
      {children}
    </TrackedLink>
  );
}
