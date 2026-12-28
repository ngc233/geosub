"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type SyntheticEvent } from "react";
import Image from "next/image";

// Key by path so the two SVG sets never warm each other. No live subscription:
// a heading loading must not reveal a still-offscreen copy of the same flag.
const loadedFlags = new Set<string>();
// Keep one detached image per successful asset. Chrome can discard the SVG
// between mounts even on HTTP cache hits. Never retain a React DOM subtree.
const decodedFlags = new Map<string, HTMLImageElement>();
const subscribe = () => () => {};

export function useFlagImage(src: string) {
  // Even a late-hydrating boundary must start with the server's cold snapshot.
  const loaded = useSyncExternalStore(subscribe, () => loadedFlags.has(src), () => false);
  const [snapshot, setSnapshot] = useState({ src, loaded });
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // The map bubble reuses its component as the selected country changes.
  if (snapshot.src !== src) setSnapshot({ src, loaded });

  return {
    cached: snapshot.src === src ? snapshot.loaded : loaded,
    failed: failedSrc === src,
    onLoad({ currentTarget }: SyntheticEvent<HTMLImageElement>) {
      if (!currentTarget.naturalWidth || loadedFlags.has(src)) return;
      const image = new window.Image();
      image.decoding = "sync";
      image.src = src;
      decodedFlags.set(src, image);
      loadedFlags.add(src);
    },
    onError() {
      loadedFlags.delete(src);
      decodedFlags.delete(src);
      setFailedSrc(src);
    },
  };
}

/** Same local assets as the legacy private CountryFlag.
 * Kept outside the locked price table so importing it cannot pull that table in. */
export default function HomepageCountryFlag({ code, defer = false, eager = false }: {
  code: string;
  defer?: boolean;
  eager?: boolean;
}) {
  const src = `/flags/${code.toLowerCase()}.svg`;
  const { cached, failed, onLoad, onError } = useFlagImage(src);
  const root = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(!defer || cached);
  const show = !defer || cached || visible;
  useEffect(() => {
    if (show) return;
    if (!("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "200px" });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, [show]);

  return (
    <span ref={root} className="gs-home-flag" aria-hidden="true">
      {show && !failed && (
        <Image src={src} width={28} height={20} alt="" aria-hidden="true" unoptimized
          loading={cached || eager ? "eager" : "lazy"} decoding={cached ? "sync" : "async"}
          onLoad={onLoad} onError={onError} />
      )}
    </span>
  );
}
