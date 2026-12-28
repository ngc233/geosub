"use client";

import Image from "next/image";
import { useFlagImage } from "./HomepageCountryFlag";
import { useDeferredVisibility } from "../lib/use-deferred-visibility";

const availableFlags = new Set(["TR", "IN", "PH", "JP"]);

/** Decorative identity beside a visible country name; only reviewed local SVGs. */
export default function CountryIdentity({ code, defer = false, fetchPriority }: { code: string; defer?: boolean; fetchPriority?: "high" | "low" | "auto" }) {
  const countryCode = code.trim().toUpperCase();
  const src = `/country-flags/${countryCode.toLowerCase()}.svg`;
  const { cached, failed, onLoad, onError } = useFlagImage(src);
  const { root, visible } = useDeferredVisibility(defer && !cached);

  return (
    <span ref={root} aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-sm font-semibold tracking-wide text-[var(--color-text-secondary)]">
      {availableFlags.has(countryCode) && !failed ? (
        visible ? <Image
          src={src}
          alt=""
          aria-hidden="true"
          loading={cached ? "eager" : "lazy"}
          decoding={cached ? "sync" : "async"}
          width={32}
          height={24}
          unoptimized
          fetchPriority={fetchPriority}
          className="h-6 w-8 object-contain ring-1 ring-[var(--color-border-default)]"
          onLoad={onLoad}
          onError={onError}
        /> : <noscript><Image src={src} alt="" aria-hidden="true" width={32} height={24} unoptimized className="h-6 w-8 object-contain ring-1 ring-[var(--color-border-default)]"/></noscript>
      ) : countryCode}
    </span>
  );
}
