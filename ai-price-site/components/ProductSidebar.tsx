import Link from "next/link";
import BrandIcon from "./BrandIcon";
import { getProductNavigationCopy } from "../lib/product-navigation-copy";
import type { SiteLocale } from "../lib/site-locale";

export type ProductNavCategory = "ai" | "streaming" | "software";

export type ProductNavItem = {
  slug: string;
  name: string;
  category: ProductNavCategory;
  logoUrl?: string | null;
  officialUrl?: string | null;
};

export type ProductSidebarProps = {
  products: ProductNavItem[];
  currentSlug: string;
  basePath?: string;
  locale?: SiteLocale;
};

const categoryOrder: ProductNavCategory[] = ["ai", "streaming", "software"];

export function getProductHref(product: ProductNavItem, basePath?: string) {
  if (basePath) {
    return `${basePath.replace(/\/$/, "")}/${product.slug}`;
  }

  const path =
    product.category === "streaming"
      ? "/zh/streaming-pricing"
      : product.category === "software"
        ? "/zh/software-pricing"
        : "/zh/ai-pricing";

  return `${path}/${product.slug}`;
}

export { DesktopProductSwitcher as default } from "./MobileProductSwitcher";

export function ProductSidebarView({
  products,
  currentSlug,
  selectedSlug,
  basePath,
  locale = "zh",
  onSelect,
}: ProductSidebarProps & { selectedSlug: string; onSelect: (slug: string) => void }) {
  const copy = getProductNavigationCopy(locale);
  const categoryLabels: Record<ProductNavCategory, string> = {
    ai: copy.ai,
    streaming: copy.streaming,
    software: locale === "zh" ? "软件价格" : locale === "zh-tw" ? "軟體價格" : "Software",
  };
  const groupedProducts = products.reduce<Record<ProductNavCategory, ProductNavItem[]>>(
    (acc, product) => {
      acc[product.category].push(product);
      return acc;
    },
    {
      ai: [],
      streaming: [],
      software: [],
    },
  );

  return (
    <aside className="hidden shrink-0 lg:block lg:w-52">
      <div className="gs-product-sidebar-scroll sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="px-2 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-zinc-400">
          {copy.products}
        </div>

        <div className="space-y-4">
          {categoryOrder.map((category) => {
            const list = groupedProducts[category];

            if (list.length === 0) {
              return null;
            }

            return (
              <div key={category}>
                <div className="px-2 pb-2 text-xs font-medium text-zinc-400">
                  {categoryLabels[category]}
                </div>

                <div className="space-y-1">
                  {list.map((product) => {
                    const active = product.slug === selectedSlug;
                    const switching = selectedSlug !== currentSlug && (active || product.slug === currentSlug);

                    return (
                      <Link
                        key={product.slug}
                        href={getProductHref(product, basePath)}
                        onNavigate={() => onSelect(product.slug)}
                        data-track-event="click_digital_service_sidebar"
                        data-track-name="Switch digital service"
                        data-track-button={product.slug}
                        data-track-placement="product_sidebar"
                        className={`relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors before:absolute before:left-0 before:top-2 before:bottom-2 before:w-0.5 before:rounded-full before:transition-opacity ${
                          active
                            ? "bg-zinc-100/80 font-semibold text-zinc-950 before:bg-zinc-900 before:opacity-100 dark:bg-zinc-800/70 dark:text-white dark:before:bg-zinc-100"
                            : "text-zinc-600 before:opacity-0 hover:bg-zinc-50 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                        }${switching ? " transition-none! before:transition-none!" : ""}`}
                      >
                        <BrandIcon
                          product={product}
                          size="sm"
                          className={
                            active ? "ring-1 ring-zinc-200 dark:ring-zinc-700" : ""
                          }
                        />

                        <span className="truncate">{product.name}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
