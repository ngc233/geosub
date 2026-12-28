"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import BrandIcon from "./BrandIcon";
import { getProductNavigationCopy } from "../lib/product-navigation-copy";
import {
  getProductHref,
  type ProductNavCategory,
  type ProductNavItem,
  type ProductSidebarProps,
  ProductSidebarView,
} from "./ProductSidebar";

function useProductSelection(currentSlug: string) {
  const [pending, setPending] = useState<{ fromSlug: string; target: string } | null>(null);
  if (pending && pending.fromSlug !== currentSlug) setPending(null);
  const selectedSlug = pending?.fromSlug === currentSlug ? pending.target : currentSlug;
  const selectProduct = (target: string) => setPending({ fromSlug: currentSlug, target });
  return { selectedSlug, selectProduct };
}

export function DesktopProductSwitcher(props: ProductSidebarProps) {
  const { selectedSlug, selectProduct } = useProductSelection(props.currentSlug);
  return <ProductSidebarView {...props} selectedSlug={selectedSlug} onSelect={selectProduct} />;
}

function categoryLabel(
  category: ProductNavCategory,
  copy: ReturnType<typeof getProductNavigationCopy>,
) {
  if (category === "ai") return copy.ai;
  if (category === "streaming") return copy.streaming;
  return copy.other;
}

export default function MobileProductSwitcher({
  products,
  currentSlug,
  basePath,
  locale = "zh",
}: ProductSidebarProps) {
  const { selectedSlug, selectProduct } = useProductSelection(currentSlug);
  const copy = getProductNavigationCopy(locale);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  // A reference-only page can still be live after its last published price leaves navigation.
  const currentProduct = products.find((product) => product.slug === selectedSlug);

  useEffect(() => {
    function handleOutside(event: Event) {
      const target = event.target;

      if (
        target instanceof Node &&
        containerRef.current &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("focusin", handleOutside, true);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("focusin", handleOutside, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);

  if (!products.length) {
    return null;
  }

  const groupedProducts = products.reduce<Record<string, ProductNavItem[]>>(
    (groups, product) => {
      const key = product.category;
      groups[key] = groups[key] || [];
      groups[key].push(product);
      return groups;
    },
    {},
  );

  return (
    <div ref={containerRef} className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white/90 px-4 py-3 text-left shadow-sm shadow-zinc-950/[0.04] backdrop-blur transition-all duration-200 ease-out active:scale-[0.99] focus:outline-none focus-visible:ring-4 focus-visible:ring-lime-500/15 dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-black/20"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="flex min-w-0 items-center gap-3">
          {currentProduct && <BrandIcon product={currentProduct} size="sm" />}

          <span className="min-w-0">
            {currentProduct && <span className="block text-xs font-black text-zinc-400 dark:text-zinc-500">
              {copy.currentProduct}
            </span>}
            <span className="block truncate text-sm font-black text-zinc-950 dark:text-white">
              {currentProduct?.name ?? copy.products}
            </span>
          </span>
        </span>

        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300">
          {open ? (
            <ChevronUp size={16} strokeWidth={2.4} />
          ) : (
            <ChevronDown size={16} strokeWidth={2.4} />
          )}
        </span>
      </button>

      {open ? <div className="mt-3 grid grid-rows-[1fr] opacity-100">
        <div className="min-h-0 overflow-hidden">
          <div
            className="max-h-[min(65dvh,32rem)] overflow-y-auto overscroll-contain rounded-lg border border-zinc-200 bg-white p-3 shadow-sm shadow-zinc-950/[0.04] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/20"
            role="menu"
          >
            {Object.entries(groupedProducts).map(([category, categoryProducts]) => (
              <div key={category} className="py-2">
                <div className="px-3 pb-2 text-xs font-black text-zinc-400 dark:text-zinc-500">
                  {categoryLabel(category as ProductNavCategory, copy)}
                </div>

                <div className="grid gap-1.5">
                  {categoryProducts.map((product) => {
                    const active = product.slug === selectedSlug;

                    return (
                      <Link
                        key={product.slug}
                        href={getProductHref(product, basePath)}
                        data-track-event="click_digital_service_sidebar"
                        data-track-name="Switch digital service"
                        data-track-button={product.slug}
                        data-track-placement="product_sidebar_mobile"
                        onClick={() => setOpen(false)}
                        onNavigate={() => selectProduct(product.slug)}
                        role="menuitem"
                        className={[
                          "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-black transition",
                          active
                            ? "bg-lime-50 text-zinc-950 ring-1 ring-lime-200 dark:bg-lime-500/10 dark:text-white dark:ring-lime-500/25"
                            : "text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
                        ].join(" ")}
                      >
                        <BrandIcon product={product} size="sm" />
                        <span className="truncate">{product.name}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div> : null}
    </div>
  );
}
